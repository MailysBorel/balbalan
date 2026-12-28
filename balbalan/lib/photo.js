// Photos des joueurs de tennis quand ESPN n'en a pas : celles de leur fiche Wikidata (les photos des pages Wikipédia),
// hébergées sur Wikimedia Commons. Libres, mais il faut citer l'auteur et la licence (credit).
//
// 1. Un ANNUAIRE « nom → fichier photo » de tous les joueurs ATP / WTA qui ont une photo (~3 700), téléchargé en une seule
//    requête Wikidata (≈ 40 s) une fois par semaine par la tâche planifiée Vercel (/api/photo-index), gardé dans Upstash.
// 2. Pour afficher des photos (classement, page joueur…), on cherche les noms dans l'annuaire puis on demande les images
//    réduites + crédits à Commons par paquets de 50. Chaque résultat est gardé dans Upstash (hash « photos »).
// 3. Un joueur absent de l'annuaire est cherché un par un sur Wikidata (page joueur / match seulement : limite de requêtes).
import { redis } from './notify';

const UA = { 'User-Agent': 'Balbalan/1.0 (https://balbalanofficiel.vercel.app ; scores sportifs)' };
export const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const WEEK = 7 * 864e5;
const memo = new Map();
let index = null, indexAt = 0; // annuaire en mémoire, relu dans Upstash au plus une fois par heure

const db = () => { try { return redis(); } catch { return null; } };
async function json(url, opts = {}) {
  const r = await fetch(url, { headers: { ...UA, ...(opts.headers || {}) }, cache: 'no-store', signal: opts.signal });
  if (!r.ok) throw new Error(`${r.status} ${url.slice(0, 80)}`);
  return r.json();
}

// ---------- 1. Annuaire (tâche hebdomadaire) ----------
export async function buildIndex() {
  const q = `SELECT ?label ?img WHERE {
    ?p wdt:P106 wd:Q10833314; wdt:P18 ?img.
    { ?p wdt:P536 [] } UNION { ?p wdt:P597 [] }
    ?p rdfs:label ?label FILTER(lang(?label) = "en")
  }`; // joueurs de tennis (P106) avec photo (P18) et identifiant ATP (P536) ou WTA (P597)
  const ctl = new AbortController(), stop = setTimeout(() => ctl.abort(), 55e3);
  try {
    const d = await json('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q),
      { headers: { Accept: 'application/sparql-results+json' }, signal: ctl.signal });
    const map = {};
    for (const b of d.results?.bindings || []) {
      const k = norm(b.label?.value), f = decodeURIComponent(String(b.img?.value || '').split('/').pop() || '');
      if (k && f && !map[k]) map[k] = f;
    }
    const n = Object.keys(map).length;
    if (n < 500) throw new Error(`annuaire suspect (${n} joueurs)`); // on ne remplace pas un bon annuaire par un mauvais
    index = map; indexAt = Date.now();
    const base = db(); if (base) await base.set('photo-index', { t: Date.now(), map });
    return n;
  } finally { clearTimeout(stop); }
}
async function getIndex() {
  if (index && Date.now() - indexAt < 3600e3) return index;
  const base = db();
  if (base) { try { const v = await base.get('photo-index'); if (v?.map) { index = v.map; indexAt = Date.now(); } } catch {} }
  return index || {};
}

// ---------- 2. Images réduites + crédits, par paquets de 50 fichiers ----------
async function commons(files) {
  const out = {};
  for (let i = 0; i < files.length; i += 50) {
    const part = files.slice(i, i + 50);
    const d = await json(`https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=320&titles=${encodeURIComponent(part.map(f => 'File:' + f).join('|'))}`);
    // Commons renvoie les titres « normalisés » (espaces, majuscule) : on retrouve le fichier demandé par son titre
    const back = Object.fromEntries((d.query?.normalized || []).map(x => [x.to, x.from.replace(/^File:/, '')]));
    for (const p of Object.values(d.query?.pages || {})) {
      const ii = p.imageinfo?.[0]; if (!ii?.thumburl) continue;
      const m = ii.extmetadata || {}, artist = (m.Artist?.value || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      const file = back[p.title] || p.title.replace(/^File:/, '');
      out[file] = { url: ii.thumburl, credit: [artist, m.LicenseShortName?.value, 'Wikimedia Commons'].filter(Boolean).join(' · '), page: ii.descriptionurl };
    }
  }
  return out;
}

// Photos d'une liste de noms (classement) : { nom: { url, credit, page } } pour ceux qui en ont une.
// Pas de recherche un par un ici : seulement l'annuaire (sinon trop de requêtes pour 200 joueurs).
export async function photosFor(names) {
  const keys = [...new Set(names.map(norm).filter(k => k.length >= 3))], now = Date.now(), res = {};
  const base = db(), cached = {};
  if (base && keys.length) { try { const v = await base.hmget('photos', ...keys); keys.forEach((k, i) => { if (v?.[k] ?? v?.[i]) cached[k] = v[k] ?? v[i]; }); } catch {} }
  const idx = await getIndex(), need = [];
  for (const k of keys) {
    const c = cached[k] || memo.get(k);
    if (c && (c.url || now - c.t < WEEK)) { if (c.url) res[k] = c; continue; }
    if (idx[k]) need.push(k);
  }
  if (need.length) {
    let info = {};
    try { info = await commons(need.map(k => idx[k])); } catch {}
    const save = {};
    for (const k of need) { const v = info[idx[k]] ? { ...info[idx[k]], t: now } : { t: now }; memo.set(k, v); save[k] = v; if (v.url) res[k] = v; }
    if (base) { try { await base.hset('photos', save); } catch {} }
  }
  return Object.fromEntries(names.map(n => [n, res[norm(n)]]).filter(([, v]) => v).map(([n, { t, ...v }]) => [n, v]));
}

// ---------- 3. Un seul joueur (page joueur / match) : annuaire, sinon recherche Wikidata ----------
async function search(name) {
  const s = await json(`https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&language=en&type=item&limit=7&search=${encodeURIComponent(name)}`);
  const last = norm(name).split(' ').pop();
  const hit = (s.search || []).find(x => /tennis/i.test(x.description || '') && norm(x.label).includes(last));
  if (!hit) return null;
  const e = await json(`https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&property=P18&entity=${hit.id}`);
  return e.claims?.P18?.[0]?.mainsnak?.datavalue?.value || null;
}

export async function playerPhoto(name) {
  const key = norm(name);
  if (!key || key.length < 3) return null;
  const got = await photosFor([name]); // annuaire + cache
  if (got[name]) return got[name];
  const now = Date.now(), c = memo.get(key);
  if (c && !c.url && now - c.t < WEEK && c.searched) return null;
  const base = db();
  if (base) { try { const v = await base.hget('photos', key); if (v?.searched && now - v.t < WEEK) return v.url ? v : null; } catch {} }
  let found = null;
  try { const f = await search(name); if (f) found = (await commons([f]))[f] || null; } catch { return null; } // limite atteinte : on réessaiera
  const v = found ? { ...found, t: now, searched: 1 } : { t: now, searched: 1 };
  memo.set(key, v);
  if (base) { try { await base.hset('photos', { [key]: v }); } catch {} }
  return found;
}
