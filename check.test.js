const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const c = require('./check.js');

const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'history/12-23.json'), 'utf8')).items;
const news = (i, extra) => ({ ...seed[i], category: 'tech', date: '2026-12-24', sources: ['https://a.com/1', 'https://b.com/1'], ...extra });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'haber-'));

test('depodaki bütün dosyalar sağlam', () => {
  for (const dir of ['news', 'history', 'news-en', 'history-en']) for (const d of c.load(__dirname, dir)) assert.deepStrictEqual(d.problems, [], d.day);
});

test('denetim', () => {
  const bad = (i, day = '2026-12-25') => c.check(i, day).join('|');
  assert.strictEqual(bad(news(0)), '');
  assert.strictEqual(bad(news(0, { date: '2026-12-22' })), '');
  assert.match(bad(news(0, { date: '2026-12-21' })), /uymuyor/);
  assert.match(bad(news(0, { date: '2026-12-26' })), /uymuyor/);
  assert.match(bad(news(0, { sources: ['https://a.com/1', 'https://www.a.com/2'] })), /iki ayrı/);
  assert.match(bad(news(0, { category: 'history' })), /konu/);
  assert.match(bad(news(0, { text: 'KISA' })), /harf/);
  assert.match(bad(news(0, { text: `${seed[0].text} W5` })), /W 5/);
  assert.match(bad(seed[0], '12-24'), /uymuyor/);
  assert.match(bad(null), /haber değil/);
});

test('kütüphane: büyük harf çevirisi, ünlü vefatı olur, şiddet olmaz', () => {
  const { upper } = require('./tarih/yaz.js');
  assert.strictEqual(upper("Ankara'da ışık, hâlâ İyi: Frédéric Müller-Çığ!"), 'ANKARADA IŞIK HALA İYİ FREDERİC MÜLLER ÇIĞ');
  const say = (text) => c.check({ ...seed[0], text }, '12-23').join('|');
  assert.strictEqual(say('BİRÇOK DİLE ÇEVRİLEN MASALLARIYLA ÇOCUKLARIN SEVGİSİNİ KAZANAN ÜNLÜ DANİMARKALI YAZAR KOPENHAG KENTİNDE VEFAT ETTİ'), '');
  assert.match(say('BİRÇOK DİLE ÇEVRİLEN MASALLARIYLA ÇOCUKLARIN SEVGİSİNİ KAZANAN ÜNLÜ DANİMARKALI YAZAR BİR SALDIRI SONUCU VEFAT ETTİ'), /yasak/);
});

test('site üretimi: bozuk dosya ve haber atlanır, son 7 gün, günde en çok 5', () => {
  const root = tmp();
  fs.mkdirSync(path.join(root, 'news'));
  fs.mkdirSync(path.join(root, 'history'));
  const w = (f, v) => fs.writeFileSync(path.join(root, f), typeof v === 'string' ? v : JSON.stringify({ items: v }));
  w('news/2026-12-25.json', [news(0), news(0), news(1, { text: 'KISA' }), news(2)]);
  w('news/2026-12-24.json', '{bozuk');
  w('news/2026-12-19.json', [news(3, { date: '2026-12-19' })]); // 7. gün: kalır
  w('news/2026-12-18.json', [news(1, { date: '2026-12-18' })]); // 8. gün: çıkar
  w('history/12-23.json', seed);
  const out = path.join(root, '_site');
  assert.deepStrictEqual(c.build(root, out), { feed: 3, history: 1, en: { feed: 0, history: 0 } });
  const feed = JSON.parse(fs.readFileSync(path.join(out, 'feed.json'), 'utf8')).items;
  assert.deepStrictEqual(feed.map((i) => i.id), ['2026-12-25-1-tech', '2026-12-25-2-tech', '2026-12-19-1-tech']);
  assert.ok(feed.every((i) => i.gifts.length === 4));
});

