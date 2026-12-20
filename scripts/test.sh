#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .build
xcrun swiftc -swift-version 5 Sources/{Journal,Reply,State}.swift Tests/ModelChecks.swift -o .build/model-test
.build/model-test
if [[ "${1:-}" == "--model" ]]; then exit 0; fi
./scripts/build.sh --qa
stage="$(mktemp -d "${TMPDIR:-/tmp}/remind-test.XXXXXXXX")"
trap 'rm -rf "$stage"' EXIT
python3 Tests/fixture.py "$stage"
export MM_QA_DIR="$stage"
export MM_QA_SOURCE="$stage"
export MM_QA_NOW=1797814800
for reopen in 0 1; do
    printf 'RUNNING' >"$stage/check.txt"
    MM_QA_REOPEN="$reopen" .build/ReMind-QA.app/Contents/MacOS/ReMind
    grep -q '^PASS' "$stage/check.txt"
done

# A second isolated database places all four optional moments on the same evening.
export MM_QA_NOW=1797858000
export MM_QA_DIR="$stage/returns"
export MM_QA_SOURCE="$MM_QA_DIR"
python3 Tests/fixture.py "$MM_QA_DIR" "$MM_QA_NOW"
MM_QA_REMINDERS=1 .build/ReMind-QA.app/Contents/MacOS/ReMind
grep -q '^PASS' "$MM_QA_DIR/check.txt"
