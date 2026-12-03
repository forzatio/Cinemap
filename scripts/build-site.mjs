// Cinemap — génère le site statique publié par GitHub Pages :
// les fichiers de l'application + une page par lieu, par film et par ville, l'index des lieux,
// le plan du site (sitemap.xml) et robots.txt, à partir des données publiques de Supabase.
//
// Usage : node scripts/build-site.mjs [--fixture donnees.json] [--out _site]
// Sans dépendance : Node 20+ suffit (fetch intégré).

import { readFile, writeFile, mkdir, cp, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://cinemap.work";
const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
const OUT = resolve(ROOT, opt("--out") || "_site");

// Fichiers de l'application copiés tels quels
const STATIC = ["index.html", "app.js", "style.css", "config.js", "confidentialite.html", "ads.txt", "CNAME", "og.png"];

/* ---------- Outils ---------- */
export const slugify = s => (s || "").toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/&/g, " et ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
export const lieuSlug = d => `${slugify(`${d.film} ${d.lieu}`).slice(0, 70).replace(/-+$/, "")}-${d.id.slice(0, 4)}`;
const filmSlug = d => slugify(`${d.film}${d.annee ? " " + d.annee : ""}`);
const villeSlug = d => slugify(`${d.ville || ""} ${d.pays || ""}`);
const esc = s => (s ?? "").toString().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const jsonld = o => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const coupe = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");
const fr = (a, b) => (a || "").localeCompare(b || "", "fr");

/* ---------- Données ---------- */
async function lireConfig() {
  const src = await readFile(join(ROOT, "config.js"), "utf8");
  const url = src.match(/supabaseUrl:\s*"([^"]+)"/)[1];
  const key = src.match(/supabaseKey:\s*"([^"]+)"/)[1];
  const ads = (src.match(/adsenseClient:\s*"([^"]+)"/) || [])[1] || null;
  const cfToken = (src.match(/cloudflareAnalyticsToken:\s*"([^"]+)"/) || [])[1] || null;
  return { url, key, ads, cfToken };
}

async function chargerDonnees(cfg) {
  const fixture = opt("--fixture");
  if (fixture) return JSON.parse(await readFile(fixture, "utf8"));
  const get = async table => {
    const r = await fetch(`${cfg.url}/rest/v1/${table}?select=*`, { headers: { apikey: cfg.key, Authorization: `Bearer ${cfg.key}` } });
    if (!r.ok) throw new Error(`${table} : HTTP ${r.status} ${await r.text()}`);
    return r.json();
  };
  // Lecture en visiteur anonyme : les règles d'accès excluent déjà les contenus retirés par la communauté
  const [lieux, photos, profils] = await Promise.all([get("lieux"), get("photos"), get("profiles")]);
  return { lieux, photos, profils };
}

/* ---------- Gabarit ---------- */
// Balise de mesure d'audience (Cloudflare Web Analytics, sans cookie), ajoutée à chaque page si un jeton est configuré
let BEACON = "";
const beacon = token => token && /^[a-f0-9]{32}$/i.test(token)
  ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${token}"}'></script>`
  : "";

function page({ titre, description, chemin, image, contenu, donneesStructurees = [], ads }) {
  const url = SITE + chemin;
  const img = image || `${SITE}/og.png`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titre)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Cinemap">
<meta property="og:locale" content="fr_FR">
<meta property="og:title" content="${esc(titre)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${esc(img)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@600;800&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/pages.css">
${ads ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(ads)}" crossorigin="anonymous"></script>` : ""}
${donneesStructurees.map(jsonld).join("\n")}
</head>
<body>
<header class="top">
  <a class="brand" href="/">Cinemap</a>
  <nav><a href="/">La carte</a><a href="/lieux/">Tous les lieux</a></nav>
</header>
<main class="wrap">
${contenu}
</main>
<footer class="foot">
  <p><a href="/">Cinemap</a>, la carte communautaire des lieux de tournage. Tu connais un lieu ? <a href="/">Épingle-le sur la carte</a>.</p>
  <p><a href="/confidentialite.html">Confidentialité et mentions légales</a></p>
