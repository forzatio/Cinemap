/* Cinemap — application (Supabase + MapLibre) */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const norm = s => (s || "").toString().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // Même calcul que scripts/build-site.mjs : adresse de la page publique d'un lieu
  const slugify = s => (s || "").toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/&/g, " et ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const lieuSlug = d => `${slugify(`${d.film} ${d.lieu}`).slice(0, 70).replace(/-+$/, "")}-${d.id.slice(0, 4)}`;
  const fmtDate = iso => { try { return new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }); } catch { return iso || ""; } };
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const { supabaseUrl, supabaseKey } = window.CINEMAP_CONFIG;
  const sb = window.supabase.createClient(supabaseUrl, supabaseKey);
  const photoUrl = chemin => `${supabaseUrl}/storage/v1/object/public/photos/${chemin}`;

  /* ---------- État ---------- */
  let session = null, me = null, isAdmin = false;
  let lieux = [], photos = [], notes = [], votes = [], profils = {}, messages = [];
  let selected = null, query = "", picking = false, draft = null;
  let pairFor = null, pairSel = {}, compareX = 50, noteFormFor = null;
  let hiddenL = new Set(), hiddenP = new Set();

  const KIND = { film: "Film", aujourdhui: "Aujourd'hui" };
  const MIN_VOTES = 3, SEUIL = 0.7; // doivent correspondre à private.note_statut
  const MOTIFS = {
    correction:  { label: "Information à corriger ou compléter", retrait: false, cibles: ["lieu"] },
    faux:        { label: "Lieu faux ou inexistant", retrait: true, cibles: ["lieu"] },
    doublon:     { label: "Doublon d'un autre lieu", retrait: true, cibles: ["lieu"] },
    inapproprie: { label: "Contenu inapproprié", retrait: true, cibles: ["lieu", "photo"] },
    droits:      { label: "Photo qui ne respecte pas les droits d'auteur", retrait: true, cibles: ["photo"] },
    mauvaise:    { label: "Photo qui ne montre pas ce lieu", retrait: true, cibles: ["photo"] },
  };
  const ST_LABEL = { en_attente: "En attente d'avis", validee: "Validée", rejetee: "Rejetée", annulee: "Annulée par un administrateur" };
  const SUJETS = ["Question", "Suggestion d'amélioration", "Signaler un bug", "Partenariat ou presse", "Autre"];

  const pseudo = id => (id && profils[id]) || (id ? "un membre" : "l'équipe Cinemap");
  const visible = () => lieux.filter(d => !hiddenL.has(d.id));
  const photosOf = id => photos.filter(p => p.lieu_id === id && !hiddenP.has(p.id)).sort((a, b) => (b.cree || "").localeCompare(a.cree || ""));
  const myVote = noteId => { const v = votes.find(v => v.note_id === noteId && v.user_id === me); return v ? v.valeur : 0; };

  function setStatus(t) { $("status").textContent = t || ""; }
  function show(view) { for (const v of ["vList", "vDetail", "vForm", "vMod", "vContact", "vAuth"]) $(v).classList.toggle("on", v === view); }
  const isOn = v => $(v).classList.contains("on");

  /* ---------- Revenus : publicité et liens affiliés ---------- */
  const PUB = (window.CINEMAP_CONFIG.publicite || {});
  const AFF = (window.CINEMAP_CONFIG.affiliation || {});
  const pubActive = !!(PUB.adsenseClient && /^ca-pub-\d+$/.test(PUB.adsenseClient));
  if (pubActive && !document.querySelector('script[src*="adsbygoogle.js"]')) {
    // Le message de consentement (RGPD) est affiché par la plateforme certifiée de Google, configurée dans AdSense.
    const sc = document.createElement("script");
    sc.async = true; sc.crossOrigin = "anonymous";
    sc.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(PUB.adsenseClient);
    document.head.append(sc);
  }
  function blocPub(nom) {
    const slot = PUB.blocs && PUB.blocs[nom];
    if (!pubActive || !slot) return null;
    const box = el("aside", "ad"); box.setAttribute("aria-label", "Publicité");
    box.append(el("span", "ad-label", "Publicité"));
    const ins = el("ins", "adsbygoogle");
    ins.style.display = "block";
    ins.dataset.adClient = PUB.adsenseClient; ins.dataset.adSlot = slot;
    ins.dataset.adFormat = "auto"; ins.dataset.fullWidthResponsive = "true";
    box.append(ins);
    setTimeout(() => { try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch {} }, 0);
    return box;
  }
  // Un seul bloc par fiche, réutilisé quand la fiche se redessine (évite de recharger l'annonce)
  let pubFiche = { id: null, node: null };
  function pubPourFiche(id) {
    if (pubFiche.id !== id) pubFiche = { id, node: blocPub("fiche") };
    return pubFiche.node;
  }
  function liensAffilies(d) {
    const out = [];
    if (AFF.getyourguide && d.ville) {
      const a = el("a", null, `Visites et activités à ${d.ville} ↗`);
      a.href = `https://www.getyourguide.fr/s/?q=${encodeURIComponent(d.ville)}&partner_id=${encodeURIComponent(AFF.getyourguide)}`;
      out.push(a);
    }
    if (AFF.amazon) {
      const a = el("a", null, `Voir « ${d.film} » ↗`);
      a.href = `https://www.amazon.fr/s?k=${encodeURIComponent(d.film + (d.annee ? " " + d.annee : ""))}&tag=${encodeURIComponent(AFF.amazon)}`;
      out.push(a);
    }
    for (const a of out) { a.target = "_blank"; a.rel = "sponsored noopener"; }
    if (!out.length) return null;
    const box = el("div", "affil");
    const links = el("div", "links"); links.append(...out);
    box.append(links, el("p", "small", "Liens affiliés : Cinemap peut toucher une commission sur tes achats, sans surcoût pour toi."));
    return box;
  }
  { const p = blocPub("liste"); if (p) $("adListe").append(p); }

  /* ---------- Carte ---------- */
  // Fond de carte : OpenFreeMap (tuiles vectorielles OpenStreetMap, gratuites, sans clé ni limite, usage commercial autorisé)
  const map = new maplibregl.Map({
    container: "map",
    style: "https://tiles.openfreemap.org/styles/dark",
    center: [10, 35], zoom: 1.6, maxZoom: 19, attributionControl: { compact: true },
  });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
  let draftMarker = null, mapReady = false;

  map.on("load", () => {
    map.addSource("lieux", { type: "geojson", data: geojson(), cluster: true, clusterRadius: 38, clusterMaxZoom: 13 });
    map.addLayer({ id: "clusters", type: "circle", source: "lieux", filter: ["has", "point_count"],
      paint: { "circle-color": "#e9b949", "circle-opacity": .9, "circle-stroke-color": "#121016", "circle-stroke-width": 2,
        "circle-radius": ["step", ["get", "point_count"], 12, 5, 16, 20, 22] } });
    map.addLayer({ id: "cluster-count", type: "symbol", source: "lieux", filter: ["has", "point_count"],
      layout: { "text-field": ["get", "point_count_abbreviated"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-allow-overlap": true },
      paint: { "text-color": "#1a1408" } });
    map.addLayer({ id: "pins", type: "circle", source: "lieux", filter: ["!", ["has", "point_count"]],
      paint: { "circle-color": "#e0473c", "circle-radius": 7,
        "circle-stroke-color": "#121016", "circle-stroke-width": 2 } });
    map.addLayer({ id: "pin-on", type: "circle", source: "lieux", filter: ["==", ["get", "id"], ""],
      paint: { "circle-color": "#e9b949", "circle-radius": 10, "circle-stroke-color": "#121016", "circle-stroke-width": 2 } });
    mapReady = true;
    refreshMap();

    map.on("click", "clusters", async e => {
      if (picking) return;
      const f = e.features[0];
      try {
        const z = await map.getSource("lieux").getClusterExpansionZoom(f.properties.cluster_id);
        map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.5, duration: reduceMotion ? 0 : 500 });
      } catch {}
    });
    map.on("click", "pins", e => { if (!picking) openDetail(e.features[0].properties.id, true); });
    for (const layer of ["pins", "clusters"]) {
      map.on("mouseenter", layer, () => { if (!picking) map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", layer, () => { map.getCanvas().style.cursor = ""; popup.remove(); });
    }
    map.on("mousemove", "pins", e => {
      const p = e.features[0].properties;
      const box = el("div");
      box.append(el("b", null, p.film + (p.annee ? ` (${p.annee})` : "")), el("span", null, p.sous));
      popup.setLngLat(e.features[0].geometry.coordinates).setDOMContent(box).addTo(map);
    });
    map.on("click", e => {
      if (!picking) return;
      setDraft(e.lngLat.lat, e.lngLat.lng, true);
    });
  });

  function geojson() {
    const ids = new Set(filtered().map(d => d.id));
    return { type: "FeatureCollection", features: visible().filter(d => ids.has(d.id)).map(d => ({
      type: "Feature", geometry: { type: "Point", coordinates: [d.lng, d.lat] },
      properties: { id: d.id, film: d.film, annee: d.annee || "", sous: [d.lieu, d.ville].filter(Boolean).join(" · ") },
    })) };
  }
  function refreshMap() {
    if (!mapReady) return;
    map.getSource("lieux").setData(geojson());
    map.setFilter("pin-on", ["==", ["get", "id"], selected || ""]);
  }
  function flyTo(d) { map.flyTo({ center: [d.lng, d.lat], zoom: Math.max(map.getZoom(), 15.5), duration: reduceMotion ? 0 : 1600, essential: true }); }

  function setDraft(lat, lng, fromMap) {
    draft = [lng, lat];
    if (fromMap) $("fCoords").value = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
    if (!draftMarker) draftMarker = new maplibregl.Marker({ element: el("div", "draft-pin") });
    draftMarker.setLngLat(draft).addTo(map);
  }
  function clearDraft() { draft = null; if (draftMarker) draftMarker.remove(); }
  function setPicking(on) { picking = on; $("mapwrap").classList.toggle("picking-on", on); }

  /* ---------- Données ---------- */
  function recomputeModeration() {
    hiddenL = new Set(); hiddenP = new Set();
    for (const n of notes) {
      if (!MOTIFS[n.motif] || !MOTIFS[n.motif].retrait || n.statut !== "validee") continue;
      if (n.cible === "photo" && n.photo_id) hiddenP.add(n.photo_id);
      else if (n.cible === "lieu") hiddenL.add(n.lieu_id);
    }
  }

  async function loadAll() {
    const [l, p, n, v, pr] = await Promise.all([
      sb.from("lieux").select("*"),
      sb.from("photos").select("*"),
      sb.from("notes_v").select("*"),
      sb.from("note_votes").select("note_id,user_id,valeur"),
      sb.from("profiles").select("id,pseudo"),
    ]);
    if (l.error) throw l.error;
    lieux = l.data || []; photos = p.data || []; notes = n.data || []; votes = v.data || [];
    profils = Object.fromEntries((pr.data || []).map(x => [x.id, x.pseudo]));
    if (me) {
      const m = await sb.from("messages").select("*").order("cree", { ascending: false });
      messages = m.data || [];
    } else messages = [];
    recomputeModeration();
  }

  async function reload() {
    try { await loadAll(); setStatus(lieux.length ? "" : "Aucun lieu pour l'instant. Épingle le premier !"); }
    catch { setStatus("Impossible de charger les lieux. Vérifie ta connexion puis recharge la page."); }
    render();
  }

  function render() {
    if (selected && !lieux.some(d => d.id === selected && (isAdmin || !hiddenL.has(d.id)))) {
      setStatus("Ce lieu n'est plus disponible : il a été supprimé ou retiré par la communauté.");
      selected = null; if (isOn("vDetail")) show("vList");
    }
    if (isOn("vDetail") && selected) openDetail(selected, false);
    else if (isOn("vMod")) renderMod();
    else if (isOn("vContact")) renderContact();
    else if (isOn("vAuth")) renderAuth();
    else renderList();
    refreshMap(); updateBadges(); renderHeader();
  }

  /* ---------- Identité : participation sans compte ---------- */
  // Au premier geste (épingler, photo, note), le visiteur choisit un pseudo et reçoit une identité anonyme
  // liée à son navigateur (Supabase « anonymous sign-in »). Les comptes e-mail restent possibles (administrateurs).
  const TURNSTILE = window.CINEMAP_CONFIG.turnstileSiteKey || null;
  const isAnon = () => !!(session && session.user && session.user.is_anonymous);
  const ageHeures = () => session ? (Date.now() - new Date(session.user.created_at).getTime()) / 36e5 : 0;
  let pendingAction = null;

  function renderHeader() {
    const chip = $("userChip");
    chip.hidden = !me;
    chip.textContent = me ? (profils[me] || "Mon pseudo") + (isAdmin ? " · admin" : "") : "";
    chip.title = me ? "Changer de pseudo" : "";
    $("authBtn").textContent = me && !isAnon() ? "Se déconnecter" : "Connexion";
    $("authBtn").title = me && !isAnon() ? "" : "Connexion avec un compte e-mail (administrateurs)";
  }

  async function applySession(s) {
    session = s; me = s ? s.user.id : null; isAdmin = false;
    if (me) {
      const a = await sb.from("admins").select("user_id").eq("user_id", me).maybeSingle();
      isAdmin = !!(a.data);
    }
    await reload();
    if (me && pendingAction) { const fn = pendingAction; pendingAction = null; fn(); }
  }

  // Exécute l'action tout de suite si le visiteur a déjà une identité, sinon lui fait choisir un pseudo d'abord
  function needIdentity(intro, then) {
    if (me) { if (then) then(); return; }
    pendingAction = then || null;
    authTab = "identite"; selected = null; setPicking(false); clearDraft();
    show("vAuth"); renderAuth(intro); refreshMap();
  }

  let turnstileScript = null;
  function loadTurnstile() {
    if (!turnstileScript) turnstileScript = new Promise((ok, ko) => {
      const sc = document.createElement("script");
      sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      sc.async = true; sc.onload = ok; sc.onerror = ko;
      document.head.append(sc);
    });
    return turnstileScript;
  }

  let authTab = "identite";
  function renderAuth(intro) {
    const box = $("auth");
    const back = el("button", "back", "← Tous les lieux"); back.type = "button";
    back.onclick = () => { pendingAction = null; show("vList"); render(); };
    const titres = { identite: "Participer à Cinemap", pseudo: "Changer de pseudo", login: "Connexion", reset: "Mot de passe oublié", newpass: "Nouveau mot de passe" };
    box.replaceChildren(back, el("h2", null, titres[authTab]));
    if (intro) box.append(el("p", "small", intro));

    const f = el("form", "auth"); f.noValidate = true;
    const field = (id, label, type, ac) => { const l = el("label", null, label); l.htmlFor = id; const i = el("input"); i.id = id; i.type = type; if (ac) i.autocomplete = ac; f.append(l, i); return i; };
    const err = el("p", "err"); err.setAttribute("role", "alert");
    const ok = el("p", "ok");
    let pse, email, pw, captchaToken = null, captchaBox = null;

    if (authTab === "identite") {
      f.append(el("p", "small", "Pas besoin de compte ni d'e-mail : choisis simplement un pseudo. Il signera tes lieux, photos et notes."));
      pse = field("aPseudo", "Ton pseudo", "text", "nickname"); pse.maxLength = 40;
      f.append(el("p", "small", "Ton identité est gardée dans ce navigateur. Si tu vides ses données ou changes d'appareil, tu ne pourras plus modifier tes contributions (elles restent en ligne)."));
      if (TURNSTILE) {
        captchaBox = el("div", "captcha"); f.append(captchaBox);
        loadTurnstile().then(() => {
          window.turnstile.render(captchaBox, { sitekey: TURNSTILE, language: "fr", callback: t => { captchaToken = t; }, "expired-callback": () => { captchaToken = null; } });
        }).catch(() => { err.textContent = "La vérification anti-robot ne s'est pas chargée. Recharge la page."; });
      }
      const legal = el("p", "small");
      const a = el("a", null, "politique de confidentialité"); a.href = "confidentialite.html"; a.target = "_blank";
      legal.append(document.createTextNode("En participant, tu acceptes la "), a, document.createTextNode("."));
      f.append(legal);
    } else if (authTab === "pseudo") {
      pse = field("aPseudo", "Nouveau pseudo", "text", "nickname"); pse.maxLength = 40; pse.value = profils[me] || "";
    } else {
      if (authTab !== "newpass") email = field("aEmail", "E-mail", "email", "email");
      if (authTab !== "reset") pw = field("aPass", authTab === "login" ? "Mot de passe" : "Nouveau mot de passe (8 caractères minimum)", "password", authTab === "login" ? "current-password" : "new-password");
    }
    const labels = { identite: "Continuer", pseudo: "Enregistrer", login: "Se connecter", reset: "Recevoir un lien", newpass: "Enregistrer" };
    const submit = el("button", "btn primary", labels[authTab]); submit.type = "submit"; submit.style.justifySelf = "start";
    f.append(err, ok, submit);
    if (authTab === "identite") {
      const lg = el("button", "signin-cta", "J'ai un compte e-mail"); lg.type = "button";
      lg.onclick = () => { authTab = "login"; renderAuth(); }; f.append(lg);
    } else if (authTab === "login") {
      const forgot = el("button", "signin-cta", "Mot de passe oublié ?"); forgot.type = "button";
      forgot.onclick = () => { authTab = "reset"; renderAuth(); }; f.append(forgot);
    }

    f.onsubmit = async e => {
      e.preventDefault(); err.textContent = ""; ok.textContent = "";
      const redirect = location.origin + location.pathname;
      submit.disabled = true;
      try {
        if (authTab === "identite" || authTab === "pseudo") {
          const p = pse.value.trim();
          if (p.length < 2 || p.length > 40) throw { message: "Choisis un pseudo de 2 à 40 caractères." };
          if (authTab === "pseudo") {
            const { error } = await sb.from("profiles").update({ pseudo: p }).eq("id", me);
            if (error) throw error;
            profils[me] = p; show("vList"); render();
          } else {
            if (TURNSTILE && !captchaToken) throw { message: "Valide d'abord la vérification anti-robot." };
            const opts = { data: { pseudo: p } };
            if (captchaToken) opts.captchaToken = captchaToken;
            const { error } = await sb.auth.signInAnonymously({ options: opts });
            if (error) { if (captchaBox && window.turnstile) window.turnstile.reset(captchaBox); captchaToken = null; throw error; }
            show("vList"); // la suite (pendingAction) se déclenche quand la session est appliquée
          }
        } else if (authTab === "login") {
          const { error } = await sb.auth.signInWithPassword({ email: email.value.trim(), password: pw.value });
          if (error) throw error;
          show("vList");
        } else if (authTab === "reset") {
          const { error } = await sb.auth.resetPasswordForEmail(email.value.trim(), { redirectTo: redirect });
          if (error) throw error;
          ok.textContent = "Si un compte existe pour cette adresse, tu vas recevoir un lien pour choisir un nouveau mot de passe.";
        } else {
          if (pw.value.length < 8) throw { message: "Le mot de passe doit faire au moins 8 caractères." };
          const { error } = await sb.auth.updateUser({ password: pw.value });
          if (error) throw error;
          authTab = "identite"; show("vList"); setStatus("Mot de passe modifié.");
        }
      } catch (ex) { err.textContent = authMessage(ex); }
      submit.disabled = false;
    };
    box.append(f);
  }
  function authMessage(ex) {
    const m = (ex && ex.message) || "";
    if (/invalid login/i.test(m)) return "E-mail ou mot de passe incorrect.";
    if (/not confirmed/i.test(m)) return "Confirme d'abord ton adresse avec le lien reçu par e-mail.";
    if (/anonymous sign-ins are disabled/i.test(m)) return "La participation sans compte n'est pas encore activée sur le serveur. Réessaie plus tard.";
    if (/captcha/i.test(m)) return "La vérification anti-robot a échoué. Réessaie.";
    if (/rate limit/i.test(m)) return "Trop de tentatives : réessaie dans quelques minutes.";
    if (/valid email|invalid format/i.test(m)) return "Cette adresse e-mail ne semble pas valide.";
    if (/pseudo_check|check constraint/i.test(m)) return "Choisis un pseudo de 2 à 40 caractères.";
    return m || "Une erreur est survenue. Réessaie.";
  }

  $("authBtn").onclick = async () => {
    if (me && !isAnon()) { await sb.auth.signOut(); show("vList"); return; }
    authTab = "login"; pendingAction = null; selected = null; setPicking(false); clearDraft(); show("vAuth");
    renderAuth(isAnon() ? "Attention : te connecter avec un compte e-mail remplace ton identité actuelle dans ce navigateur." : null); refreshMap();
  };
  $("userChip").onclick = () => { if (!me) return; authTab = "pseudo"; selected = null; setPicking(false); clearDraft(); show("vAuth"); renderAuth(); refreshMap(); };

  /* ---------- Liste ---------- */
  function filtered() {
    const q = norm(query).trim();
    const out = q ? visible().filter(d => norm([d.film, d.realisateur, d.lieu, d.ville, d.pays, d.annee].join(" ")).includes(q)) : visible();
    return out.sort((a, b) => (a.film || "").localeCompare(b.film || "", "fr") || (a.lieu || "").localeCompare(b.lieu || "", "fr"));
  }

  function renderList() {
    const items = filtered();
    const films = new Set(items.map(d => norm(d.film))).size;
    $("count").textContent = `${items.length} lieu${items.length > 1 ? "x" : ""} · ${films} film${films > 1 ? "s" : ""}`;
    $("clearQ").hidden = !query;
    const ol = $("list");
    ol.replaceChildren(...items.map(d => {
      const li = el("li"), b = el("button");
      b.type = "button";
      const txt = el("span");
      txt.append(el("span", "film", d.film), el("span", "place", [d.lieu, d.ville, d.pays].filter(Boolean).join(" · ")));
      b.append(el("span", "year", d.annee || "—"), txt);
      const ps = photosOf(d.id);
      const th = ps.find(p => p.type === "film") || ps[0];
      if (th) {
        const im = el("img", "lthumb"); im.src = photoUrl(th.chemin); im.alt = ""; im.loading = "lazy";
        im.onerror = () => im.remove();
        b.classList.add("has-thumb"); b.append(im);
      }
      b.onclick = () => openDetail(d.id, true);
      li.append(b); return li;
    }));
    if (lieux.length && !items.length) ol.append(el("li", "status", "Aucun lieu ne correspond à cette recherche."));
    refreshMap();
  }
  $("q").addEventListener("input", e => { query = e.target.value; renderList(); });
  $("clearQ").onclick = () => { query = ""; $("q").value = ""; renderList(); };

  /* ---------- Fiche ---------- */
  function openDetail(id, fly) {
    const d = lieux.find(x => x.id === id); if (!d) return;
    selected = id; show("vDetail"); refreshMap();
    if (location.hash !== "#lieu-" + id) history.replaceState(null, "", "#lieu-" + id);
    if (fly) flyTo(d);
    const box = $("detail");
    const back = el("button", "back", "← Tous les lieux"); back.type = "button";
    back.onclick = closeDetail;

    const h2 = el("h2"); const fb = el("button", null, d.film); fb.type = "button";
    fb.title = "Voir tous les lieux de ce film";
    fb.onclick = () => { query = d.film; $("q").value = d.film; closeDetail(); };
    h2.append(fb);

    const slate = el("div", "slate"); slate.append(el("div", "bar"));
    const dl = el("dl");
    const rows = [["Année", d.annee], ["Réal.", d.realisateur], ["Lieu", d.lieu], ["Ville", [d.ville, d.pays].filter(Boolean).join(", ")], ["GPS", `${(+d.lat).toFixed(4)}, ${(+d.lng).toFixed(4)}`]];
    for (const [k, v] of rows) if (v) dl.append(el("dt", null, k), el("dd", null, v));
    slate.append(dl);

    const links = el("div", "links");
    const osm = el("a", null, "Ouvrir dans OpenStreetMap ↗");
    osm.href = `https://www.openstreetmap.org/?mlat=${d.lat}&mlon=${d.lng}#map=18/${d.lat}/${d.lng}`; osm.target = "_blank"; osm.rel = "noopener";
    const gm = el("a", null, "Street View ↗");
    gm.href = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${d.lat},${d.lng}`; gm.target = "_blank"; gm.rel = "noopener";
    const pg = el("a", null, "Page du lieu ↗");
    pg.href = `/lieu/${lieuSlug(d)}/`; pg.target = "_blank"; pg.rel = "noopener";
    pg.title = "Page à partager, avec la scène, les photos et l'itinéraire";
    links.prepend(pg);
    links.append(osm, gm);

    box.replaceChildren(back, h2, slate);
    if (hiddenL.has(d.id)) box.append(el("p", "err", "Ce lieu a été retiré par la communauté : seuls les administrateurs le voient."));
    if (d.scene) box.append(el("p", "scene", d.scene));
    if (d.recit) { const r = el("div", "recit"); for (const para of d.recit.split(/\n{2,}|\n/).filter(Boolean)) r.append(el("p", null, para)); box.append(r); }
    if (d.acces) { const a = el("p", "acces"); a.append(el("strong", null, "En pratique"), document.createTextNode(d.acces)); box.append(a); }
    box.append(buildPhotos(d));
    const pf = pubPourFiche(d.id); if (pf) box.append(pf);
    box.append(buildNotes(d), links);
    const aff = liensAffilies(d); if (aff) box.append(aff);
    box.append(el("p", "by", d.auteur ? "Épinglé par " + pseudo(d.auteur) : "Lieu de départ de la carte"));

    if (me && (d.auteur === me || isAdmin)) {
      const ed = el("button", "btn", d.recit ? "Modifier la fiche" : "Compléter la fiche : raconte ce lieu"); ed.type = "button"; ed.style.justifySelf = "start";
      ed.onclick = () => editLieu(d);
      box.append(ed);
      const del = el("button", "btn danger", "Retirer ce lieu"); del.type = "button"; del.style.justifySelf = "start";
      del.onclick = async () => {
        if (del.dataset.confirm !== "1") { del.dataset.confirm = "1"; del.textContent = "Confirmer la suppression"; return; }
        del.disabled = true;
        if (await purgeLieu(d.id)) closeDetail(); else { del.disabled = false; del.textContent = "Échec, réessayer"; }
      };
      box.append(del);
    }
  }
  function closeDetail() { selected = null; history.replaceState(null, "", location.pathname + location.search); show("vList"); renderList(); }

  // Les fichiers sont supprimés avant les lignes : la règle de stockage vérifie le lien photo → lieu.
  async function purgeLieu(id) {
    const files = photos.filter(p => p.lieu_id === id).map(p => p.chemin);
    if (files.length) { const r = await sb.storage.from("photos").remove(files); if (r.error) return false; }
    const { error } = await sb.from("lieux").delete().eq("id", id);
    if (error) return false;
    await reload(); return true;
  }
  async function purgePhoto(p) {
    const r = await sb.storage.from("photos").remove([p.chemin]);
    if (r.error) return false;
    const { error } = await sb.from("photos").delete().eq("id", p.id);
    return !error;
  }
  async function nettoyerStockage(btn, out) {
    btn.disabled = true; out.textContent = "Recherche des fichiers orphelins…";
    const { data, error } = await sb.rpc("fichiers_orphelins");
    if (error) { out.textContent = "Le nettoyage a échoué."; btn.disabled = false; return; }
    const noms = (data || []).map(x => typeof x === "string" ? x : Object.values(x)[0]);
    if (!noms.length) { out.textContent = "Aucun fichier orphelin : le stockage est propre."; btn.disabled = false; return; }
    for (let i = 0; i < noms.length; i += 100) await sb.storage.from("photos").remove(noms.slice(i, i + 100));
    out.textContent = `${noms.length} fichier${noms.length > 1 ? "s" : ""} orphelin${noms.length > 1 ? "s" : ""} supprimé${noms.length > 1 ? "s" : ""}.`;
    btn.disabled = false;
  }

  /* ---------- Photos ---------- */
  // Plusieurs photos par lieu : chaque visiteur peut ajouter ses captures du film et ses photos d'aujourd'hui.
  // Le comparateur montre une paire ; la galerie liste toutes les photos avec leur auteur.
  const MAX_ENVOI = 5;
  function buildPhotos(d) {
    if (pairFor !== d.id) { pairFor = d.id; pairSel = {}; compareX = 50; }
    const sec = el("section", "photos");
    sec.append(el("h3", null, "Le film / aujourd'hui"));
    const all = photosOf(d.id);
    const pick = kind => all.find(p => p.id === pairSel[kind] && p.type === kind) || all.find(p => p.type === kind);
    const pf = pick("film"), pn = pick("aujourdhui");
    const credit = p => `${KIND[p.type]} · ${pseudo(p.auteur)}`;

    if (pf && pn) {
      const c = el("div", "compare"); c.style.setProperty("--x", compareX + "%");
      const bottom = el("img"); bottom.src = photoUrl(pn.chemin); bottom.alt = `${d.lieu} aujourd'hui`;
      const top = el("img", "top"); top.src = photoUrl(pf.chemin); top.alt = `${d.lieu} dans ${d.film}`;
      const range = el("input"); range.type = "range"; range.min = 0; range.max = 100; range.value = compareX; range.id = "cmpRange";
      range.setAttribute("aria-label", "Comparer la scène du film et le lieu aujourd'hui");
      range.oninput = () => { compareX = +range.value; c.style.setProperty("--x", compareX + "%"); };
      c.append(bottom, top, el("div", "handle"), el("span", "tag l", "Film"), el("span", "tag r", "Aujourd'hui"), range);
      sec.append(c, el("p", "small", `Glisse le curseur pour passer du film au lieu actuel. Photo d'aujourd'hui : ${pseudo(pn.auteur)}.`));
    } else if (pf || pn) {
      const p = pf || pn, c = el("div", "compare");
      const im = el("img"); im.src = photoUrl(p.chemin); im.alt = `${d.lieu} (${KIND[p.type]})`;
      c.append(im, el("span", "tag l", KIND[p.type]));
      sec.append(c, el("p", "small", pf ? "Ajoute une photo du lieu aujourd'hui pour comparer avec le film." : "Ajoute une capture du film pour comparer avec le lieu actuel."));
    } else {
      sec.append(el("div", "empty-photo", "Pas encore de photo. Ajoute une capture du film et ta photo du lieu aujourd'hui pour les comparer."));
    }

    const msg = el("p", "err"); msg.setAttribute("role", "alert");

    if (all.length) {
      const nbVisiteurs = new Set(all.filter(p => p.type === "aujourdhui").map(p => p.auteur)).size;
      sec.append(el("h3", null, `Photos de la communauté (${all.length})`));
      if (nbVisiteurs > 1) sec.append(el("p", "small", `${nbVisiteurs} visiteurs ont photographié ce lieu. Touche une photo pour l'afficher dans le comparateur.`));
      const g = el("div", "gallery");
      for (const p of all) {
        const fig = el("figure"); if (p === pf || p === pn) fig.className = "on";
        const b = el("button"); b.type = "button";
        b.setAttribute("aria-label", `Afficher dans le comparateur : ${credit(p)}`);
        const im = el("img"); im.src = photoUrl(p.chemin); im.alt = ""; im.loading = "lazy";
        b.append(im, el("span", "k", KIND[p.type]));
        b.onclick = () => { pairSel[p.type] = p.id; openDetail(d.id, false); };
        const cap = el("figcaption"); cap.append(el("span", null, `${pseudo(p.auteur)} · ${(p.cree || "").slice(0, 10).split("-").reverse().join("/")}`));
        if (me && (p.auteur === me || isAdmin)) {
          const rm = el("button", "linkbtn", "Supprimer"); rm.type = "button";
          rm.setAttribute("aria-label", `Supprimer cette photo (${credit(p)})`);
          rm.onclick = async () => {
            if (rm.dataset.confirm !== "1") { rm.dataset.confirm = "1"; rm.textContent = "Confirmer ?"; return; }
            rm.disabled = true;
            if (await purgePhoto(p)) { if (pairSel[p.type] === p.id) delete pairSel[p.type]; await reload(); }
            else { rm.disabled = false; rm.textContent = "Échec, réessayer"; }
          };
          cap.append(rm);
        }
        fig.append(b, cap); g.append(fig);
      }
      sec.append(g);
    }

    const tools = el("div", "photo-tools");
    if (me) {
      const up = el("div", "uploads");
      for (const kind of ["aujourdhui", "film"]) {
        const text = kind === "film" ? "+ Capture du film" : "+ Ma photo d'aujourd'hui";
        const lab = el("label", "btn" + (kind === "aujourdhui" ? " primary" : ""), text);
        const inp = el("input"); inp.type = "file"; inp.multiple = true; inp.accept = "image/jpeg,image/png,image/webp"; inp.id = "up-" + kind;
        inp.onchange = async () => {
          const fs = [...(inp.files || [])]; if (!fs.length) return;
          msg.textContent = "";
          if (fs.length > MAX_ENVOI) msg.textContent = `${MAX_ENVOI} photos maximum par envoi : seules les ${MAX_ENVOI} premières sont envoyées.`;
          let derniere = null, echec = "";
          const lot = fs.slice(0, MAX_ENVOI);
          for (let i = 0; i < lot.length; i++) {
            lab.firstChild.textContent = lot.length > 1 ? `Envoi ${i + 1}/${lot.length}…` : "Envoi…";
            try { derniere = await uploadPhoto(d.id, kind, lot[i]); }
            catch (e) { echec = e.message || "L'envoi a échoué."; if (/Limite/.test(echec)) break; }
          }
          if (derniere) { pairSel[kind] = derniere; await reload(); }
          if (echec) { const m = document.querySelector("#detail .photos .err") || msg; m.textContent = echec; }
          lab.firstChild.textContent = text;
        };
        lab.append(inp); up.append(lab);
      }
      tools.append(up);
    } else {
      const cta = el("button", "btn", "+ Ajouter mes photos"); cta.type = "button";
      cta.onclick = () => needIdentity("Choisis un pseudo pour ajouter tes photos.", () => openDetail(d.id, false)); tools.append(cta);
    }
    sec.append(tools, msg);
    sec.append(el("p", "small", me
      ? `Tu es passé par là ? Ajoute ta propre photo, même s'il y en a déjà : jusqu'à ${MAX_ENVOI} à la fois. Partage uniquement des images que tu as le droit de diffuser ; elles sont réduites à 1600 px avant l'envoi.`
      : "Tu es passé par là ? Ajoute ta propre photo du lieu, même s'il y en a déjà."));
    return sec;
  }

  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Format non pris en charge : utilise un JPEG, PNG ou WebP.");
    try {
      const bmp = await createImageBitmap(file);
      const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const cv = document.createElement("canvas");
      cv.width = Math.round(bmp.width * s); cv.height = Math.round(bmp.height * s);
      cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
      const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", .85));
      if (blob && blob.size < file.size) return blob;
    } catch {}
    if (file.size > 5 * 1024 * 1024) throw new Error("Image trop lourde (5 Mo maximum).");
    return file;
  }

  async function uploadPhoto(lieuId, kind, file) {
    if (!me) throw new Error("Choisis d'abord un pseudo pour envoyer des photos.");
    const blob = await shrink(file);
    const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
    const chemin = `${me}/${crypto.randomUUID()}.${ext}`;
    const up = await sb.storage.from("photos").upload(chemin, blob, { contentType: blob.type || "image/jpeg", upsert: false });
    if (up.error) throw new Error("L'envoi de la photo a échoué.");
    const { data, error } = await sb.from("photos").insert({ lieu_id: lieuId, type: kind, chemin, auteur: me }).select().single();
    if (error) { await sb.storage.from("photos").remove([chemin]); throw new Error(/Limite atteinte/.test(error.message || "") ? error.message : "La photo n'a pas pu être enregistrée."); }
    return data.id;
  }

  /* ---------- Ajout d'un lieu ---------- */
  const form = $("form");
  function parseCoords(s) {
    const m = (s || "").match(/(-?\d+(?:[.,]\d+)?)\s*[,; ]\s*(-?\d+(?:[.,]\d+)?)/);
    if (!m) return null;
    const lat = parseFloat(m[1].replace(",", ".")), lng = parseFloat(m[2].replace(",", "."));
    if (!(lat >= -85 && lat <= 85 && lng >= -180 && lng <= 180)) return null;
    return [lat, lng];
  }
  $("fCoords").addEventListener("input", e => { const c = parseCoords(e.target.value); if (c) setDraft(c[0], c[1], false); });

  // Le formulaire sert à épingler un nouveau lieu ou à compléter un lieu existant (auteur ou admin).
  let editId = null;
  function modeForm(edition) {
    $("fTitle").textContent = edition ? "Compléter ce lieu" : "Nouveau lieu";
    $("fSave").textContent = edition ? "Enregistrer" : "Épingler";
    $("fFiles").hidden = !!edition;
  }
  $("addBtn").onclick = () => {
    if (!me) { needIdentity("Choisis un pseudo pour épingler ton premier lieu.", () => $("addBtn").click()); return; }
    editId = null; modeForm(false);
    selected = null; form.reset(); $("fErr").textContent = ""; $("fGeoRes").replaceChildren(); clearDraft();
    show("vForm"); setPicking(true); refreshMap(); $("fGeo").focus();
  };
  function editLieu(d) {
    editId = d.id; modeForm(true);
    form.reset(); $("fErr").textContent = ""; $("fGeoRes").replaceChildren();
    const set = (id, v) => { $(id).value = v == null ? "" : v; };
    set("fFilm", d.film); set("fAnnee", d.annee); set("fReal", d.realisateur); set("fLieu", d.lieu);
    set("fVille", d.ville); set("fPays", d.pays); set("fScene", d.scene); set("fRecit", d.recit); set("fAcces", d.acces);
    set("fCoords", `${d.lat}, ${d.lng}`); setDraft(+d.lat, +d.lng, false);
    show("vForm"); setPicking(true); refreshMap(); $("fRecit").focus();
  }
  $("fCancel").onclick = () => {
    setPicking(false); clearDraft();
    if (editId) { const id = editId; editId = null; modeForm(false); openDetail(id, false); } else { show("vList"); renderList(); }
  };

  // Recherche d'adresse : Nominatim (OpenStreetMap), une requête par clic
  async function geocode() {
    const q = $("fGeo").value.trim(), out = $("fGeoRes");
    if (q.length < 3) return;
    out.replaceChildren(el("li", "small", "Recherche…"));
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&accept-language=fr&q=${encodeURIComponent(q)}`);
      const res = await r.json();
      if (!res.length) { out.replaceChildren(el("li", "small", "Aucun résultat. Essaie une autre formulation ou clique sur la carte.")); return; }
      out.replaceChildren(...res.map(x => {
        const li = el("li"), b = el("button", null, x.display_name); b.type = "button";
        b.onclick = () => {
          const lat = +x.lat, lng = +x.lon, a = x.address || {};
          setDraft(lat, lng, true);
          if (!$("fVille").value) $("fVille").value = a.city || a.town || a.village || a.municipality || "";
          if (!$("fPays").value) $("fPays").value = a.country || "";
          if (!$("fLieu").value && x.name) $("fLieu").value = x.name;
          map.flyTo({ center: [lng, lat], zoom: 17, duration: reduceMotion ? 0 : 1200 });
          out.replaceChildren();
        };
        li.append(b); return li;
      }));
    } catch { out.replaceChildren(el("li", "small", "La recherche d'adresse ne répond pas. Clique sur la carte pour placer le pin.")); }
  }
  $("fGeoBtn").onclick = geocode;
  $("fGeo").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); geocode(); } });

  form.addEventListener("submit", async e => {
    e.preventDefault();
    const v = id => $(id).value.trim();
    const c = parseCoords(v("fCoords")), err = $("fErr");
    if (!v("fFilm") || !v("fLieu")) { err.textContent = "Indique au moins le film et le lieu."; return; }
    if (!c) { err.textContent = "Place le pin : cherche l'adresse, clique sur la carte ou colle « latitude, longitude »."; return; }
    const annee = v("fAnnee");
    if (annee && !/^(18|19|20)\d\d$/.test(annee)) { err.textContent = "L'année doit comporter 4 chiffres, ex. 2001."; return; }
    err.textContent = "";
    const btn = $("fSave"); btn.disabled = true; btn.textContent = "Envoi…";
    if (editId) {
      const { error } = await sb.from("lieux").update({
        film: v("fFilm"), annee: annee ? +annee : null, realisateur: v("fReal") || null,
        lieu: v("fLieu"), ville: v("fVille") || null, pays: v("fPays") || null, scene: v("fScene") || null,
        recit: v("fRecit") || null, acces: v("fAcces") || null, lat: c[0], lng: c[1], modifie: new Date().toISOString(),
      }).eq("id", editId);
      btn.disabled = false; modeForm(true);
      if (error) { err.textContent = "L'enregistrement a échoué. Vérifie les champs et réessaie."; return; }
      const id = editId; editId = null; modeForm(false);
      setPicking(false); clearDraft(); await loadAll(); openDetail(id, true);
      return;
    }
    try {
      const { data, error } = await sb.from("lieux").insert({
        film: v("fFilm"), annee: annee ? +annee : null, realisateur: v("fReal") || null,
        lieu: v("fLieu"), ville: v("fVille") || null, pays: v("fPays") || null, scene: v("fScene") || null,
        recit: v("fRecit") || null, acces: v("fAcces") || null,
        lat: c[0], lng: c[1], auteur: me,
      }).select().single();
      if (error) throw error;
      const files = [["film", $("fImgFilm").files[0]], ["aujourdhui", $("fImgNow").files[0]]].filter(x => x[1]);
      let photoErr = "";
      for (const [kind, f] of files) { btn.textContent = "Envoi des photos…"; try { await uploadPhoto(data.id, kind, f); } catch (pe) { photoErr = pe.message; } }
      setPicking(false); clearDraft();
      await loadAll();
      openDetail(data.id, true);
      if (photoErr) { const m = document.querySelector("#detail .photos .err"); if (m) m.textContent = "Lieu épinglé, mais une photo n'a pas pu être envoyée : " + photoErr; }
    } catch (ex) { err.textContent = ex && /Limite atteinte/.test(ex.message || "") ? ex.message : "L'enregistrement a échoué. Vérifie les champs et réessaie."; }
    btn.disabled = false; btn.textContent = "Épingler";
  });

  /* ---------- Modération participative ---------- */
  function targetAuthor(n) {
    if (n.cible === "photo") { const p = photos.find(x => x.id === n.photo_id); return p && p.auteur; }
    const l = lieux.find(x => x.id === n.lieu_id); return l && l.auteur;
  }
  function voteBlock(n) {
    if (!me) return "connexion";
    if (n.auteur === me) return "Tu as rédigé cette note : les autres membres décident.";
    if (targetAuthor(n) === me) return "Cette note porte sur ton contenu : tu ne peux pas la juger.";
    if (n.statut === "annulee") return "Cette note a été annulée.";
    if (!isAdmin && ageHeures() < 24) return `Tu pourras donner ton avis dans ${Math.ceil(24 - ageHeures())} h (délai contre les votes multiples).`;
    return null;
  }
  const toRate = () => notes.filter(n => n.statut === "en_attente" && !voteBlock(n) && !myVote(n.id) && lieux.some(l => l.id === n.lieu_id) && !hiddenL.has(n.lieu_id));

  function updateBadges() {
    const c = toRate().length + (isAdmin ? hiddenL.size + hiddenP.size : 0), b = $("modBadge");
    b.hidden = !c; b.textContent = c;
    $("modBtn").setAttribute("aria-label", c ? `Modération, ${c} note${c > 1 ? "s" : ""} à évaluer` : "Modération");
    const u = isAdmin ? messages.filter(m => !m.lu).length : 0, ib = $("inboxBadge");
    ib.hidden = !u; ib.textContent = u;
    $("contactBtn").setAttribute("aria-label", u ? `Contact, ${u} message${u > 1 ? "s" : ""} non lu${u > 1 ? "s" : ""}` : "Contact");
  }

  async function vote(n, v, msgEl) {
    const before = n.statut, cur = myVote(n.id);
    const q = cur === v
      ? sb.from("note_votes").delete().eq("note_id", n.id).eq("user_id", me)
      : sb.from("note_votes").upsert({ note_id: n.id, user_id: me, valeur: v });
    const { error } = await q;
    if (error) { if (msgEl) msgEl.textContent = /propre note|ton contenu|annulée|24 h/.test(error.message) ? error.message : "Ton avis n'a pas pu être enregistré."; return; }
    await loadAll();
    const after = (notes.find(x => x.id === n.id) || {}).statut;
    if (before !== "validee" && after === "validee" && MOTIFS[n.motif].retrait)
      setStatus(n.cible === "photo" ? "Note validée : la photo a été retirée par la communauté." : "Note validée : le lieu a été retiré de la carte par la communauté.");
    render();
  }

  function noteCard(n, withTarget) {
    const st = n.statut, m = MOTIFS[n.motif];
    const c = el("article", "cnote " + st + (m.retrait ? " retrait" : ""));
    const head = el("div", "head");
    head.append(el("span", "chip st-" + st, ST_LABEL[st] || st), el("span", "chip" + (m.retrait ? " retrait" : ""), m.retrait ? "Demande de retrait" : "Contexte"));
    c.append(head);
    if (withTarget) {
      const l = lieux.find(x => x.id === n.lieu_id);
      const t = el("div", "target");
      t.append(document.createTextNode(n.cible === "photo" ? "Photo de : " : "Lieu : "));
      const b = el("button", null, l ? `${l.film} · ${l.lieu}` : "lieu supprimé"); b.type = "button";
      if (l && (!hiddenL.has(l.id) || isAdmin)) b.onclick = () => openDetail(l.id, true); else b.disabled = true;
      t.append(b); c.append(t);
      if (n.cible === "photo") {
        const p = photos.find(x => x.id === n.photo_id);
        if (p) { const im = el("img", "lthumb"); im.src = photoUrl(p.chemin); im.alt = "Photo visée par la note"; c.append(im); }
      }
    }
    c.append(el("p", "small", m.label + " · par " + pseudo(n.auteur)), el("p", "txt", n.texte || ""));
    const up = n.up || 0, down = n.down || 0, total = up + down;
    const meter = el("div", "meter"); meter.setAttribute("role", "img");
    meter.setAttribute("aria-label", `${up} avis utile${up > 1 ? "s" : ""}, ${down} pas utile${down > 1 ? "s" : ""}`);
    const scale = Math.max(total, MIN_VOTES);
    const u = el("span", "up"); u.style.width = (up / scale * 100) + "%";
    const dn = el("span", "down"); dn.style.width = (down / scale * 100) + "%";
    meter.append(u, dn); c.append(meter);
    c.append(el("p", "small", total < MIN_VOTES
      ? `${total} avis sur ${MIN_VOTES} nécessaires · ${up} utile${up > 1 ? "s" : ""}`
      : `${total} avis · ${Math.round(up / total * 100)} % utiles (seuil : ${SEUIL * 100} %)`));
    const msg = el("p", "err"); msg.setAttribute("role", "status");
    const block = voteBlock(n);
    if (block === "connexion") {
      c.append(el("p", "small", "Pour éviter les votes multiples, il faut participer depuis au moins 24 h pour donner un avis."));
    } else if (block) c.append(el("p", "small", block));
    else {
      const row = el("div", "vote"); row.append(el("span", "small", "Cette note est-elle utile ?"));
      const mine = myVote(n.id);
      for (const [v, lab] of [[1, "Utile"], [-1, "Pas utile"]]) {
        const b = el("button", "btn" + (mine === v ? " on" : ""), lab); b.type = "button";
        b.setAttribute("aria-pressed", mine === v ? "true" : "false");
        b.onclick = () => { b.disabled = true; vote(n, v, msg); };
        row.append(b);
      }
      c.append(row);
    }
    if (isAdmin && st === "validee" && m.retrait) {
      const undo = el("button", "linkbtn", "Annuler la décision et restaurer"); undo.type = "button";
      undo.onclick = async () => { undo.disabled = true; const { error } = await sb.from("notes").update({ decision: "annulee" }).eq("id", n.id); if (error) { msg.textContent = "Échec de l'annulation."; undo.disabled = false; } else reload(); };
      c.append(undo);
    }
    if (me && (n.auteur === me || isAdmin) && st === "en_attente" && !total) {
      const del = el("button", "linkbtn", "Retirer cette note"); del.type = "button";
      del.onclick = async () => { del.disabled = true; const { error } = await sb.from("notes").delete().eq("id", n.id); if (error) del.disabled = false; else reload(); };
      c.append(del);
    }
    c.append(msg);
    return c;
  }

  function buildNotes(d) {
    const sec = el("section", "notes");
    const mine = notes.filter(n => n.lieu_id === d.id && !(n.cible === "photo" && !photos.some(p => p.id === n.photo_id)));
    for (const n of mine.filter(n => !MOTIFS[n.motif].retrait && n.statut === "validee")) {
      const ctx = el("div", "context");
      ctx.append(el("b", null, "Les membres ont ajouté du contexte"), el("p", null, n.texte || ""));
      sec.append(ctx);
    }
    const pending = mine.filter(n => n.statut === "en_attente" && !(n.cible === "photo" && hiddenP.has(n.photo_id)));
    sec.append(el("h3", null, pending.length ? `Notes de la communauté · ${pending.length} en attente` : "Notes de la communauté"));
    for (const n of pending) sec.append(noteCard(n, false));
    if (!pending.length) sec.append(el("p", "small", "Une erreur, un doublon, une photo problématique ? Propose une note : si assez de membres la jugent utile, elle s'applique."));

    if (noteFormFor !== d.id || !me) {
      const b = el("button", "btn", "Proposer une note"); b.type = "button"; b.style.justifySelf = "start";
      b.onclick = () => needIdentity("Choisis un pseudo pour proposer une note.", () => { noteFormFor = d.id; openDetail(d.id, false); });
      sec.append(b); return sec;
    }
    const f = el("form", "nform"); f.noValidate = true;
    const tl = el("label", "small", "Sur quoi porte ta note ?"); tl.htmlFor = "nTarget";
    const sel = el("select"); sel.id = "nTarget";
    sel.append(new Option("Le lieu entier", "lieu"));
    for (const p of photosOf(d.id)) sel.append(new Option(`Une photo « ${KIND[p.type]} » (${(p.cree || "").slice(0, 10)})`, "photo:" + p.id));
    const ml = el("label", "small", "Motif"); ml.htmlFor = "nMotif";
    const ms = el("select"); ms.id = "nMotif";
    const fillMotifs = () => {
      const cible = sel.value === "lieu" ? "lieu" : "photo";
      ms.replaceChildren(...Object.entries(MOTIFS).filter(([, m]) => m.cibles.includes(cible)).map(([k, m]) => new Option(m.label + (m.retrait ? " (retrait)" : ""), k)));
    };
    sel.onchange = fillMotifs; fillMotifs();
    const xl = el("label", "small", "Explique en t'appuyant sur des faits vérifiables (source, lien, détail du film)"); xl.htmlFor = "nTexte";
    const ta = el("textarea"); ta.id = "nTexte"; ta.maxLength = 500;
    const err = el("p", "err"); err.setAttribute("role", "alert");
    const act = el("div", "actions");
    const ok = el("button", "btn primary", "Publier la note"); ok.type = "submit";
    const ko = el("button", "btn", "Annuler"); ko.type = "button";
    ko.onclick = () => { noteFormFor = null; openDetail(d.id, false); };
    act.append(ok, ko);
    f.append(tl, sel, ml, ms, xl, ta, err, act);
    f.onsubmit = async e => {
      e.preventDefault();
      const texte = ta.value.trim();
      if (texte.length < 15) { err.textContent = "Ajoute une explication d'au moins 15 caractères."; return; }
      const isPhoto = sel.value.startsWith("photo:");
      ok.disabled = true; ok.textContent = "Publication…";
      const { error } = await sb.from("notes").insert({
        lieu_id: d.id, cible: isPhoto ? "photo" : "lieu", photo_id: isPhoto ? sel.value.slice(6) : null,
        motif: ms.value, texte, auteur: me,
      });
      if (error) { err.textContent = /Limite atteinte/.test(error.message || "") ? error.message : "La note n'a pas pu être publiée."; ok.disabled = false; ok.textContent = "Publier la note"; return; }
      noteFormFor = null; reload();
    };
    sec.append(f);
    return sec;
  }

  function renderMod() {
    const box = $("mod");
    const back = el("button", "back", "← Tous les lieux"); back.type = "button";
    back.onclick = () => { show("vList"); renderList(); };
    const intro = el("ol", "rules");
    for (const t of [
      "Tout membre peut proposer une note sur un lieu ou une photo : correction, doublon, lieu faux, photo inappropriée…",
      `Les autres membres la jugent utile ou non. Il faut au moins ${MIN_VOTES} avis.`,
      `Avec ${SEUIL * 100} % d'avis utiles, la note est validée. Une demande de retrait validée fait disparaître le contenu de la carte ; une correction s'affiche sur la fiche.`,
      `Avec ${SEUIL * 100} % d'avis négatifs, la note est rejetée et le contenu reste en ligne.`,
      "L'auteur de la note et l'auteur du contenu visé ne peuvent pas voter.",
    ]) intro.append(el("li", null, t));
    box.replaceChildren(back, el("h2", null, "Modération"), intro);

    const rate = toRate();
    const g1 = el("div", "group");
    g1.append(el("h3", null, `À évaluer · ${rate.length}`));
    if (!me) g1.append(el("p", "small", "Participe (épingle un lieu, ajoute une photo ou une note) : tu pourras évaluer les notes 24 h plus tard."));
    else if (!isAdmin && ageHeures() < 24) g1.append(el("p", "small", `Tu pourras évaluer les notes dans ${Math.ceil(24 - ageHeures())} h : ce délai empêche les votes multiples.`));
    else if (!rate.length) g1.append(el("p", "small", "Rien à évaluer pour l'instant. Merci pour ta vigilance !"));
    for (const n of rate) g1.append(noteCard(n, true));
    box.append(g1);

    const voted = notes.filter(n => n.statut === "en_attente" && myVote(n.id));
    if (voted.length) {
      const g = el("div", "group"); g.append(el("h3", null, `Tes avis en attente de décision · ${voted.length}`));
      for (const n of voted) g.append(noteCard(n, true));
      box.append(g);
    }

    const decided = notes.filter(n => n.statut !== "en_attente").sort((a, b) => (b.cree || "").localeCompare(a.cree || "")).slice(0, 20);
    const g2 = el("div", "group"); g2.append(el("h3", null, "Décisions récentes"));
    if (!decided.length) g2.append(el("p", "small", "Aucune décision pour l'instant."));
    for (const n of decided) g2.append(noteCard(n, true));
    box.append(g2);

    if (isAdmin) {
      const g4 = el("div", "group"); g4.append(el("h3", null, "Stockage des photos · administrateurs"));
      const out = el("p", "small", "Supprime les fichiers qui ne sont plus rattachés à aucune photo.");
      const b = el("button", "btn", "Nettoyer le stockage"); b.type = "button"; b.style.justifySelf = "start";
      b.onclick = () => nettoyerStockage(b, out);
      g4.append(out, b); box.append(g4);
    }

    if (isAdmin && (hiddenL.size || hiddenP.size)) {
      const g3 = el("div", "group"); g3.append(el("h3", null, "Retirés par la communauté · visible des administrateurs"));
      for (const id of hiddenL) {
        const l = lieux.find(x => x.id === id); if (!l) continue;
        const causes = notes.filter(n => n.lieu_id === id && n.cible === "lieu" && MOTIFS[n.motif].retrait && n.statut === "validee");
        g3.append(removedCard(`${l.film} · ${l.lieu}`, () => purgeLieu(id), causes));
      }
      for (const pid of hiddenP) {
        const p = photos.find(x => x.id === pid); if (!p) continue;
        const l = lieux.find(x => x.id === p.lieu_id);
        const causes = notes.filter(n => n.photo_id === pid && MOTIFS[n.motif].retrait && n.statut === "validee");
        g3.append(removedCard(`Photo « ${KIND[p.type]} » · ${l ? l.film : "lieu supprimé"}`, async () => { const r = await purgePhoto(p); await reload(); return r; }, causes, p));
      }
      box.append(g3);
    }
  }

  function removedCard(title, purge, causes, photo) {
    const c = el("div", "removed");
    c.append(el("b", null, title));
    if (photo) { const im = el("img", "lthumb"); im.src = photoUrl(photo.chemin); im.alt = ""; c.append(im); }
    for (const n of causes) c.append(el("p", "small", `${MOTIFS[n.motif].label} : ${n.texte}`));
    const act = el("div", "actions");
    const restore = el("button", "btn", "Restaurer"); restore.type = "button";
    restore.onclick = async () => { restore.disabled = true; await sb.from("notes").update({ decision: "annulee" }).in("id", causes.map(n => n.id)); reload(); };
    const del = el("button", "btn danger", "Supprimer définitivement"); del.type = "button";
    del.onclick = async () => {
      if (del.dataset.confirm !== "1") { del.dataset.confirm = "1"; del.textContent = "Confirmer : suppression définitive"; return; }
      del.disabled = true; if (!(await purge())) { del.disabled = false; del.textContent = "Échec, réessayer"; }
    };
    act.append(restore, del); c.append(act);
    return c;
  }

  $("modBtn").onclick = () => { selected = null; noteFormFor = null; setPicking(false); clearDraft(); show("vMod"); renderMod(); refreshMap(); };

  /* ---------- Contact ---------- */
  function renderContact() {
    const box = $("contact");
    const back = el("button", "back", "← Tous les lieux"); back.type = "button";
    back.onclick = () => { show("vList"); renderList(); };
    if (isAdmin) return renderInbox(box, back);

    box.replaceChildren(back, el("h2", null, "Nous contacter"), el("p", "small", "Une question, une idée, un problème ? Ton message n'est lu que par l'équipe Cinemap."));
    const f = el("form", "cform"); f.noValidate = true;
    const l1 = el("label", "small", "Sujet"); l1.htmlFor = "cSujet";
    const s1 = el("select"); s1.id = "cSujet"; for (const t of SUJETS) s1.append(new Option(t, t));
    const l2 = el("label", "small", "Message *"); l2.htmlFor = "cTexte";
    const t2 = el("textarea"); t2.id = "cTexte"; t2.maxLength = 2000; t2.placeholder = "Écris ton message…";
    const l3 = el("label", "small", me ? "E-mail pour te répondre (facultatif)" : "Ton e-mail, pour qu'on puisse te répondre *"); l3.htmlFor = "cEmail";
    const i3 = el("input"); i3.id = "cEmail"; i3.type = "email"; i3.maxLength = 120; i3.autocomplete = "email";
    if (session && session.user.email) i3.value = session.user.email;
    const err = el("p", "err"); err.setAttribute("role", "alert");
    const okMsg = el("p", "ok");
    const ok = el("button", "btn primary", "Envoyer le message"); ok.type = "submit"; ok.style.justifySelf = "start";
    f.append(l1, s1, l2, t2, l3, i3, err, ok, okMsg);
    f.onsubmit = async e => {
      e.preventDefault();
      const texte = t2.value.trim(), email = i3.value.trim();
      if (texte.length < 5) { err.textContent = "Ton message est vide ou trop court."; return; }
      if (!me && !email) { err.textContent = "Indique ton e-mail pour qu'on puisse te répondre."; return; }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = "Cette adresse e-mail ne semble pas valide."; return; }
      err.textContent = ""; ok.disabled = true; ok.textContent = "Envoi…";
      const { error } = await sb.from("messages").insert({ sujet: s1.value, texte, email: email || null, auteur: me || null });
      if (error) { err.textContent = "L'envoi a échoué. Réessaie dans un instant."; ok.disabled = false; ok.textContent = "Envoyer le message"; return; }
      await loadAll(); renderContact();
      const conf = $("contact").querySelector(".ok"); if (conf) conf.textContent = "Message envoyé, merci ! On te répond par e-mail si tu as laissé ton adresse.";
    };
    box.append(f);
    if (messages.length) {
      const g = el("div", "group"); g.append(el("h3", null, `Tes messages envoyés · ${messages.length}`));
      for (const m of messages) {
        const c = el("article", "msg"), hd = el("div", "head");
        hd.append(el("b", null, m.sujet), el("span", null, fmtDate(m.cree)));
        c.append(hd, el("p", "txt", m.texte)); g.append(c);
      }
      box.append(g);
    }
  }

  function renderInbox(box, back) {
    const unread = messages.filter(m => !m.lu).length;
    box.replaceChildren(back, el("h2", null, "Messages reçus"),
      el("p", "small", unread ? `${unread} non lu${unread > 1 ? "s" : ""} sur ${messages.length}` : (messages.length ? "Tout est lu." : "Aucun message pour l'instant.")));
    for (const m of messages) {
      const c = el("article", "msg" + (m.lu ? "" : " unread")), hd = el("div", "head");
      hd.append(el("b", null, pseudo(m.auteur) + " · " + m.sujet), el("span", null, fmtDate(m.cree)));
      c.append(hd, el("p", "txt", m.texte));
      const act = el("div", "actions");
      if (m.email) {
        const a = el("a", null, "Répondre à " + m.email);
        a.href = "mailto:" + encodeURIComponent(m.email) + "?subject=" + encodeURIComponent("Cinemap : " + m.sujet);
        act.append(a);
      }
      const rd = el("button", "linkbtn", m.lu ? "Marquer non lu" : "Marquer comme lu"); rd.type = "button"; rd.style.color = "var(--muted)";
      rd.onclick = async () => { rd.disabled = true; await sb.from("messages").update({ lu: !m.lu }).eq("id", m.id); await loadAll(); render(); };
      const del = el("button", "linkbtn", "Supprimer"); del.type = "button";
      del.onclick = async () => {
        if (del.dataset.confirm !== "1") { del.dataset.confirm = "1"; del.textContent = "Confirmer la suppression"; return; }
        del.disabled = true; await sb.from("messages").delete().eq("id", m.id); await loadAll(); render();
      };
      act.append(rd, del); c.append(act); box.append(c);
    }
  }

  $("contactBtn").onclick = () => { selected = null; noteFormFor = null; setPicking(false); clearDraft(); show("vContact"); renderContact(); refreshMap(); };

  /* ---------- Démarrage ---------- */
  let started = false;
  sb.auth.onAuthStateChange((event, s) => {
    if (event === "PASSWORD_RECOVERY") { authTab = "newpass"; show("vAuth"); }
    const uid = s ? s.user.id : null;
    if (event === "TOKEN_REFRESHED" || (started && uid === me && event !== "PASSWORD_RECOVERY")) { session = s; return; }
    // différé : ne pas appeler Supabase depuis le rappel lui-même
    setTimeout(async () => {
      const first = !started; started = true;
      await applySession(s);
      const m = location.hash.match(/^#lieu-([0-9a-f-]{36})$/);
      if (first && m && lieux.some(l => l.id === m[1])) openDetail(m[1], true);
      else if (first && location.hash === "#contact") $("contactBtn").click();
    }, 0);
  });
  // Rafraîchit les données quand on revient sur l'onglet
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && !isOn("vForm")) reload(); });
})();
