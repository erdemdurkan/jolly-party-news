"""Taslaktan örnek günleri kaynağıyla yan yana yazar: python3 tarih/ornek.py AA GG GG …"""
import json, os, sys
from collections import Counter
R = os.path.dirname(os.path.abspath(__file__)); m = sys.argv[1]; C = Counter()
for t in json.load(open(f'{R}/taslak/{m}.json')):
    x = next((x for x in json.load(open(f"{R}/veri/{t['gun']}.json")) if x['no'] == t['no']), None)
    C[x['tur'] if x else 'YOK'] += 1
    if t['gun'][3:] in sys.argv[2:]: print(t['gun'], x and (x['tur'], x['yil'], x['olay'][:70]), '\n ', t['cumle'], '|', t['detay'], '|', t['devam'])
print(dict(C))