test('İngilizce: Q W X olur, Türkçe harf ve yasak konu olmaz; yedek haber bozuğun yerine geçer; eksik gün sayılır', () => {
  const words = ['QUICK WINDS BOXED', 'RIVERS GLOWED', 'MUSEUMS OPENED', 'SINGERS TOURED', 'ROBOTS JUMPED', 'TIGERS RESTED', 'PLANETS ALIGNED'];
  const en = (i, extra) => news(0, { text: `${words[i]} ${'WHILE HAPPY VISITORS WATCHED THE BRIGHT SHOW FROM THE WIDE GREEN HILLS NEAR THE OLD HARBOUR'}`, ...extra });
  assert.deepStrictEqual(c.check(en(0), '2026-12-25', true), []);
  assert.match(c.check(en(0, { text: `${en(0).text} İ` }), '2026-12-25', true).join('|'), /İ/);
  assert.match(c.check(en(0, { text: en(0).text.replace('HAPPY', 'ARRESTED') }), '2026-12-25', true).join('|'), /yasak/);
  const root = tmp();
  fs.mkdirSync(path.join(root, 'news'));
  const items = Array.from({ length: 7 }, (_, i) => news(i % seed.length, i === 1 ? { text: 'KISA' } : {})).slice(0, 5);
  fs.writeFileSync(path.join(root, 'news/2026-12-25.json'), JSON.stringify({ items }));
  assert.deepStrictEqual(c.short(root, '2026-12-25').length, 2);
  fs.mkdirSync(path.join(root, 'history-en'));
  fs.writeFileSync(path.join(root, 'history-en/12-25.json'), '{}');
  assert.deepStrictEqual(c.missingHistory(root, '2026-12-25', 2), ['12-26', '12-27']);
});

test('birleştirme: yalnız yeni haber dosyası alınır, dal başka hiçbir şeyi değiştiremez', () => {
  const base = tmp();
  const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, stdio: 'pipe' }).toString();
  const [origin, work, ci] = ['o.git', 'w', 'ci'].map((d) => path.join(base, d));
  git(base, 'init', '-q', '--bare', '-b', 'main', origin);
  git(base, 'clone', '-q', origin, work);
  fs.cpSync(path.join(__dirname, 'merge.sh'), path.join(work, 'merge.sh'));
  for (const d of ['news', 'history']) fs.mkdirSync(path.join(work, d));
  fs.writeFileSync(path.join(work, 'history/12-23.json'), 'ilk');
  fs.writeFileSync(path.join(work, 'check.js'), 'asıl');
  git(work, 'checkout', '-qb', 'main');
  git(work, 'add', '.');
  git(work, 'commit', '-qm', 'ilk');
  git(work, 'push', '-q', 'origin', 'main');
  git(work, 'checkout', '-qb', 'claude/haber-2026-12-25');
  fs.writeFileSync(path.join(work, 'news/2026-12-25.json'), 'yeni');
  fs.writeFileSync(path.join(work, 'history/12-23.json'), 'değişti');
  fs.writeFileSync(path.join(work, 'check.js'), 'değişti');
  fs.writeFileSync(path.join(work, 'news/kotu.sh'), 'x');
  fs.symlinkSync('/etc/hosts', path.join(work, 'news/2026-12-26.json'));
  git(work, 'add', '.');
  git(work, 'commit', '-qm', 'görev');
  git(work, 'push', '-q', 'origin', 'claude/haber-2026-12-25');
  git(base, 'clone', '-q', origin, ci);
  execFileSync('./merge.sh', { cwd: ci, stdio: 'pipe' });
  execFileSync('./merge.sh', { cwd: ci, stdio: 'pipe' }); // ikinci kez: yapacak iş yok, hata da yok
  assert.deepStrictEqual(git(ci, 'ls-tree', '-r', '--name-only', 'origin/main').trim().split('\n'), ['check.js', 'history/12-23.json', 'merge.sh', 'news/2026-12-25.json']);
  assert.strictEqual(fs.readFileSync(path.join(ci, 'check.js'), 'utf8'), 'asıl');
  assert.strictEqual(fs.readFileSync(path.join(ci, 'history/12-23.json'), 'utf8'), 'ilk');
});