</footer>
${BEACON}
</body>
</html>
`;
}

const fil = items => `<nav class="crumbs" aria-label="Fil d'Ariane">${items.map(([t, h]) => h ? `<a href="${h}">${esc(t)}</a>` : `<span>${esc(t)}</span>`).join(" › ")}</nav>`;
const breadcrumbLd = items => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: items.map(([t, h], i) => ({ "@type": "ListItem", position: i + 1, name: t, ...(h ? { item: SITE + h } : {}) })),
});
const carteLieu = d => `<li><a href="/lieu/${lieuSlug(d)}/"><span class="t">${esc(d.lieu)}</span><span class="s">${esc(d.film)}${d.annee ? ` (${d.annee})` : ""} · ${esc([d.ville, d.pays].filter(Boolean).join(", "))}</span></a></li>`;

/* ---------- Pages ---------- */
function pageLieu(d, ctx) {
  const ps = ctx.photosDe(d.id);
  const pf = ps.find(p => p.type === "film"), pn = ps.find(p => p.type === "aujourdhui");
  const lieuComplet = [d.lieu, d.ville, d.pays].filter(Boolean).join(", ");
  const filmTxt = `${d.film}${d.annee ? ` (${d.annee})` : ""}`;
  const intro = d.scene
    ? d.scene
    : `${d.lieu}${d.ville ? `, à ${d.ville}` : ""}, apparaît dans « ${d.film} »${d.annee ? ` (${d.annee})` : ""}${d.realisateur ? `, réalisé par ${d.realisateur}` : ""}.`;
  const titre = `${d.film} : le lieu de tournage ${d.lieu}${d.ville ? ` (${d.ville})` : ""} | Cinemap`;
  const description = coupe(d.scene ? `Où a été tourné « ${d.film} » ? ${d.lieu}${d.ville ? `, ${d.ville}` : ""}. ${d.scene}` : `Où a été tourné « ${d.film} » ? ${intro}`, 158);
  const crumbs = [["Cinemap", "/"], ["Tous les lieux", "/lieux/"]];
  if (d.ville) crumbs.push([d.ville, `/ville/${villeSlug(d)}/`]);
  crumbs.push([d.lieu, null]);

  const memeFilm = ctx.lieux.filter(x => x.id !== d.id && filmSlug(x) === filmSlug(d));
  const memeVille = ctx.lieux.filter(x => x.id !== d.id && d.ville && villeSlug(x) === villeSlug(d)).slice(0, 12);
  const photosHtml = [pf, pn].filter(Boolean).map(p => `<figure><img src="${ctx.photoUrl(p.chemin)}" alt="${esc(p.type === "film" ? `${d.lieu} dans ${d.film}` : `${d.lieu} aujourd'hui`)}" loading="lazy" width="800" height="500"><figcaption>${p.type === "film" ? "Dans le film" : "Aujourd'hui"}</figcaption></figure>`).join("");
  const osm = `https://www.openstreetmap.org/?mlat=${d.lat}&mlon=${d.lng}#map=17/${d.lat}/${d.lng}`;
  const iti = `https://www.google.com/maps/dir/?api=1&destination=${d.lat},${d.lng}`;

  const contenu = `
${fil(crumbs)}
<article class="lieu">
  <p class="eyebrow">Lieu de tournage</p>
  <h1>${esc(d.lieu)}</h1>
  <p class="lede">Dans <a href="/film/${filmSlug(d)}/">« ${esc(d.film)} »</a>${d.annee ? ` (${d.annee})` : ""}${d.realisateur ? ` de ${esc(d.realisateur)}` : ""}</p>
  <div class="slate"><div class="bar"></div><dl>
    <dt>Film</dt><dd><a href="/film/${filmSlug(d)}/">${esc(d.film)}</a></dd>
    ${d.annee ? `<dt>Année</dt><dd>${d.annee}</dd>` : ""}
    ${d.realisateur ? `<dt>Réal.</dt><dd>${esc(d.realisateur)}</dd>` : ""}
    <dt>Lieu</dt><dd>${esc(d.lieu)}</dd>
    ${d.ville ? `<dt>Ville</dt><dd><a href="/ville/${villeSlug(d)}/">${esc([d.ville, d.pays].filter(Boolean).join(", "))}</a></dd>` : ""}
    <dt>GPS</dt><dd>${(+d.lat).toFixed(5)}, ${(+d.lng).toFixed(5)}</dd>
  </dl></div>
  <h2>La scène</h2>
  <p>${esc(intro)}</p>
  ${photosHtml ? `<h2>Le film et aujourd'hui</h2><div class="photos">${photosHtml}</div>` : ""}
  <h2>S'y rendre</h2>
  <p>${esc(lieuComplet)}.</p>
  <p class="actions"><a class="btn primary" href="/#lieu-${d.id}">Voir sur la carte Cinemap</a><a class="btn" href="${iti}" rel="noopener">Itinéraire</a><a class="btn" href="${osm}" rel="noopener">OpenStreetMap</a></p>
  ${d.auteur ? `<p class="muted">Lieu ajouté par ${esc(ctx.pseudo(d.auteur))}.</p>` : ""}
