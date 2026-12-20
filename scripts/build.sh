#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
product="ReMind"
flags=(-Osize)
if [[ "${1:-}" == "--qa" ]]; then
    product=ReMind-QA
    flags=(-D QA Tests/BrowserChecks.swift)
fi
target=".build/$product.app"
contents="$target/Contents"
mkdir -p "$contents/MacOS" "$contents/Resources/Web" .build/ReMind.iconset
cp Info.plist "$contents/Info.plist"
if [[ "$product" == "ReMind-QA" ]]; then
    plutil -replace CFBundleIdentifier -string local.remind.qa "$contents/Info.plist"
    plutil -replace CFBundleDisplayName -string "Re:Mind QA" "$contents/Info.plist"
fi
if [[ ! -e .build/ReMind.icns || scripts/Icon.swift -nt .build/ReMind.icns || Web/signature-color.svg -nt .build/ReMind.icns ]]; then
    xcrun swift scripts/Icon.swift .build/ReMind.iconset Web/signature-color.svg
    iconutil -c icns .build/ReMind.iconset -o .build/ReMind.icns
fi
cp .build/ReMind.icns "$contents/Resources/ReMind.icns"
cp Web/*.js Web/*.html Web/*.css Web/*.svg "$contents/Resources/Web/"
export MACOSX_DEPLOYMENT_TARGET=14.0
xcrun swiftc -swift-version 5 -parse-as-library -module-name ReMind "${flags[@]}" Sources/*.swift -o "$contents/MacOS/ReMind"
codesign --force --sign - --identifier "$(plutil -extract CFBundleIdentifier raw "$contents/Info.plist")" "$target"
codesign --verify --deep --strict "$target"
echo "$PWD/$target"
