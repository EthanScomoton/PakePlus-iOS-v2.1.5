#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
for flag in -DDEBUG -O; do
    swiftc -warnings-as-errors "$flag" PakePlus/WebConfiguration.swift tests/WebConfigurationTests.swift -o "$tmp/verify"
    "$tmp/verify"
done
