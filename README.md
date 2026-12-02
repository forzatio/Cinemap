# Cinemap

La carte communautaire des lieux de tournage : les fans de cinéma épinglent les lieux où des scènes ont été tournées, comparent la scène du film avec le lieu aujourd'hui et modèrent le contenu ensemble.

**Site : https://cinemap.work**

## Fonctionnalités

- **Carte détaillée** jusqu'à l'échelle de la rue (MapLibre GL, tuiles vectorielles OpenFreeMap), regroupement des pins proches avec compteur.
- **Recherche** par film, lieu, ville, réalisateur ou année.
- **Fiche lieu** partageable (`#lieu-<id>`) : film, année, réalisation, lieu, scène, liens OpenStreetMap et Street View.
- **Ajout communautaire** : recherche d'adresse (Nominatim), clic sur la carte ou coordonnées collées.
- **Photos film / aujourd'hui** : comparateur avant-après à curseur, galerie, réduction des images à 1600 px avant l'envoi.
- **Participation sans compte** : au premier geste, le visiteur choisit un pseudo et reçoit une identité anonyme liée à son navigateur (Supabase anonymous sign-in), protégée par un captcha Cloudflare Turnstile. Les comptes e-mail sont réservés aux administrateurs.
- **Anti-abus côté serveur** : délai de 24 h avant de pouvoir voter, limites par jour (10 lieux, 20 photos, 5 notes, 5 messages), contenus retirés seulement masqués jusqu'à la décision d'un administrateur.
- **Modération participative**, inspirée des Community Notes de X, appliquée **côté serveur** :
  - tout membre peut proposer une note (correction, doublon, lieu faux, contenu inapproprié, droits d'auteur, photo hors sujet) ;
  - les autres membres la jugent utile ou non ; il faut au moins 3 avis ;
  - avec 70 % d'avis utiles, la note est validée : une demande de retrait masque le contenu pour tous, une correction s'affiche sur la fiche ;
  - avec 70 % d'avis négatifs, la note est rejetée ;
  - l'auteur de la note et l'auteur du contenu visé ne peuvent pas voter (bloqué par la base) ;
  - les administrateurs peuvent restaurer ou supprimer définitivement un contenu retiré.
- **Contact** : formulaire ouvert à tous (e-mail obligatoire sans compte), boîte de réception pour les administrateurs.
- **Revenus** : emplacements publicitaires Google AdSense (liste et fiche) et liens affiliés GetYourGuide / Amazon, activés depuis `config.js`.
- **Confidentialité** : page `confidentialite.html` (mentions légales, données, cookies, droits).

## Architecture

```
index.html      structure de la page
style.css       styles
app.js          application (carte, données, comptes, modération)
scripts/        générateur des pages statiques et leur feuille de style
og.png          image d'aperçu pour les partages
config.js       Supabase, publicité et liens affiliés
confidentialite.html   confidentialité et mentions légales
supabase/migrations/   schéma SQL, règles d'accès, lieux de départ
supabase/templates/    e-mails d'authentification en français
```

Aucune étape de build : c'est un site statique, hébergeable sur GitHub Pages, Vercel ou Netlify.

| Brique | Outil |
|---|---|
| Base de données, comptes, stockage des photos | [Supabase](https://supabase.com) (Postgres + RLS) |
| Carte | [MapLibre GL JS](https://maplibre.org) 4.7.1, tuiles [OpenFreeMap](https://openfreemap.org) (données [OpenStreetMap](https://www.openstreetmap.org), gratuites, sans clé, usage commercial autorisé) |
| E-mails d'authentification | SMTP [Brevo](https://www.brevo.com) (300 e-mails/jour en gratuit) |
| Publicité | Google AdSense + message de consentement certifié de Google |
| Recherche d'adresse | [Nominatim](https://nominatim.org) |

## Pages indexables et publication

Le site est publié par GitHub Actions (`.github/workflows/publier.yml`) à chaque modification et toutes les heures :
`scripts/build-site.mjs` lit les données publiques de Supabase et génère, en plus de la carte :

- une page par lieu : `/lieu/<film-lieu-xxxx>/` (scène, photos, itinéraire, données structurées schema.org) ;
- une page par film : `/film/<titre-annee>/` et par ville : `/ville/<ville-pays>/` ;
- l'index `/lieux/`, `sitemap.xml`, `robots.txt` et une page 404.

Test en local avec des données d'exemple : `node scripts/build-site.mjs --fixture donnees.json --out /tmp/site`.

## Modèle de données

| Table | Rôle |
|---|---|
| `profiles` | pseudo public de chaque membre (créé à l'inscription) |
| `admins` | membres administrateurs |
| `lieux` | film, annee, realisateur, lieu, ville, pays, scene, lat, lng, auteur |
| `photos` | lieu_id, type (`film` / `aujourdhui`), chemin dans le bucket `photos`, auteur |
| `notes` | notes de la communauté : cible, motif, texte, decision |
| `note_votes` | un avis (+1 / -1) par membre et par note |
| `notes_v` | vue : notes avec décompte et statut calculé |
| `messages` | messages de contact |

Les règles (RLS) garantissent que : tout le monde lit les lieux visibles ; seuls les membres connectés ajoutent du contenu ; chacun ne modifie que le sien ; un contenu retiré par la communauté n'est plus servi qu'aux administrateurs ; les messages ne sont lus que par leur auteur et les administrateurs.

## Mise en route

1. Créer un projet Supabase et appliquer les fichiers de `supabase/migrations/` dans l'ordre.
2. Renseigner l'URL et la clé publishable dans `config.js`.
3. Dans Supabase → Authentication → URL Configuration, mettre l'adresse du site en **Site URL** et dans les **Redirect URLs**.
4. **Participation sans compte** : Supabase → Authentication → Sign In / Providers → activer **Allow anonymous sign-ins**.
5. **Captcha** (recommandé) : créer un widget Cloudflare Turnstile (gratuit) pour le domaine du site ; mettre la clé secrète dans Supabase → Authentication → Attack Protection (Turnstile), et la clé de site dans `turnstileSiteKey` de `config.js`. Les deux doivent être activés ensemble.
6. **E-mails** : seuls les administrateurs ont un compte e-mail. Le service d'envoi intégré de Supabase suffit tant qu'ils font partie de l'équipe du projet. Pour ouvrir des comptes e-mail au public plus tard, brancher un SMTP (Brevo, modèles dans `supabase/templates/`).
7. Publier le dossier (GitHub Pages : Settings → Pages → branche `main`, dossier racine).
8. Créer son compte administrateur (Supabase → Authentication → Users → Add user, avec « Auto confirm »), puis lui donner les droits :
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'ton-adresse@exemple.fr';
   ```

## Activer la publicité

1. **Nom de domaine** : AdSense exige un site à la racine d'un domaine (pour le fichier `ads.txt`). Acheter un domaine, le brancher sur GitHub Pages (Settings → Pages → Custom domain), puis l'ajouter dans Supabase (Site URL et Redirect URLs).
2. **AdSense** : créer un compte, ajouter le site et attendre la validation.
3. **Consentement** : AdSense → Confidentialité et messages → Réglementations européennes : créer le message avec l'URL de `confidentialite.html`. Il est obligatoire pour diffuser des annonces aux visiteurs européens.
4. **`ads.txt`** : créer à la racine du site le fichier fourni par AdSense.
5. **`config.js`** : renseigner `adsenseClient` (`ca-pub-…`) et les identifiants des blocs `liste` et `fiche`.
6. **Liens affiliés** (facultatif) : renseigner `affiliation.getyourguide` (partner_id) et `affiliation.amazon` (tag Amazon Partenaires).

Tant que ces valeurs restent à `null`, aucun emplacement ne s'affiche.

## Administration

- **Modération** → « Nettoyer le stockage » supprime les photos qui ne sont plus rattachées à aucun lieu.
- Les contenus retirés par la communauté restent visibles des administrateurs, qui peuvent les restaurer ou les supprimer définitivement.

## Limites connues

- Les contenus retirés par la communauté gardent leurs fichiers jusqu'à leur suppression définitive par un administrateur.
- Nominatim impose au plus une requête par seconde : la recherche ne part qu'au clic.
- Le formulaire de contact est ouvert aux visiteurs : en cas de spam, ajouter un captcha (Cloudflare Turnstile, pris en charge par Supabase).

## Feuille de route

- [ ] Parcours par ville (« Paris au cinéma »)
- [ ] Algorithme « de pont » pour valider les notes (accord entre membres qui votent habituellement différemment)
- [ ] Bouton « J'y suis allé » et profils de membres
