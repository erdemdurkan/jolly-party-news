/**
 * Haber denetimi. Kullanım: node check.js            → news/, history/ ve İngilizceleri (news-en/, history-en/)
 *                          node check.js --today     → üstüne: bugünün iki haber dosyasında da en az 5 sağlam haber var mı
 *                          node check.js --build DIR → sağlam haberlerden uygulamanın okuduğu dosyaları üretir
 * Bulut görevi yazdıktan sonra çalıştırır; yayın adımı da yalnız buradan geçen haberleri yayınlar.
 */
const fs = require('node:fs');
const path = require('node:path');

const CATEGORIES = ['sport', 'magazine', 'science', 'cinema', 'tv', 'weather', 'agenda', 'health', 'commodity', 'nature', 'tech'];
const ALPHABET = 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ';
const ENGLISH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const FEED_DAYS = 7; // oyun bugün dahil 7 günün haberini verir (news_store.dart keepDays)
const PER_DAY = 5;
const NEWS_AGE = 3; // olay en çok bu kadar gün önce olmuş olabilir (5 haber her gün bulunsun)
const BANNED =
  /(^| )(CUMHURBAŞKAN|MİLLETVEKİL|BAKANI |BAKANLI|SEÇİM|MİTİNG|İKTİDAR|MUHALEFET|HÜKÜMET|ÖLDÜ|ÖLÜ |ÖLÜM|ÖLEN|VEFAT|HAYATINI KAYBET|CENAZE|CİNAYET|CESET|KAZA |KAZADA|KAZASI|YARALI|YARALAN|TUTUKLA|GÖZALTI|HAPİS|MAHKEME|DAVA |DAVASI|SALDIRI|TERÖR|SAVAŞ|BOMBA|İDDİA|SÖYLENTİ|DEDİKODU|BOŞAN|İHANET)/;

/** Tarih olaylarında ünlü kişilerin vefatı olabilir (2026-12-22 kullanıcı); şiddet ve söylenti yine olmaz. */
const HISTORY_BANNED = /(^| )(CİNAYET|CESET|KAZADA|KAZASI|SALDIRI|TERÖR|SAVAŞ|BOMBA|İDAM|KATLİAM|SUİKAST|İNTİHAR|DARBE|HAPİS|TUTUKLA|İDDİA|SÖYLENTİ|DEDİKODU|BOŞAN|İHANET)/;

/** İngilizce metinlerde yasak konular. */
const BANNED_EN =
  /(^| )(PRESIDENT|SENATE|SENATOR|CONGRESS|PARLIAMENT|PRIME MINISTER|ELECTION|ELECTIONS|VOTERS|OPPOSITION PARTY|GOVERNMENT|DIED|DIES|DEAD|DEATH|DEATHS|FUNERAL|MURDER|MURDERED|KILLED|KILLS|CORPSE|CRASH|INJURED|WOUNDED|ARRESTED|PRISON|JAILED|COURT RULED|LAWSUIT|ATTACK|ATTACKED|TERROR|TERRORIST|WAR|BOMB|BOMBING|ALLEGED|ALLEGEDLY|RUMOUR|RUMOR|RUMOURED|RUMORED|GOSSIP|DIVORCE|DIVORCED)(?= |$)/;
const HISTORY_BANNED_EN =
  /(^| )(MURDER|MURDERED|KILLED|CORPSE|CRASH|ATTACK|ATTACKED|TERROR|TERRORIST|WAR|BOMB|BOMBING|EXECUTED|MASSACRE|ASSASSINATED|SUICIDE|COUP|PRISON|ARRESTED|ALLEGED|RUMOUR|RUMOR|GOSSIP|DIVORCE)(?= |$)/;

const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const tidy = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');
const lettersOf = (text) => [...text.replaceAll(' ', '')];
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && addDays(d, 0) === d;

function siteOf(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.hostname.replace(/^(www|m|amp)\./, '') : null;
  } catch {
    return null;
  }
}

