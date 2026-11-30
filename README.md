# Cinemap

La carte communautaire des lieux de tournage : les fans de cinéma épinglent les lieux où des scènes ont été tournées, comparent la scène du film avec le lieu aujourd'hui et modèrent le contenu ensemble.

## Fonctionnalités

- **Carte détaillée** jusqu'à l'échelle de la rue (MapLibre GL, fond OpenStreetMap / CARTO), regroupement des pins proches.
- **Recherche** par film, lieu, ville, réalisateur ou année.
- **Fiche lieu** partageable (`#lieu-<id>`) : film, année, réalisation, lieu, scène, liens OpenStreetMap et Street View.
- **Ajout communautaire** : recherche d'adresse (Nominatim), clic sur la carte ou coordonnées collées.
- **Photos film / aujourd'hui** : comparateur avant-après à curseur, galerie, réduction des images à 1600 px avant l'envoi.
- **Comptes** : inscription par e-mail et mot de passe, pseudo public, mot de passe oublié.
- **Modération participative**, inspirée des Community Notes de X, appliquée **côté serveur** :
  - tout membre peut proposer une note (correction, doublon, lieu faux, contenu inapproprié, droits d'auteur, photo hors sujet) ;
  - les autres membres la jugent utile ou non ; il faut au moins 3 avis ;
  - avec 70 % d'avis utiles, la note est validée : une demande de retrait masque le contenu pour tous, une correction s'affiche sur la fiche ;
  - avec 70 % d'avis négatifs, la note est rejetée ;
  - l'auteur de la note et l'auteur du contenu visé ne peuvent pas voter (bloqué par la base) ;
  - les administrateurs peuvent restaurer ou supprimer définitivement un contenu retiré.
- **Contact** : formulaire pour les membres, boîte de réception pour les administrateurs.

## Architecture

```
index.html      structure de la page
style.css       styles
app.js          application (carte, données, comptes, modération)
config.js       URL et clé publishable du projet Supabase
supabase/migrations/   schéma SQL, règles d'accès, lieux de départ
```

Aucune étape de build : c'est un site statique, hébergeable sur GitHub Pages, Vercel ou Netlify.

| Brique | Outil |
|---|---|
| Base de données, comptes, stockage des photos | [Supabase](https://supabase.com) (Postgres + RLS) |
| Carte | [MapLibre GL JS](https://maplibre.org) 4.7.1, tuiles [CARTO](https://carto.com) sur données [OpenStreetMap](https://www.openstreetmap.org) |
| Recherche d'adresse | [Nominatim](https://nominatim.org) |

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
4. Publier le dossier (GitHub Pages : Settings → Pages → branche `main`, dossier racine).
5. Se créer un compte sur le site, puis se donner les droits d'administration :
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'ton-adresse@exemple.fr';
   ```

## Limites connues

- L'envoi d'e-mails intégré à Supabase est limité à quelques messages par heure : pour un lancement public, brancher un service SMTP (Brevo, Resend…).
- Les tuiles CARTO gratuites sont réservées à un usage non commercial et limité ; au-delà, passer par une offre MapTiler, Stadia ou équivalent.
- Nominatim impose au plus une requête par seconde : la recherche ne part qu'au clic.

## Feuille de route

- [ ] Parcours par ville (« Paris au cinéma »)
- [ ] Algorithme « de pont » pour valider les notes (accord entre membres qui votent habituellement différemment)
- [ ] Bouton « J'y suis allé » et profils de membres
