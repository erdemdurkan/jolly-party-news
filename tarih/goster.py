"""Bir ya da birkaç günün aday olaylarını kısaca yazar: python3 tarih/goster.py 01-05 01-06"""
import json, os, sys
V = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'veri')
LIMIT = {('olay', 'en'): 13, ('olay', 'tr'): 13, ('doğum', 'tr+en'): 8, ('vefat', 'tr+en'): 8}
for d in sys.argv[1:]:
    print(f'\n== {d}')
    n = {}
    for x in json.load(open(f'{V}/{d}.json')):
        k = (x['tur'], x['dil']); n[k] = n.get(k, 0) + 1
        if n[k] > LIMIT[k]: continue
        p = x['sayfa'][0] if x['sayfa'] else {'ad': '', 'ozet': ''}
        print(f"{x['no']}|{x['tur']}|{x['yil']}|{x['olay'][:190]}" + (f" || {p['ad']}: {p['ozet'][:170]}" if p['ozet'] else ''))
