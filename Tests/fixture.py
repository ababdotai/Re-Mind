"""Deterministic, synthetic journal for a Monday-morning return. No real account required."""

from pathlib import Path
from uuid import UUID
import json
import sqlite3
import sys


def make_fixture(root):
    monday = 1797814800
    items = []
    for i, (age, theme, purpose, color) in enumerate(
        [
            (122, "纸与笔", "比较纸张", "p"),
            (35, "纸与笔", "比较颜色", "p"),
            (6, "城市观察", "为什么老街的路面容易积水", "r"),
            (6, "纸与笔", "横线和方格的区别", "p"),
            (4, "咖啡", "比较两次萃取", "a"),
            (4, "咖啡", "比较两次萃取", "a"),
            (2, "城市观察", "标出路上的树", "r"),
            (1, "纸与笔", "给手记加个书签", "p"),
            (1, "城市观察", "在小路上试走", "r"),
            (1, "纸与笔", "装订手记", "p"),
            (1, "城市观察", "对比两条路线", "r"),
            (1, "纸与笔", "检查书签颜色", "p"),
            (1, "咖啡", "换个滤杯", "a"),
        ]
    ):
        items.append(
            dict(
                id=str(UUID(int=i + 1)),
                t=monday - 86400 * age + i * 270,
                topic=theme,
                intent=purpose,
                cat=color,
                short="",
                extra=i == 3,
            )
        )
    data = dict(
        through=monday - 3600,
        entries=items,
        stories=[
            dict(
                anchor=items[2]["t"],
                follow=items[8]["t"],
                title="又走过老街，|还积水吗？",
                short="老街积水",
                question="路面有积水，和天气有关吗？",
                body="随后去比较了方格纸。",
                lead="下次去同一个路口看看。",
                nudge="接着上次老街积水的观察，找出下一步要收集的资料。",
            )
        ],
    )
    root.mkdir(mode=0o700, parents=True, exist_ok=True)
    (root / "history.json").write_text(json.dumps(data, ensure_ascii=False))
    with sqlite3.connect(root / "state_5.sqlite") as db:
        db.execute(
            """CREATE TABLE threads (id TEXT, created_at INTEGER, updated_at INTEGER, recency_at INTEGER, name TEXT,
                     source TEXT, thread_source TEXT, originator TEXT, rollout_path TEXT)"""
        )
    with sqlite3.connect(root / "thread_history_1.sqlite") as db:
        db.execute(
            "CREATE TABLE thread_turns (thread_id TEXT,turn_id TEXT,started_at INTEGER,first_user_item_id TEXT)"
        )
        db.execute(
            """CREATE TABLE thread_items (item_id TEXT,thread_id TEXT,turn_id TEXT,item_type TEXT,item_json TEXT,
                     created_at_ms INTEGER,rollout_ordinal INTEGER)"""
        )
    with sqlite3.connect(root / "state_5.sqlite") as db:
        db.executemany(
            "INSERT INTO threads VALUES (?,?,?,?,?,'vscode','user',null,'')",
            [(r["id"], r["t"] - 10, r["t"], r["t"], r["topic"]) for r in items],
        )
    with sqlite3.connect(root / "thread_history_1.sqlite") as db:
        for column in ("completed_at INTEGER", "status TEXT", "final_agent_item_id TEXT"):
            db.execute(f"ALTER TABLE thread_turns ADD COLUMN {column}")
        for r in items:
            uid = r["id"]
            db.execute(
                "INSERT INTO thread_turns VALUES (?,?,?,?,?,?,?)",
                (uid, uid, r["t"], uid if not r["extra"] else "follow", r["t"] + 5, "completed", "a" + uid),
            )
            db.execute(
                "INSERT INTO thread_items VALUES (?,?,?,?,?,?,?)",
                (
                    uid,
                    uid,
                    uid,
                    "userMessage",
                    json.dumps({"content": [{"text": r["intent"]}]}),
                    r["t"] * 1000,
                    1,
                ),
            )
            db.execute(
                "INSERT INTO thread_items VALUES (?,?,?,?,?,?,?)",
                (
                    "a" + uid,
                    uid,
                    uid,
                    "agentMessage",
                    json.dumps({"phase": "final_answer", "text": "这条回答来自虚构的回顾样本。"}),
                    (r["t"] + 4) * 1000,
                    2,
                ),
            )
    return dict(now=monday, **data)


if __name__ == "__main__":
    make_fixture(Path(sys.argv[1]))