/** Haberin sorunları; boş liste = yayınlanabilir. [day]: haber dosyasının günü ya da tarih dosyasının AA-GG'si; [en]: İngilizce. */
function check(item, day, en = false) {
  const bad = [];
  if (!item || typeof item !== 'object') return ['haber değil'];
  const history = day.length === 5;
  const text = tidy(item.text);
  const letters = lettersOf(text);
  const wrong = [...new Set(letters.filter((l) => !(en ? ENGLISH : ALPHABET).includes(l)))];
  if (wrong.length) bad.push(`text içinde olmaması gereken işaretler: ${wrong.join(' ')}`);
  if (letters.length < 85 || letters.length > 125) bad.push(`text ${letters.length} harf; boşluksuz 90–120 olmalı`);
  const long = text.split(' ').filter((w) => w.length > 15);
  if (long.length) bad.push(`15 harften uzun kelime: ${long.join(', ')}`);
  const banned = en ? (history ? HISTORY_BANNED_EN : BANNED_EN) : history ? HISTORY_BANNED : BANNED;
  if (banned.test(`${text} `)) bad.push('yasak konu');
  if (!isDay(item.date)) bad.push('date YYYY-AA-GG olmalı');
  else if (history ? item.date.slice(5) !== day : item.date > day || item.date < addDays(day, -NEWS_AGE)) bad.push(`date ${item.date} bu dosyaya uymuyor`);
  if (history ? item.category !== 'history' : !CATEGORIES.includes(item.category)) bad.push(`konu yanlış: ${item.category}`);
  if (tidy(item.detail).length < 15 || tidy(item.detail).length > 110) bad.push('detail 15–110 karakter olmalı');
  if (tidy(item.story).length < 120 || tidy(item.story).length > 700) bad.push('story 120–700 karakter olmalı');
  const sites = new Set((Array.isArray(item.sources) ? item.sources : []).map(siteOf).filter(Boolean));
  if (sites.size < (history ? 1 : 2)) bad.push(history ? 'kaynak adresi yok' : 'en az iki ayrı siteden kaynak gerekli');
  return bad;
}

/** Hediye harfler: sık geçen iki, orta sıklıkta iki harf. */
function giftsOf(text) {
  const count = new Map();
  for (const l of lettersOf(text)) count.set(l, (count.get(l) || 0) + 1);
  const order = [...count].sort((a, b) => b[1] - a[1] || ALPHABET.indexOf(a[0]) - ALPHABET.indexOf(b[0])).map(([l]) => l);
  const mid = Math.floor(order.length / 2);
  return [order[0], order[2], order[mid], order[mid + 1]].join('');
}

/** Aynı olay mı: ortak kelime oranı (ekler değişse de tutsun diye ilk 5 harf). */
function sameStory(a, b) {
  const words = (t) => new Set(t.split(' ').filter((w) => w.length > 3).map((w) => w.slice(0, 5)));
  const x = words(a);
  const y = words(b);
  return [...x].filter((w) => y.has(w)).length / Math.max(1, Math.min(x.size, y.size)) >= 0.6;
}

/** Klasördeki dosyaları okur: [{day, good, problems}] (yeniden eskiye). */
function load(root, dir) {
  const en = dir.endsWith('-en');
  const name = dir.startsWith('news') ? /^\d{4}-\d{2}-\d{2}\.json$/ : /^\d{2}-\d{2}\.json$/;
  const full = path.join(root, dir);
  const files = fs.existsSync(full) ? fs.readdirSync(full).filter((f) => f.endsWith('.json')).sort() : [];
  const news = dir.startsWith('news');
  let seen = [];
  return files
    .map((f) => {
      const day = f.slice(0, -5);
      const problems = [];
      const good = [];
      if (!news) seen = []; // tarih olayları yalnız kendi gününde karşılaştırılır
      if (!name.test(f)) return { day, good, problems: [`${f}: dosya adı yanlış`] };
      let items;
      try {
        items = JSON.parse(fs.readFileSync(path.join(full, f), 'utf8')).items;
        if (!Array.isArray(items)) throw new Error('items listesi yok');
      } catch (e) {
        return { day, good, problems: [`${f}: ${e.message}`] };
      }
      for (const item of items) {
        const bad = check(item, day, en);
        const text = tidy(item?.text);
        if (!bad.length && seen.some((s) => sameStory(s, text))) bad.push('aynı haber daha önce yazılmış');
        if (!bad.length && good.length >= PER_DAY) continue; // yedek haber: baştaki 5'ten biri bozuksa yerine geçer
        if (bad.length) problems.push(`${dir}/${f}: "${text.slice(0, 50)}…"\n   ${bad.join('\n   ')}`);
        else {
          seen.push(text);
          good.push({ category: item.category, date: item.date, text, detail: tidy(item.detail), story: String(item.story).trim(), gifts: giftsOf(text), sources: item.sources });
        }
      }
      return { day, good, problems };
    })
    .reverse();
}

