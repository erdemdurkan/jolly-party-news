#!/usr/bin/env bash
# Dallar GitHub'a gelene kadar bekler (en çok 50 dakika): tarih/bekle.sh claude/tarih-05 claude/tarih-01-yeni …
cd "$(dirname "$0")/.."
for _ in $(seq 100); do
  heads=$(git ls-remote --heads origin 'claude/tarih-*'); ok=1
  for b in "$@"; do grep -q "refs/heads/${b}\$" <<<"$heads" || ok=0; done
  [[ $ok = 1 ]] && { echo "geldi: $*"; exit 0; }
  sleep 30
done
echo "50 dakikada gelmeyen var. Gelenler:"; echo "$heads"
