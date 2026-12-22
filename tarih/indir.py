"""Tarihte Bugün kütüphanesinin ham verisi: her gün için Vikipedi'nin (tr + en) "tarihte bugün" listesi.
Kişiler yalnız iki dilde de aynı yılla geçiyorsa alınır. Çıktı: tarih/veri/AA-GG.json (depoya konmaz)."""
import gzip, json, os, re, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'veri')
os.makedirs(OUT, exist_ok=True)
BAD = re.compile(r"\b(war|wars|battle|kill|killed|killing|kills|bomb\w*|assassin\w*|massacre\w*|attack\w*|crash\w*|murder\w*|execut\w*|riot\w*|coup|terror\w*|shoot\w*|shot|genocide|hijack\w*|troops|army|invad\w*|invasion|rebel\w*|siege|dies|died|deaths?|explosion|sinks?|sank|suicide|protest\w*|arrest\w*|convict\w*|abus\w*|rape\w*)\b"
                 r"|savaş|muhareb|öldür|bomba|suikast|katliam|saldır|düştü|idam|isyan|darbe|terör|işgal|ordu|kuşat|deprem|patla|çatış|intihar|tutukla|gözaltı|hapis|ölü|öldü|yaralı|kaza", re.I)

def get(url):
    for i in range(7):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'history-library/1.0', 'Accept-Encoding': 'gzip'})
            with urllib.request.urlopen(req, timeout=30) as r:
                raw = r.read()
                return json.loads(gzip.decompress(raw) if r.headers.get('Content-Encoding') == 'gzip' else raw)
        except Exception as e:
            err = e
            time.sleep(3 * (i + 1))
    raise err

def page(p, lang):
    return {'q': p.get('wikibase_item'), 'ad': p['titles']['normalized'], 'ozet': ' '.join(p.get('extract', '').split())[:330],
            'url': f"https://{lang}.wikipedia.org/wiki/" + urllib.parse.quote(p['titles']['canonical'], safe="_(),:'!*")}

def day(d):
    f = os.path.join(OUT, d + '.json')
    if os.path.exists(f): return
    feed = {l: get(f"https://{l}.wikipedia.org/api/rest_v1/feed/onthisday/all/{d.replace('-', '/')}") for l in ('tr', 'en')}
    out = []
    for l, n in (('en', 22), ('tr', 16)):
        seen = set(); k = 0
        for e in feed[l].get('selected', []) + feed[l].get('events', []):
            t = ' '.join(e['text'].split())
            if not e.get('year') or e['year'] < 1 or t[:60] in seen or BAD.search(t) or k >= n: continue
            seen.add(t[:60]); k += 1
            out.append({'tur': 'olay', 'dil': l, 'yil': e['year'], 'olay': t[:300], 'sayfa': [page(p, l) for p in e.get('pages', [])[:3]]})
    people = []
    for kind, tur in (('births', 'doğum'), ('deaths', 'vefat')):
        en = {(p.get('wikibase_item'), e.get('year')): (e, p) for e in feed['en'].get(kind, []) for p in e.get('pages', [])[:1]}
        for e in feed['tr'].get(kind, []):
            for p in e.get('pages', [])[:1]:
                hit = en.get((p.get('wikibase_item'), e.get('year')))
                if hit and p.get('wikibase_item'):
                    people.append({'tur': tur, 'dil': 'tr+en', 'yil': e['year'], 'olay': ' '.join(e['text'].split())[:200], 'sayfa': [page(p, 'tr'), page(hit[1], 'en')]})
    ids = list({x['sayfa'][0]['q'] for x in people})
    fame = {}
    for i in range(0, len(ids), 50):
        r = get('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=sitelinks&ids=' + '|'.join(ids[i:i + 50]))
        fame.update({q: len(v.get('sitelinks', {})) for q, v in r['entities'].items()})
    for tur in ('doğum', 'vefat'):
        l = sorted((x for x in people if x['tur'] == tur), key=lambda x: -fame.get(x['sayfa'][0]['q'], 0))[:14]
        for x in l: x['un'] = fame.get(x['sayfa'][0]['q'], 0)
        out += l
    for i, x in enumerate(out, 1): x['no'] = i
    json.dump(out, open(f + '.tmp', 'w'), ensure_ascii=False); os.rename(f + '.tmp', f)

def safe(d):
    try: day(d)
    except Exception as e: print('OLMADI', d, e, flush=True)

if __name__ == '__main__':
    days = sys.argv[1:] or [(date(2024, 1, 1) + timedelta(i)).strftime('%m-%d') for i in range(366)]
    with ThreadPoolExecutor(3) as p: list(p.map(safe, days))
    print('bitti', len([f for f in os.listdir(OUT) if f.endswith('.json')]))
