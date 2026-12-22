"""veri/yeni.json'daki [gün, eski no, yeni no, cümle, detay, devam] satırlarıyla taslaktaki şüpheli maddeleri değiştirir."""
import json, os
R = os.path.dirname(os.path.abspath(__file__))
for g, old, no, c, d, v in json.load(open(f'{R}/veri/yeni.json')):
    p = f'{R}/taslak/{g[:2]}.json'; L = json.load(open(p))
    assert any(x['no'] == no for x in json.load(open(f'{R}/veri/{g}.json'))), (g, no)
    for t in L:
        if t['gun'] == g and t['no'] in (old, no): t.update(no=no, cumle=c, detay=d, devam=v); break
    else: print('bulunamadı', g, old)
    json.dump(L, open(p, 'w'), ensure_ascii=False, indent=0)