/** Bir dilin dosyaları: feed.json + history/ (İngilizce: feed-en.json + history-en/). */
function buildLanguage(root, out, end) {
  fs.mkdirSync(path.join(out, `history${end}`), { recursive: true });
  const news = load(root, `news${end}`).filter((d) => d.good.length);
  const oldest = news.length ? addDays(news[0].day, -FEED_DAYS) : '';
  const feed = news.filter((d) => d.day > oldest).flatMap((d) => d.good.map((g, i) => ({ id: `${d.day}-${i + 1}-${g.category}`, ...g })));
  fs.writeFileSync(path.join(out, `feed${end}.json`), JSON.stringify({ items: feed }));
  const history = load(root, `history${end}`).filter((d) => d.good.length);
  for (const d of history) {
    fs.writeFileSync(path.join(out, `history${end}`, `${d.day}.json`), JSON.stringify({ items: d.good.map((g, i) => ({ id: `h-${d.day}-${i + 1}`, ...g })) }));
  }
  return { feed: feed.length, history: history.length };
}

function build(root, out) {
  return { ...buildLanguage(root, out, ''), en: buildLanguage(root, out, '-en') };
}

/** İngilizcesi eksik ilk [n] tarih günü, bugünden başlayarak. */
function missingHistory(root, today, n) {
  const list = [];
  for (let i = 0; i < 366 && list.length < n; i++) {
    const d = addDays(today, i).slice(5);
    if (!fs.existsSync(path.join(root, 'history-en', `${d}.json`))) list.push(d);
  }
  return list;
}

/** Günün iki haber dosyasındaki eksikler. */
function short(root, today) {
  return ['news', 'news-en'].flatMap((dir) => {
    const n = load(root, dir).find((d) => d.day === today)?.good.length ?? 0;
    return n >= PER_DAY ? [] : [`${dir}/${today}.json: ${n} sağlam haber var, ${PER_DAY - n} haber daha gerekli`];
  });
}

const turkeyToday = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);

module.exports = { check, giftsOf, sameStory, load, build, addDays, missingHistory, short };

if (require.main === module) {
  const i = process.argv.indexOf('--build');
  if (i > 0) console.log(build(__dirname, process.argv[i + 1]));
  const at = process.argv.indexOf('--missing');
  if (at > 0) {
    console.log(missingHistory(__dirname, turkeyToday(), Number(process.argv[at + 1]) || 3).join('\n'));
    process.exit();
  }
  const problems = [];
  for (const dir of ['news', 'news-en', 'history', 'history-en']) {
    const days = load(__dirname, dir);
    if (dir.startsWith('news')) for (const d of days.slice(0, 8)) console.log(`${dir} ${d.day}: ${d.good.length} sağlam`);
    else console.log(`${dir}: ${days.length} gün, ${days.reduce((n, d) => n + d.good.length, 0)} sağlam`);
    problems.push(...days.flatMap((d) => d.problems));
  }
  if (process.argv.includes('--today')) problems.push(...short(__dirname, turkeyToday()));
  if (problems.length) console.log(`\nSORUNLAR\n${problems.join('\n')}`);
  if (problems.length && i < 0) process.exitCode = 1;
}