</article>
${memeFilm.length ? `<section><h2>Autres lieux de tournage de « ${esc(d.film)} »</h2><ul class="cards">${memeFilm.map(carteLieu).join("")}</ul></section>` : ""}
${memeVille.length ? `<section><h2>Autres lieux de tournage à ${esc(d.ville)}</h2><ul class="cards">${memeVille.map(carteLieu).join("")}</ul></section>` : ""}
`;
  const place = {
    "@context": "https://schema.org", "@type": "TouristAttraction",
    name: d.lieu, description: intro, url: `${SITE}/lieu/${lieuSlug(d)}/`,
    geo: { "@type": "GeoCoordinates", latitude: +d.lat, longitude: +d.lng },
    address: { "@type": "PostalAddress", ...(d.ville ? { addressLocality: d.ville } : {}), ...(d.pays ? { addressCountry: d.pays } : {}) },
    ...(pf || pn ? { image: [pf, pn].filter(Boolean).map(p => ctx.photoUrl(p.chemin)) } : {}),
    subjectOf: { "@type": "Movie", name: d.film, ...(d.annee ? { dateCreated: String(d.annee) } : {}), ...(d.realisateur ? { director: { "@type": "Person", name: d.realisateur } } : {}) },
  };
  return page({ titre, description, chemin: `/lieu/${lieuSlug(d)}/`, image: pf ? ctx.photoUrl(pf.chemin) : pn ? ctx.photoUrl(pn.chemin) : null, contenu, donneesStructurees: [place, breadcrumbLd(crumbs)], ads: ctx.ads });
}

function pageFilm(liste, ctx) {
  const d = liste[0];
  const filmTxt = `${d.film}${d.annee ? ` (${d.annee})` : ""}`;
  const villes = [...new Set(liste.map(x => x.ville).filter(Boolean))];
  const titre = `${filmTxt} : tous les lieux de tournage | Cinemap`;
  const description = coupe(`Où a été tourné « ${d.film} »${d.annee ? ` (${d.annee})` : ""}${d.realisateur ? ` de ${d.realisateur}` : ""} ? ${liste.length} lieu${liste.length > 1 ? "x" : ""} de tournage${villes.length ? ` à ${villes.join(", ")}` : ""}, avec les scènes et comment s'y rendre.`, 158);
  const crumbs = [["Cinemap", "/"], ["Tous les lieux", "/lieux/"], [d.film, null]];
  const contenu = `
${fil(crumbs)}
<p class="eyebrow">Film</p>
<h1>Les lieux de tournage de « ${esc(d.film)} »</h1>
<p class="lede">${d.annee ? `Sorti en ${d.annee}` : "Film"}${d.realisateur ? `, réalisé par ${esc(d.realisateur)}` : ""}. ${liste.length} lieu${liste.length > 1 ? "x" : ""} sur Cinemap.</p>
<ul class="cards">${liste.map(carteLieu).join("")}</ul>
<p class="actions"><a class="btn primary" href="/#lieu-${d.id}">Voir sur la carte</a></p>
`;
  const movie = { "@context": "https://schema.org", "@type": "Movie", name: d.film, ...(d.annee ? { dateCreated: String(d.annee) } : {}), ...(d.realisateur ? { director: { "@type": "Person", name: d.realisateur } } : {}) };
  return page({ titre, description, chemin: `/film/${filmSlug(d)}/`, contenu, donneesStructurees: [movie, breadcrumbLd(crumbs)], ads: ctx.ads });
}

