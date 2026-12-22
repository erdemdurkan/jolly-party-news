/**
 * Taslaktan "Tarihte Bugün" dosyalarını üretir: node tarih/yaz.js AA
 * Taslak (tarih/taslak/AA.json): [{gun:"AA-GG", no, cumle, detay, devam}]; no = goster.py'deki sıra numarası.
 * Yıl ve kaynak adresi taslaktan değil indirilen Vikipedi listesinden alınır; büyük harfli metin cümleden üretilir.
 */
const fs = require('node:fs');
const path = require('node:path');
const { check, sameStory } = require('../check.js');

const root = path.join(__dirname, '..');
const month = process.argv[2];

/** Cümle → bulmaca metni: Türkçe büyük harf, noktalama yok, yabancı işaretler sadeleşir. */
function upper(s) {
  const keep = 'ÇĞİÖŞÜ';
  return [...s.toLocaleUpperCase('tr')]
    .map((c) => (keep.includes(c) ? c : c.normalize('NFD').replace(/[\u0300-\u036f]/g, '')))
    .join('')
    .replace(/Ø/g, 'O').replace(/Ł/g, 'L').replace(/Æ/g, 'AE').replace(/ß/g, 'SS')
    .replace(/['’‘.,;:!?"“”()]/g, '')
    .replace(/[-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function build(draft, days) {
  const problems = [];
  const out = {};
  const seen = new Set();
  for (const day of days) {
    const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'veri', `${day}.json`), 'utf8'));
    const items = [];
    for (const t of draft.filter((t) => t.gun === day)) {
      const src = data.find((x) => x.no === t.no);
      const say = (m) => problems.push(`${day} no ${t.no} "${String(t.cumle).slice(0, 45)}…": ${m}`);
      if (!src) { say('bu numara o günün listesinde yok'); continue; }
      const text = upper(String(t.cumle ?? ''));
      const urls = src.sayfa.slice(0, src.tur === 'olay' ? 3 : 2).map((p) => p.url);
      const item = {
        category: 'history',
        date: `${String(src.yil).padStart(4, '0')}-${day}`,
        text,
        detail: String(t.detay ?? '').trim(),
        story: `${String(t.cumle ?? '').trim()}\n\n${String(t.devam ?? '').trim()}`,
        sources: urls,
      };
      const bad = check(item, day);
      if (bad.length) say(bad.join('; '));
      if (!String(t.devam).includes(String(src.yil))) say(`devam içinde yıl (${src.yil}) geçmeli`);
      const wrong = String(`${t.devam} ${t.detay}`).match(/\d{1,2} (Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık) \d{3,4}/g) || [];
      const names = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
      const own = `${Number(day.slice(3))} ${names[Number(day.slice(0, 2)) - 1]} ${src.yil}`;
      if (!wrong.includes(own)) say(`devam içinde tam tarih "${own}" geçmeli`);
      if (items.some((i) => sameStory(i.text, text))) say('aynı güne benzer iki olay');
      if (seen.has(text)) say('aynı metin başka günde de var');
      seen.add(text);
      items.push(item);
    }
    if (items.length !== 5) problems.push(`${day}: ${items.length} olay var, 5 olmalı`);
    out[day] = items;
  }
  return { out, problems };
}

module.exports = { upper, build };

if (require.main === module) {
  const draft = JSON.parse(fs.readFileSync(path.join(__dirname, 'taslak', `${month}.json`), 'utf8'));
  const only = process.argv.slice(3);
  const all = fs.readdirSync(path.join(__dirname, 'veri')).filter((f) => f.startsWith(`${month}-`) && f.endsWith('.json')).map((f) => f.slice(0, 5)).sort();
  // Elle yazılmış ilk günler (23–27 Aralık) ayrı duruyor; onlara dokunulmaz.
  const days = (only.length ? only : all).filter((d) => !['12-23', '12-24', '12-25', '12-26', '12-27'].includes(d));
  const { out, problems } = build(draft, days);
  if (problems.length) {
    console.log(`${problems.length} SORUN\n${problems.join('\n')}`);
    process.exitCode = 1;
  } else console.log(`${days.length} gün temiz`);
  if (process.env.YAZ) for (const [d, items] of Object.entries(out)) if (items.length === 5) fs.writeFileSync(path.join(root, 'history', `${d}.json`), JSON.stringify({ items }, null, 1));
}
