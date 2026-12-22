"""Seçilen olayların tarihi, olayın kendi Vikipedi sayfasında da geçiyor mu? python3 tarih/dogrula.py 02 03 …
Kişilere bakılmaz (doğum/vefat zaten iki dilde aynı). Geçmeyenleri elle bakılsın diye yazar."""
import json, os, re, sys, time, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from indir import EN, TR, get
R = os.path.dirname(os.path.abspath(__file__))

items = []
for m in sys.argv[1:]:
    for t in json.load(open(f'{R}/taslak/{m}.json')):
        x = next((x for x in json.load(open(f"{R}/veri/{t['gun']}.json")) if x['no'] == t['no']), None)
        if x and x['tur'] == 'olay': items.append((t, x))
want = {}
for t, x in items:
    for s in x['sayfa']:
        u = urllib.parse.urlparse(s['url']); want.setdefault(u.netloc, set()).add(urllib.parse.unquote(u.path[6:]).replace('_', ' '))
text = {}
for host, names in want.items():
    names = sorted(names)
    for i in range(0, len(names), 40):
        part, more = names[i:i + 40], {}
        while True:
            d = get(host, action='query', prop='revisions', rvprop='content', rvslots='main', redirects=1, titles='|'.join(part), **more)
            q = d['query']; to = {r['from']: r['to'] for r in q.get('normalized', []) + q.get('redirects', [])}
            pages = {p['title']: p['revisions'][0]['slots']['main']['content'] for p in q['pages'] if p.get('revisions')}
            for n in part:
                k = n
                for _ in range(3): k = to.get(k, k)
                if k in pages: text[host, n] = pages[k]
            more = d.get('continue') or {}
            time.sleep(3)
            if not more: break
bad = 0
for t, x in items:
    mo, da = (int(v) for v in t['gun'].split('-')); y = x['yil']
    E, T = EN[mo - 1], TR[mo - 1]
    pat = re.compile(rf"\b{da}\s+{T}\]*\s*,?\s*\[*{y}\b|\b{E}\s+{da}\]*(?:st|nd|rd|th)?\s*,?\s*\[*{y}\b|\b{da}\s+{E}\]*\s*,?\s*\[*{y}\b|\b{y}\|0?{mo}\|0?{da}\b|\b{y}-{mo:02d}-{da:02d}\b|\b{da}\|0?{mo}\|{y}\b")
    loose = re.compile(rf"\b{da}\s+{T}\b|\b{E}\s+{da}\b|\b{da}\s+{E}\b")
    st = 'yok'
    for s in x['sayfa']:
        u = urllib.parse.urlparse(s['url']); w = text.get((u.netloc, urllib.parse.unquote(u.path[6:]).replace('_', ' ')), '').replace('&nbsp;', ' ')
        if pat.search(w): st = 'tam'; break
        if loose.search(w) and str(y) in w: st = 'gun'
    if st != 'tam':
        bad += 1; print(f"{t['gun']} {t['no']} {x['dil']} [{st}] {y} {x['olay'][:150]} || {x['sayfa'][0]['ad']}")
print(f'{len(items)} olay, {bad} elle bakılacak')
