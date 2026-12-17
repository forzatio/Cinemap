// Cinemap — génère le site statique publié par GitHub Pages :
// les fichiers de l'application + une page par lieu, par film et par ville, l'index des lieux,
// le plan du site (sitemap.xml) et robots.txt, à partir des données publiques de Supabase.
//
// Usage : node scripts/build-site.mjs [--fixture donnees.json] [--out _site]
// Sans dépendance : Node 20+ suffit (fetch intégré).

import { readFile, writeFile, mkdir, cp, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GUIDES } from "./guides.mjs";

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

function page({ titre, description, chemin, image, contenu, donneesStructurees = [], ads, noindex = false }) {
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
${noindex ? `<meta name="robots" content="noindex, follow">
` : ""}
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
  <nav><a href="/">La carte</a><a href="/lieux/">Tous les lieux</a><a href="/guides/">Guides</a><a href="/a-propos/">À propos</a></nav>
</header>
<main class="wrap">
${contenu}
</main>
<footer class="foot">
  <p><a href="/">Cinemap</a>, la carte communautaire des lieux de tournage. Tu connais un lieu ? <a href="/">Épingle-le sur la carte</a>.</p>
  <p><a href="/guides/">Guides</a> · <a href="/a-propos/">À propos</a> · <a href="/#contact">Contact</a> · <a href="/confidentialite.html">Confidentialité et mentions légales</a></p>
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
const carteLieu = (d, extra) => `<li><a href="/lieu/${lieuSlug(d)}/"><span class="t">${esc(d.lieu)}</span><span class="s">${esc(d.film)}${d.annee ? ` (${d.annee})` : ""} · ${esc([d.ville, d.pays].filter(Boolean).join(", "))}${extra ? ` · ${esc(extra)}` : ""}</span></a></li>`;

/* ---------- Pages ---------- */
// Distance à vol d'oiseau en km (formule de haversine)
const distanceKm = (a, b) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
const fmtKm = km => km < 1 ? `${Math.round(km * 1000 / 50) * 50 || 50} m` : `${km < 10 ? km.toFixed(1).replace(".", ",") : Math.round(km)} km`;
// Une page sans scène, sans récit et sans photo n'apporte rien à Google : elle reste hors index tant qu'elle n'est pas complétée.
const lieuIndexable = (d, ctx) => !!(d.scene || d.recit || ctx.photosDe(d.id).length);
const paras = t => (t || "").split(/\n+/).map(x => x.trim()).filter(Boolean).map(x => `<p>${esc(x)}</p>`).join("\n  ");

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
  const proches = ctx.lieux.filter(x => x.id !== d.id && !memeFilm.includes(x))
    .map(x => ({ x, km: distanceKm(d, x) })).filter(o => o.km <= 60).sort((a, b) => a.km - b.km).slice(0, 6);
  const procheTxt = proches.length ? ` Le lieu de tournage le plus proche sur Cinemap est ${proches[0].x.lieu} (« ${proches[0].x.film} »), à ${fmtKm(proches[0].km)}.` : "";
  const figure = (p, i) => `<figure><img src="${ctx.photoUrl(p.chemin)}" alt="${esc(p.type === "film" ? `${d.lieu} dans ${d.film}` : `${d.lieu} aujourd'hui, photo de ${ctx.pseudo(p.auteur)}`)}" loading="lazy" width="800" height="500"><figcaption>${p.type === "film" ? "Dans le film" : "Aujourd'hui"} · ${esc(ctx.pseudo(p.auteur))}</figcaption></figure>`;
  const photosHtml = [pf, pn].filter(Boolean).map(figure).join("");
  const autres = ps.filter(p => p !== pf && p !== pn);
  const visiteurs = new Set(ps.filter(p => p.type === "aujourdhui").map(p => p.auteur)).size;
  const galerieHtml = autres.length ? `<h2>Les photos des visiteurs</h2><p class="muted">${ps.length} photos partagées${visiteurs > 1 ? ` par ${visiteurs} visiteurs` : ""}. Tu y es allé ? <a href="/#lieu-${d.id}">Ajoute la tienne</a>.</p><div class="photos mini">${autres.map(figure).join("")}</div>` : "";
  const guides = ctx.guidesDe(d.id);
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
  ${d.recit ? `<h2>Le lieu</h2>
  ${paras(d.recit)}` : ""}
  ${photosHtml ? `<h2>Le film et aujourd'hui</h2><div class="photos">${photosHtml}</div>` : `<p class="muted">Pas encore de photo de ce lieu. Tu y es allé ? <a href="/#lieu-${d.id}">Ajoute la tienne sur la carte</a>.</p>`}
  ${galerieHtml}
  <h2>S'y rendre</h2>
  <p>${esc(lieuComplet)}.${esc(procheTxt)}</p>
  ${d.acces ? `<p class="pratique"><strong>En pratique</strong> ${esc(d.acces)}</p>` : ""}
  <p class="actions"><a class="btn primary" href="/#lieu-${d.id}">Voir sur la carte Cinemap</a><a class="btn" href="${iti}" rel="noopener">Itinéraire</a><a class="btn" href="${osm}" rel="noopener">OpenStreetMap</a></p>
  ${guides.length ? `<p>À découvrir aussi dans ${guides.map(g => `le guide <a href="/guides/${g.slug}/">${esc(g.titre)}</a>`).join(" et ")}.</p>` : ""}
  ${d.auteur ? `<p class="muted">Lieu ajouté par ${esc(ctx.pseudo(d.auteur))}.</p>` : ""}
</article>
${memeFilm.length ? `<section><h2>Autres lieux de tournage de « ${esc(d.film)} »</h2><ul class="cards">${memeFilm.map(carteLieu).join("")}</ul></section>` : ""}
${proches.length ? `<section><h2>Lieux de tournage à proximité</h2><ul class="cards">${proches.map(o => carteLieu(o.x, `à ${fmtKm(o.km)}`)).join("")}</ul></section>` : ""}
`;
  const place = {
    "@context": "https://schema.org", "@type": "TouristAttraction",
    name: d.lieu, description: d.recit ? coupe(`${intro} ${d.recit}`, 500) : intro, url: `${SITE}/lieu/${lieuSlug(d)}/`,
    geo: { "@type": "GeoCoordinates", latitude: +d.lat, longitude: +d.lng },
    address: { "@type": "PostalAddress", ...(d.ville ? { addressLocality: d.ville } : {}), ...(d.pays ? { addressCountry: d.pays } : {}) },
    ...(ps.length ? { image: ps.slice(0, 10).map(p => ctx.photoUrl(p.chemin)) } : {}),
    subjectOf: { "@type": "Movie", name: d.film, ...(d.annee ? { dateCreated: String(d.annee) } : {}), ...(d.realisateur ? { director: { "@type": "Person", name: d.realisateur } } : {}) },
  };
  return page({ titre, description, chemin: `/lieu/${lieuSlug(d)}/`, image: pf ? ctx.photoUrl(pf.chemin) : pn ? ctx.photoUrl(pn.chemin) : null, contenu, donneesStructurees: [place, breadcrumbLd(crumbs)], ads: ctx.ads, noindex: !lieuIndexable(d, ctx) });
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
  return page({ titre, description, chemin: `/film/${filmSlug(d)}/`, contenu, donneesStructurees: [movie, breadcrumbLd(crumbs)], ads: ctx.ads, noindex: liste.length < 2 });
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
  return page({ titre, description, chemin: `/ville/${villeSlug(d)}/`, contenu, donneesStructurees: [breadcrumbLd(crumbs)], ads: ctx.ads, noindex: liste.length < 2 });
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

/* ---------- Guides ---------- */
const dateFr = iso => new Date(iso + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function pageGuide(g, ctx) {
  const etapes = g.etapes.map(e => ({ ...e, d: ctx.lieux.find(l => l.id === e.id) })).filter(e => e.d);
  const crumbs = [["Cinemap", "/"], ["Guides", "/guides/"], [g.titre, null]];
  const blocs = etapes.map((e, i) => {
    const d = e.d, ps = ctx.photosDe(d.id);
    const ph = ps.find(p => p.type === "aujourdhui") || ps.find(p => p.type === "film");
    return `<section class="etape">
  <p class="eyebrow">Étape ${i + 1} · ${esc([d.ville, d.pays].filter(Boolean).join(", "))}</p>
  <h2><a href="/lieu/${lieuSlug(d)}/">${esc(d.lieu)}</a></h2>
  <p class="lede">« ${esc(d.film)} »${d.annee ? ` (${d.annee})` : ""}${d.realisateur ? `, de ${esc(d.realisateur)}` : ""}</p>
  ${ph ? `<figure class="une"><img src="${ctx.photoUrl(ph.chemin)}" alt="${esc(`${d.lieu}, lieu de tournage de ${d.film}`)}" loading="lazy" width="800" height="500"><figcaption>${ph.type === "film" ? "Dans le film" : "Aujourd'hui"} · photo de ${esc(ctx.pseudo(ph.auteur))}</figcaption></figure>` : ""}
  ${e.texte.map(t => `<p>${esc(t)}</p>`).join("\n  ")}
  ${e.pratique ? `<p class="pratique"><strong>En pratique</strong> ${esc(e.pratique)}</p>` : ""}
  <p class="actions"><a class="btn" href="/lieu/${lieuSlug(d)}/">La fiche du lieu</a><a class="btn" href="/#lieu-${d.id}">Sur la carte</a><a class="btn" href="https://www.google.com/maps/dir/?api=1&amp;destination=${d.lat},${d.lng}" rel="noopener">Itinéraire</a></p>
</section>`;
  }).join("\n");
  const autres = GUIDES.filter(x => x.slug !== g.slug);
  const contenu = `
${fil(crumbs)}
<article class="guide">
  <p class="eyebrow">Guide · ${etapes.length} lieux</p>
  <h1>${esc(g.titre)}</h1>
  <p class="muted">Par l'équipe Cinemap · mis à jour le ${dateFr(g.maj)}</p>
  ${g.intro.map(t => `<p class="lede">${esc(t)}</p>`).join("\n  ")}
  <ol class="sommaire">${etapes.map(e => `<li>${esc(e.d.lieu)} <span class="muted">· « ${esc(e.d.film)} »</span></li>`).join("")}</ol>
  ${blocs}
  ${g.conseils && g.conseils.length ? `<section><h2>Nos conseils</h2><ul class="conseils">${g.conseils.map(c => `<li>${esc(c)}</li>`).join("")}</ul></section>` : ""}
</article>
${autres.length ? `<section><h2>D'autres guides</h2><ul class="cards">${autres.map(carteGuide).join("")}</ul></section>` : ""}
`;
  const ld = {
    "@context": "https://schema.org", "@type": "Article", headline: g.titre, description: g.court,
    dateModified: g.maj, inLanguage: "fr", author: { "@type": "Organization", name: "Cinemap", url: SITE },
    mainEntityOfPage: `${SITE}/guides/${g.slug}/`,
  };
  return page({ titre: `${g.titre} | Cinemap`, description: coupe(g.court, 158), chemin: `/guides/${g.slug}/`, contenu, donneesStructurees: [ld, breadcrumbLd(crumbs)], ads: ctx.ads });
}

const carteGuide = g => `<li><a href="/guides/${g.slug}/"><span class="t">${esc(g.titre)}</span><span class="s">${esc(g.court)}</span></a></li>`;

function pageGuides(ctx) {
  const crumbs = [["Cinemap", "/"], ["Guides", null]];
  const contenu = `
${fil(crumbs)}
<p class="eyebrow">Guides</p>
<h1>Les guides des lieux de tournage</h1>
<p class="lede">Des parcours écrits pour visiter les décors de films : ce que l'on voit sur place, comment y aller, et le bon moment pour la photo. Chaque guide s'appuie sur les lieux épinglés par la communauté Cinemap.</p>
<ul class="cards">${GUIDES.map(carteGuide).join("")}</ul>
<p class="muted">Une ville ou un film que tu aimerais voir en guide ? <a href="/#contact">Écris-nous</a>.</p>
`;
  return page({ titre: "Guides des lieux de tournage de films | Cinemap", description: "Parcours et conseils pour visiter les lieux de tournage de films célèbres à Paris, Rome et dans le monde.", chemin: "/guides/", contenu, donneesStructurees: [breadcrumbLd(crumbs)], ads: ctx.ads });
}

function pageAPropos(ctx) {
  const crumbs = [["Cinemap", "/"], ["À propos", null]];
  const nbPhotos = ctx.nbPhotos;
  const contenu = `
${fil(crumbs)}
<article class="apropos">
  <p class="eyebrow">À propos</p>
  <h1>Cinemap, la carte des lieux de tournage</h1>
  <p class="lede">Cinemap rassemble sur une même carte les lieux où les films ont été tournés : le café d'Amélie Poulain, les marches de Rocky, la fontaine de « La Dolce Vita »… Chaque lieu est épinglé par un passionné, avec la scène, l'adresse et des photos pour comparer le film et le lieu aujourd'hui.</p>

  <h2>Pourquoi ce site</h2>
  <p>Tout est parti d'une envie simple : en voyage ou au coin de sa rue, savoir quel film a été tourné ici. Les informations existent, mais elles sont éparpillées entre forums, articles et vidéos. Cinemap les réunit au même endroit, sur une carte que l'on peut consulter avant de partir ou sur place, depuis son téléphone.</p>
  <p>Cinemap est un projet indépendant, lancé en 2026 par Théo Riboulet, passionné de cinéma basé en région parisienne.</p>

  <h2>Comment ça marche</h2>
  <ul class="conseils">
    <li><strong>Une carte ouverte à tous.</strong> N'importe qui peut épingler un lieu de tournage : le film, la scène, l'adresse exacte. Pas besoin de créer un compte, un simple pseudo suffit.</li>
    <li><strong>Le film et aujourd'hui.</strong> Sur chaque lieu, les visiteurs ajoutent une capture du film et leur propre photo du lieu actuel. Un curseur permet de passer de l'un à l'autre, et chaque visiteur peut ajouter sa photo, même s'il y en a déjà.</li>
    <li><strong>Une modération par la communauté.</strong> Une erreur, un doublon, une photo qui n'a rien à faire là ? Tout le monde peut proposer une note. Quand assez de membres la jugent utile, elle s'applique et le contenu est corrigé ou retiré.</li>
    <li><strong>Des pages et des guides.</strong> Chaque lieu, film et ville a sa page, et nos <a href="/guides/">guides</a> proposent des parcours pour visiter les décors.</li>
  </ul>

  <h2>Cinemap en chiffres</h2>
  <p>${ctx.lieux.length} lieux de tournage, ${ctx.nbFilms} films, ${ctx.nbVilles} villes et ${nbPhotos} photos partagées à ce jour. La carte grandit chaque semaine grâce aux contributions.</p>

  <h2>Participer</h2>
  <p>Tu connais un lieu de tournage ? <a href="/">Ouvre la carte</a> et épingle-le. Tu es passé devant un décor déjà présent ? Ajoute ta photo sur sa fiche. Et pour découvrir un nouveau lieu chaque jour, suis Cinemap sur TikTok : <a href="https://www.tiktok.com/@cinemap.work" rel="noopener">@cinemap.work</a>.</p>

  <h2>Nous contacter</h2>
  <p>Une question, une suggestion, un partenariat ? Utilise <a href="/#contact">le formulaire de contact</a> du site. Les informations sur les données personnelles sont détaillées dans la page <a href="/confidentialite.html">Confidentialité et mentions légales</a>.</p>
</article>
`;
  const ld = { "@context": "https://schema.org", "@type": "AboutPage", name: "À propos de Cinemap", url: `${SITE}/a-propos/`, about: { "@type": "WebSite", name: "Cinemap", url: SITE } };
  return page({ titre: "À propos de Cinemap, la carte communautaire des lieux de tournage", description: "Qui est derrière Cinemap, comment fonctionne la carte communautaire des lieux de tournage et comment participer.", chemin: "/a-propos/", contenu, donneesStructurees: [ld, breadcrumbLd(crumbs)], ads: ctx.ads });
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
    guidesDe: id => GUIDES.filter(g => g.etapes.some(e => e.id === id)),
    nbPhotos: (data.photos || []).filter(p => lieux.some(l => l.id === p.lieu_id)).length,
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

  // Page d'accueil : un bloc de texte et de liens lisible sans JavaScript, sous la liste des lieux.
  {
    const p = join(OUT, "index.html");
    const recents = [...lieux].filter(d => lieuIndexable(d, ctx)).sort((a, b) => (b.cree || "").localeCompare(a.cree || "")).slice(0, 6);
    const villes = [...new Set(lieux.map(d => d.ville).filter(Boolean))];
    const bloc = `<section class="accueil" aria-label="Présentation de Cinemap">
        <h2>La carte des lieux de tournage</h2>
        <p>Cinemap réunit sur une carte les lieux où les films ont été tournés, épinglés par des passionnés : la scène, l'adresse et des photos pour comparer le film et le lieu aujourd'hui. ${lieux.length} lieux dans ${villes.length} villes pour l'instant, de Paris à Tokyo.</p>
        <h3>Les guides</h3>
        <ul>${GUIDES.map(g => `<li><a href="/guides/${g.slug}/">${esc(g.titre)}</a></li>`).join("")}</ul>
        <h3>Derniers lieux ajoutés</h3>
        <ul>${recents.map(d => `<li><a href="/lieu/${lieuSlug(d)}/">${esc(d.lieu)}</a> · « ${esc(d.film)} »</li>`).join("")}</ul>
      </section>`;
    const ld = jsonld({ "@context": "https://schema.org", "@graph": [
      { "@type": "WebSite", "@id": `${SITE}/#site`, name: "Cinemap", url: `${SITE}/`, inLanguage: "fr", description: "La carte communautaire des lieux de tournage de films." },
      { "@type": "Organization", "@id": `${SITE}/#org`, name: "Cinemap", url: `${SITE}/`, logo: `${SITE}/og.png`, sameAs: ["https://www.tiktok.com/@cinemap.work"] },
    ] });
    await writeFile(p, (await readFile(p, "utf8")).replace("<!--ACCUEIL-->", bloc).replace("</head>", `${ld}\n</head>`));
  }

  const ecrire = async (chemin, html) => { const dir = join(OUT, chemin); await mkdir(dir, { recursive: true }); await writeFile(join(dir, "index.html"), html); };
  const urls = [{ loc: "/", lastmod: null }, { loc: "/lieux/", lastmod: null }];
  const derniere = l => l.map(x => x.modifie || x.cree).sort().pop();

  const maj = d => d.modifie || d.cree;
  for (const d of lieux) { await ecrire(`lieu/${lieuSlug(d)}`, pageLieu(d, ctx)); if (lieuIndexable(d, ctx)) urls.push({ loc: `/lieu/${lieuSlug(d)}/`, lastmod: maj(d) }); }
  const grouper = (cle, filtre = () => true) => { const m = new Map(); for (const d of lieux.filter(filtre)) { const k = cle(d); if (!m.has(k)) m.set(k, []); m.get(k).push(d); } return m; };
  const parFilm = grouper(filmSlug), parVille = grouper(villeSlug, d => d.ville);
  for (const [s, l] of parFilm) { await ecrire(`film/${s}`, pageFilm(l, ctx)); if (l.length > 1) urls.push({ loc: `/film/${s}/`, lastmod: derniere(l) }); }
  for (const [s, l] of parVille) { await ecrire(`ville/${s}`, pageVille(l, ctx)); if (l.length > 1) urls.push({ loc: `/ville/${s}/`, lastmod: derniere(l) }); }
  await ecrire("lieux", pageIndex(ctx, parFilm, parVille));
  ctx.nbFilms = parFilm.size; ctx.nbVilles = parVille.size;
  await ecrire("a-propos", pageAPropos(ctx)); urls.push({ loc: "/a-propos/", lastmod: null });
  await ecrire("guides", pageGuides(ctx)); urls.push({ loc: "/guides/", lastmod: GUIDES.map(g => g.maj).sort().pop() });
  for (const g of GUIDES) { await ecrire(`guides/${g.slug}`, pageGuide(g, ctx)); urls.push({ loc: `/guides/${g.slug}/`, lastmod: g.maj }); }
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