function pageVille(liste, ctx) {
  const d = liste[0];
  const films = [...new Set(liste.map(x => x.film))];
  const titre = `Lieux de tournage à ${d.ville} : films et séries | Cinemap`;
  const description = coupe(`${liste.length} lieu${liste.length > 1 ? "x" : ""} de tournage à ${d.ville}${d.pays ? ` (${d.pays})` : ""} : ${films.slice(0, 5).join(", ")}${films.length > 5 ? "…" : ""}. Retrouve les scènes et les adresses.`, 158);
  const crumbs = [["Cinemap", "/"], ["Tous les lieux", "/lieux/"], [d.ville, null]];
  const contenu = `
${fil(crumbs)}
<p class="eyebrow">Ville</p>
<h1>Lieux de tournage à ${esc(d.ville)}</h1>
<p class="lede">${liste.length} lieu${liste.length > 1 ? "x" : ""} de tournage${d.pays ? ` en ${esc(d.pays)}` : ""}, dans ${films.length} film${films.length > 1 ? "s" : ""}.</p>
<ul class="cards">${liste.sort((a, b) => fr(a.film, b.film)).map(carteLieu).join("")}</ul>
<p class="actions"><a class="btn primary" href="/#lieu-${d.id}">Voir sur la carte</a></p>
`;
  return page({ titre, description, chemin: `/ville/${villeSlug(d)}/`, contenu, donneesStructurees: [breadcrumbLd(crumbs)], ads: ctx.ads });
}

function pageIndex(ctx, parFilm, parVille) {
  const pays = new Map();
  for (const l of [...parVille.values()]) {
    const p = l[0].pays || "Autres";
    if (!pays.has(p)) pays.set(p, []);
    pays.get(p).push(l);
  }
  const blocsPays = [...pays.entries()].sort((a, b) => fr(a[0], b[0])).map(([p, villes]) => `
<section><h2>${esc(p)}</h2>
${villes.sort((a, b) => fr(a[0].ville, b[0].ville)).map(v => `<h3><a href="/ville/${villeSlug(v[0])}/">${esc(v[0].ville)}</a></h3><ul class="cards">${v.sort((a, b) => fr(a.film, b.film)).map(carteLieu).join("")}</ul>`).join("")}
</section>`).join("");
  const sansVille = ctx.lieux.filter(d => !d.ville);
  const films = [...parFilm.values()].sort((a, b) => fr(a[0].film, b[0].film));
  const contenu = `
<p class="eyebrow">Index</p>
<h1>Tous les lieux de tournage</h1>
<p class="lede">${ctx.lieux.length} lieux de tournage de ${parFilm.size} films, épinglés par la communauté Cinemap.</p>
<section><h2>Par film</h2><ul class="tags">${films.map(l => `<li><a href="/film/${filmSlug(l[0])}/">${esc(l[0].film)}${l[0].annee ? ` (${l[0].annee})` : ""}</a></li>`).join("")}</ul></section>
${blocsPays}
${sansVille.length ? `<section><h2>Autres lieux</h2><ul class="cards">${sansVille.map(carteLieu).join("")}</ul></section>` : ""}
`;
  return page({ titre: "Tous les lieux de tournage de films | Cinemap", description: `L'index des ${ctx.lieux.length} lieux de tournage de Cinemap, classés par pays, ville et film.`, chemin: "/lieux/", contenu, ads: ctx.ads });
}

