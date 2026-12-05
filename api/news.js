// Server-side news fetch for StitchWire Live Wire.
// Fetches Google News RSS directly (no rss2json), cached on Vercel's CDN for 30 min.
const FEEDS = [
  { cat:"Bangladesh RMG", q:'Bangladesh (garment OR RMG OR BGMEA OR apparel) when:30d' },
  { cat:"Automation", q:'(garment OR apparel OR sewing OR textile) (robot OR automation OR humanoid OR AI factory) when:30d' },
  { cat:"Automation", q:'sewing robot when:30d' },
  { cat:"Automation", q:'humanoid robot garment factory when:30d' },
  { cat:"Automation", q:'textile automation when:30d' },
  { cat:"Trade & Tariffs", q:'Bangladesh (apparel OR garment) (tariff OR exports OR EPB OR LDC) when:30d' },
  { cat:"Workers", q:'Bangladesh garment workers (wage OR protest OR jobs OR safety) when:30d' },
  { cat:"Rivals", q:'(Vietnam OR Cambodia OR India OR China) (garment OR apparel OR textile) exports when:30d' },
  { cat:"Fashion & Buyers", q:'(H&M OR Inditex OR Zara OR Primark OR Walmart) sourcing (Bangladesh OR garment suppliers) when:30d' }
];
const url = q => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=en-US&gl=US&ceid=US:en';
const tag = (s, t) => { const m = s.match(new RegExp('<' + t + '[^>]*>([\\s\\S]*?)</' + t + '>')); return m ? m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '').trim() : ''; };
const ent = s => s.replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&#(\d+);/g,(_,n)=>String.fromCharCode(n)).replace(/&amp;/g,'&');

async function one(f) {
  const r = await fetch(url(f.q), { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; StitchWire/1.0)' } });
  if (!r.ok) throw new Error(String(r.status));
  const xml = await r.text();
  const items = (xml.match(/<item>[\s\S]*?<\/item>/g) || []).map(it => {
    let title = ent(tag(it, 'title')), src = ent(tag(it, 'source'));
    const i = title.lastIndexOf(' - ');
    if (i > 20) { if (!src) src = title.slice(i + 3); title = title.slice(0, i); }
    return { title, src, link: ent(tag(it, 'link')), ts: Date.parse(tag(it, 'pubDate')) || 0, cat: f.cat };
  });
  if (!items.length) throw new Error('empty');
  return items;
}

module.exports = async (req, res) => {
  const results = await Promise.allSettled(FEEDS.map(one));
  const got = [], items = [];
  results.forEach((r, i) => { if (r.status === 'fulfilled') { got.push(i); items.push(...r.value); } });
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  // Cache only good results long; retry sooner when most feeds failed.
  res.setHeader('Cache-Control', got.length >= 5 ? 's-maxage=1800, stale-while-revalidate=86400' : 's-maxage=120');
  res.status(200).send(JSON.stringify({ t: Date.now(), total: FEEDS.length, got, items }));
};
