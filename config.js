// Configuration publique de Cinemap.
// La clé publishable Supabase est faite pour être publique : la sécurité repose sur les règles d'accès (RLS) de la base.
window.CINEMAP_CONFIG = {
  supabaseUrl: "https://fnehgpiufpunkjglhdfv.supabase.co",
  supabaseKey: "sb_publishable_vD1ObH9EmdqnYaW5P3PBKQ__UZz-qLu",

  // Captcha Cloudflare Turnstile (clé de site, publique) affiché quand un visiteur choisit son pseudo.
  // À renseigner EN MÊME TEMPS que l'activation du captcha dans Supabase (Authentication → Attack Protection).
  turnstileSiteKey: "0x4AAAAAAGbaIuZbL_uR86dk",

  // Mesure d'audience Cloudflare Web Analytics (sans cookie) : jeton du site, public.
  // Laisser à null pour désactiver. Ajouté à toutes les pages au moment de la publication.
  cloudflareAnalyticsToken: "dee0cd67f39741079ccbb70ffaca7ceb",

  // ---------- Revenus ----------
  // Laisser à null tant que le compte n'est pas validé : rien ne s'affiche.
  publicite: {
    // Google AdSense : identifiant éditeur « ca-pub-XXXXXXXXXXXXXXXX »
    adsenseClient: "ca-pub-9600548393771742",
    // Identifiants des blocs d'annonces créés dans AdSense (Annonces → Par bloc d'annonces)
    blocs: {
      liste: null, // sous la liste des lieux
      fiche: null, // dans la fiche d'un lieu, après les photos
    },
  },
  affiliation: {
    // GetYourGuide (programme partenaires) : « partner_id » → lien « Visites et activités à <ville> »
    getyourguide: null,
    // Amazon Partenaires (amazon.fr) : « tag » se terminant par -21 → lien « Voir le film »
    amazon: null,
  },
};
