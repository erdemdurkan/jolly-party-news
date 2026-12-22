"""Tarihte Bugün kütüphanesinin ham verisi: Vikipedi'nin (tr + en) gün sayfaları, 50'şerli paketlerle.
Kişiler yalnız iki dilin gün sayfasında da aynı yılla geçiyorsa ve Wikidata'da aynı kişiyse alınır.
Kullanım: python3 tarih/indir.py 02 03   (aylar)   Çıktı: tarih/veri/AA-GG.json (depoya konmaz)."""
import calendar, difflib, gzip, hashlib, json, os, re, sys, time, unicodedata, urllib.error, urllib.parse, urllib.request

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'veri')
os.makedirs(OUT, exist_ok=True)
EN = list(calendar.month_name)[1:]
TR = 'Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık'.split()
BAD = re.compile(r"\b(war|wars|battle|kill\w*|bomb\w*|assassin\w*|massacre\w*|attack\w*|crash\w*|murder\w*|execut\w*|riot\w*|coup|terror\w*|shoot\w*|shot|genocide|hijack\w*|troops|army|invad\w*|invasion|rebel\w*|siege|dies|died|deaths?|explo\w*|sinks?|sank|suicide|protest\w*|arrest\w*|convict\w*|abus\w*|rape\w*|earthquake|tornado|hurricane|election\w*|elected|impeach\w*|resign\w*|sentenced)\b"
                 r"|savaş|muhareb|öldür|bomba|suikast|katliam|saldır|düştü|idam|isyan|darbe|terör|işgal|ordu|kuşat|deprem|patla|çatış|intihar|tutukla|gözaltı|hapis|ölü|öldü|yaralı|kaza|istifa|seçim|sıkıyönetim|mahkeme|parti", re.I)

def get(host, **q):
    data = urllib.parse.urlencode({**q, 'format': 'json', 'formatversion': 2}).encode()
    for i in range(8):
        try:
            req = urllib.request.Request(f'https://{host}/w/api.php', data, {'User-Agent': 'history-library/1.0', 'Accept-Encoding': 'gzip'})
            with urllib.request.urlopen(req, timeout=60) as r:
                raw = r.read()
                d = json.loads(gzip.decompress(raw) if r.headers.get('Content-Encoding') == 'gzip' else raw)
            if 'error' not in d: return d
            wait = 6; print(host, d['error'].get('code'), file=sys.stderr, flush=True)
        except urllib.error.HTTPError as e:
            print(host, e.code, file=sys.stderr, flush=True)
            wait = int(e.headers.get('Retry-After') or 0) or 5 * (i + 1)
        except Exception as e:
            print(host, repr(e)[:100], file=sys.stderr, flush=True)
            wait = 5 * (i + 1)
        time.sleep(min(wait + 1, 65))
    raise SystemExit('Vikipedi yanıt vermedi')

def texts(host, titles):
    out = {}
    for i in range(0, len(titles), 25):
        d = get(host, action='query', prop='revisions', rvprop='content', rvslots='main', redirects=1, titles='|'.join(titles[i:i + 25]))['query']
        back = {x['to']: x['from'] for x in d.get('redirects', [])}
        for p in d['pages']:
            if p.get('revisions'): out[back.get(p['title'], p['title'])] = p['revisions'][0]['slots']['main']['content']
        time.sleep(4)
    return out

LINK = re.compile(r'\[\[([^\[\]|#]+)(?:#[^\[\]|]*)?(?:\|([^\[\]]*))?\]\]')

def lines(wiki):
    """Bölüm adıyla birlikte (yıl, düz metin, bağlantılar)."""
    wiki = re.sub(r'<!--.*?-->|<ref[^>/]*/>|<ref.*?</ref>', '', wiki, flags=re.S)
    for _ in range(4): wiki = re.sub(r'\{\{[^{}]*\}\}', '', wiki)
    part = ''
    for l in wiki.split('\n'):
        h = re.match(r'==([^=].*?)==\s*$', l)
        if h: part = h[1].strip().lower()
        m = re.match(r"\*+\s*(?:\[\[)?(?:[^\]|]*\|)?(\d{1,4})(?:\]\])?\s*(?:&[nm]dash;|[-–—:])\s*(.+)", l)
        if not m: continue
        raw = m[2]
        links = [a.strip() for a, _ in LINK.findall(raw) if ':' not in a and not re.fullmatch(r'\d+|\d+ \w+|\w+ \d+', a.strip())]
        bold = re.search(r"'''.*?\[\[([^\[\]|#]+)", raw)
        if bold and bold[1].strip() in links: links.remove(bold[1].strip()); links.insert(0, bold[1].strip())
        t = re.sub(r"<[^>]+>|'{2,}|\(''pictured''\)", '', LINK.sub(lambda k: k[2] or k[1], raw)).replace('&nbsp;', ' ').replace('&ndash;', '–')
        yield part, int(m[1]), ' '.join(t.split()), links

