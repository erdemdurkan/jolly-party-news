#!/usr/bin/env bash
# Son günlerin claude/haber-* dallarından yalnız YENİ haber dosyalarını alır; var olan dosya değişmez, başka dosyaya bakılmaz.
set -euo pipefail
mkdir -p news history news-en history-en
for branch in $(git for-each-ref --sort=refname --format='%(refname)' 'refs/remotes/origin/claude/haber-*' | tail -5); do
  git ls-tree -r "$branch" -- news history news-en history-en | while read -r mode type hash file; do
    [[ "$mode" == 100644 && "$file" =~ ^(news(-en)?/[0-9]{4}-[0-9]{2}-[0-9]{2}|history(-en)?/[0-9]{2}-[0-9]{2})\.json$ ]] || continue
    [[ -e "$file" ]] && continue
    [[ $(git cat-file -s "$hash") -lt 200000 ]] || continue
    git cat-file blob "$hash" > "$file"
    echo "alındı: $file"
  done
done
git add news history news-en history-en
git diff --cached --quiet && exit 0
git -c user.name='haber-yayin' -c user.email='haber-yayin@users.noreply.github.com' commit -qm "Haberler: $(TZ=Europe/Istanbul date +%F)"
git push -q origin HEAD:main