const page404 = ctx => page({ titre: "Page introuvable | Cinemap", description: "Cette page n'existe pas ou plus.", chemin: "/404.html", contenu: `<h1>Page introuvable</h1><p class="lede">Ce lieu a peut-être été retiré ou renommé.</p><p class="actions"><a class="btn primary" href="/">Retour à la carte</a><a class="btn" href="/lieux/">Tous les lieux</a></p>`, ads: null });

/* ---------- Construction ---------- */
async function main() {
  const cfg = await lireConfig();
  const data = await chargerDonnees(cfg);
  const lieux = (data.lieux || []).filter(d => d.film && d.lieu && isFinite(d.lat) && isFinite(d.lng)).sort((a, b) => fr(a.film, b.film) || fr(a.lieu, b.lieu));
  const profils = Object.fromEntries((data.profils || []).map(p => [p.id, p.pseudo]));
  const ctx = {
    lieux, ads: cfg.ads,
    photoUrl: chemin => `${cfg.url}/storage/v1/object/public/photos/${chemin.split("/").map(encodeURIComponent).join("/")}`,
    photosDe: id => (data.photos || []).filter(p => p.lieu_id === id).sort((a, b) => (b.cree || "").localeCompare(a.cree || "")),
    pseudo: id => profils[id] || "un membre",
  };

  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  for (const f of STATIC) await cp(join(ROOT, f), join(OUT, f)).catch(() => console.warn(`(absent) ${f}`));
  await cp(join(ROOT, "scripts", "pages.css"), join(OUT, "pages.css"));
  BEACON = beacon(cfg.cfToken);
  if (BEACON) {
    for (const f of ["index.html", "confidentialite.html"]) {
      const p = join(OUT, f);
      await writeFile(p, (await readFile(p, "utf8")).replace("</body>", `${BEACON}\n</body>`));
    }
  }

  const ecrire = async (chemin, html) => { const dir = join(OUT, chemin); await mkdir(dir, { recursive: true }); await writeFile(join(dir, "index.html"), html); };
  const urls = [{ loc: "/", lastmod: null }, { loc: "/lieux/", lastmod: null }];
  const derniere = l => l.map(x => x.cree).sort().pop();

  for (const d of lieux) { await ecrire(`lieu/${lieuSlug(d)}`, pageLieu(d, ctx)); urls.push({ loc: `/lieu/${lieuSlug(d)}/`, lastmod: d.cree }); }
  const grouper = (cle, filtre = () => true) => { const m = new Map(); for (const d of lieux.filter(filtre)) { const k = cle(d); if (!m.has(k)) m.set(k, []); m.get(k).push(d); } return m; };
  const parFilm = grouper(filmSlug), parVille = grouper(villeSlug, d => d.ville);
  for (const [s, l] of parFilm) { await ecrire(`film/${s}`, pageFilm(l, ctx)); urls.push({ loc: `/film/${s}/`, lastmod: derniere(l) }); }
  for (const [s, l] of parVille) { await ecrire(`ville/${s}`, pageVille(l, ctx)); urls.push({ loc: `/ville/${s}/`, lastmod: derniere(l) }); }
  await ecrire("lieux", pageIndex(ctx, parFilm, parVille));
  await writeFile(join(OUT, "404.html"), page404(ctx));

  const jour = iso => (iso || new Date().toISOString()).slice(0, 10);
  await writeFile(join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url><loc>${SITE}${u.loc}</loc><lastmod>${jour(u.lastmod)}</lastmod></url>`).join("\n")}
</urlset>
`);
  await writeFile(join(OUT, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
  console.log(`${lieux.length} lieux, ${parFilm.size} films, ${parVille.size} villes → ${urls.length} adresses dans le sitemap.`);
}

main().catch(e => { console.error(e); process.exit(1); });