def fold(s):
    s = re.sub(r'\(.*?\)', '', s).lower().replace('ı', 'i')
    return re.sub(r'[^a-z ]', '', unicodedata.normalize('NFD', s)).strip()

url = lambda lang, t: f"https://{lang}.wikipedia.org/wiki/" + urllib.parse.quote(t[:1].upper() + t[1:].replace(' ', '_'), safe="_(),:'!*")

def month(m):
    days = range(1, calendar.monthrange(2024, m)[1] + 1)
    en = texts('en.wikipedia.org', [f'{EN[m - 1]} {d}' for d in days])
    sel = texts('en.wikipedia.org', [f'Wikipedia:Selected anniversaries/{EN[m - 1]} {d}' for d in days])
    tr = texts('tr.wikipedia.org', [f'{d} {TR[m - 1]}' for d in days])
    allp, res = {}, {}
    for d in days:
        out, seen = [], []
        E = list(lines(en.get(f'{EN[m - 1]} {d}', '')))
        T = list(lines(tr.get(f'{d} {TR[m - 1]}', '')))
        S = [x for x in lines(sel.get(f'Wikipedia:Selected anniversaries/{EN[m - 1]} {d}', '')) if not re.search(r'\((b|d)\.', x[2])]
        for lang, src in (('en', S + [x for x in E if x[0] == 'events']), ('tr', [x for x in T if x[0] == 'olaylar'])):
            for _, y, t, k in src:
                if y < 1 or not k or BAD.search(t) or any(y == b and difflib.SequenceMatcher(None, t[:70], a).ratio() > .6 for a, b in seen): continue
                seen.append((t[:70], y))
                out.append({'tur': 'olay', 'dil': lang, 'yil': y, 'olay': t[:300], 'sayfa': [{'ad': a, 'ozet': '', 'url': url(lang, a)} for a in k[:2]]})
        for tur, a, b in (('doğum', 'doğumlar', 'births'), ('vefat', 'ölümler', 'deaths')):
            by = {}
            for p, y, t, k in E:
                if p == b and k: by.setdefault(y, []).append(k[0])
            for p, y, t, k in T:
                if p != a or not k: continue
                best = max(by.get(y, []), key=lambda n: difflib.SequenceMatcher(None, fold(n), fold(k[0])).ratio(), default=None)
                if best and difflib.SequenceMatcher(None, fold(best), fold(k[0])).ratio() > .6:
                    x = {'tur': tur, 'dil': 'tr+en', 'yil': y, 'olay': t[:200], 'sayfa': [{'ad': k[0], 'ozet': '', 'url': url('tr', k[0])}, {'ad': best, 'ozet': '', 'url': url('en', best)}]}
                    out.append(x); allp.setdefault(best, []).append(x)
        res[d] = out
    names = sorted(allp)
    for i in range(0, len(names), 50):
        r = get('www.wikidata.org', action='wbgetentities', props='sitelinks', sites='enwiki', titles='|'.join(names[i:i + 50]))
        for v in r['entities'].values() if isinstance(r['entities'], dict) else r['entities']:
            s = v.get('sitelinks') or {}
            if 'enwiki' not in s or 'trwiki' not in s: continue
            for x in allp.get(s['enwiki']['title'], []):
                if s['trwiki']['title'].lower() == x['sayfa'][0]['ad'].replace('_', ' ').lower(): x['un'] = len(s)
        time.sleep(4)
    for d, out in res.items():
        keep = [x for x in out if x['tur'] == 'olay']
        for tur in ('doğum', 'vefat'): keep += sorted((x for x in out if x['tur'] == tur and x.get('un')), key=lambda x: -x['un'])[:14]
        for x in keep: x['no'] = hashlib.sha1(f"{x['tur']}{x['yil']}{x['olay']}".encode()).hexdigest()[:4]
        used = set()
        for x in keep:
            while x['no'] in used: x['no'] += 'b'
            used.add(x['no'])
        json.dump(keep, open(f'{OUT}/{m:02d}-{d:02d}.json', 'w'), ensure_ascii=False)
    n = [len(x) for x in res.values()]
    print(f'{m:02d}: {len(res)} gün', 'olay en az', min(sum(x["tur"] == "olay" for x in r) for r in res.values()), 'kişi en az', min(sum(bool(x.get("un")) for x in r) for r in res.values()), flush=True)

if __name__ == '__main__':
    for a in sys.argv[1:]: month(int(a))
