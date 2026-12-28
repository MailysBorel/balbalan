'use client';
// Photo d'un joueur de tennis : celle de Wikipédia en priorité, sinon celle d'ESPN, sinon son drapeau.
// - alt : photo Wikipédia déjà connue ({ url, credit, page } ou null), ex. classement → aucune requête en plus.
// - sans alt : on la demande à /api/photo (pages match / joueur) ; en attendant, le drapeau.
// Les photos Wikipédia sont libres à condition de citer l'auteur et la licence : crédit affiché au survol (title).
import { useEffect, useState } from 'react';

export function TennisPhoto({ t, alt, small = false }) {
  const [wiki, setWiki] = useState(alt); // undefined = pas encore demandée
  const [broken, setBroken] = useState({}); // images qui n'ont pas chargé
  useEffect(() => { setWiki(alt); setBroken({}); }, [t.name, t.photo, alt?.url]);
  useEffect(() => {
    if (wiki !== undefined) return;
    if (!t.name || t.name.includes('/')) { setWiki(null); return; } // double : pas de photo
    let on = true;
    fetch('/api/photo?name=' + encodeURIComponent(t.name)).then(r => r.json())
      .then(p => on && setWiki(p.url ? p : null)).catch(() => on && setWiki(null));
    return () => { on = false; };
  }, [wiki, t.name]);

  // ordre : Wikipédia, puis ESPN (une fois la réponse Wikipédia connue), puis drapeau
  const src = [wiki?.url, wiki !== undefined ? t.photo : null].find(u => u && !broken[u]);
  const credit = src && src === wiki?.url ? wiki.credit : null;
  if (src) return (
    <span className={small ? 'av-sm' : 'av-wrap'}>
      <span className={'av photo' + (small ? ' sm' : '')} title={credit ? `Photo : ${credit}` : undefined}>
        <img src={src} alt="" loading="lazy" onError={() => setBroken(b => ({ ...b, [src]: 1 }))} />
        {t.logo && <img className="flag-badge" src={t.logo} alt="" />}</span>
    </span>);
  if (small) return t.logo ? <img className="av-flag-sm" src={t.logo} alt="" loading="lazy" /> : null;
  return t.logo ? <span className="av flag"><img src={t.logo} alt="" />{t.logo2 && <img src={t.logo2} alt="" />}</span> : null;
}
