#!/usr/bin/env bash
# Rebuild the bundled textures. This is for artists, not a start-up step.
set -euo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d "${TMPDIR:-/tmp}/cloudbreak-atmosphere.XXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
hdr="${1:-$tmp/quarry_cloudy_8k.hdr}"
if [[ $# -eq 0 ]]; then
  curl --fail --location --retry 2 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/8k/quarry_cloudy_8k.hdr' -o "$hdr"
fi
expected='60238da6a9a28093a06cbf3df0048262ef34ef59fd0e1874ee9385d8168a6d66'
actual=$(node -e "const fs=require('node:fs'),c=require('node:crypto');console.log(c.createHash('sha256').update(fs.readFileSync(process.argv[1])).digest('hex'))" "$hdr")
if [[ "$expected" != "$actual" ]]; then
  echo 'Unexpected Quarry Cloudy HDR file. Check its version.' >&2
  exit 1
fi
node scripts/atmosphere-sky.mjs "$hdr" "$tmp/stratus.webp" 6144
node scripts/atmosphere-sky.mjs "$hdr" "$tmp/stratus-mobile.webp" 3072 "$tmp/valley.hdr"
"${CXX:-clang++}" -std=c++17 -O3 -ffast-math -pthread -Wall -Wextra scripts/atmosphere-cloudbank.cpp -o "$tmp/raymarch"
"$tmp/raymarch" 6144 13 | cwebp -quiet -lossless -m 3 -o "$tmp/bank.webp" -- -
"$tmp/raymarch" 3072 13 | cwebp -quiet -lossless -m 3 -o "$tmp/bank-mobile.webp" -- -
out="${2:-public/assets/sky}"
mkdir -p "$out"
cp "$tmp"/*.webp "$tmp/valley.hdr" "$out/"
