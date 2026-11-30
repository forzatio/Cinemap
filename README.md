# Cinemap

La carte communautaire des lieux de tournage : les fans de cinéma épinglent les lieux où des scènes ont été tournées, comparent la scène du film avec le lieu aujourd'hui et modèrent le contenu ensemble.

> Prototype construit par itérations. La version actuelle tourne comme artefact sur claude.ai, qui fournit la base de données, les comptes et le stockage des photos.

## Fonctionnalités

- **Carte interactive** : carte du monde vectorielle (D3), zoom, déplacement, pins cliquables.
- **Recherche** par film, lieu, ville, réalisateur ou année.
- **Fiche lieu** : film, année, réalisation, lieu, scène, liens OpenStreetMap et Street View.
- **Ajout communautaire** : clic sur la carte ou coordonnées collées.
- **Photos film / aujourd'hui** : comparateur avant-après à curseur, galerie, réduction des images à 1600 px avant l'envoi.
- **Modération participative**, inspirée des Community Notes de X :
  - tout membre peut proposer une note (correction, doublon, lieu faux, contenu inapproprié, droits d'auteur…) ;
  - les autres membres la jugent utile ou non, au moins 3 avis ;
  - avec 70 % d'avis utiles, la note est validée : une demande de retrait masque le contenu, une correction s'affiche sur la fiche ;
  - l'auteur de la note et l'auteur du contenu visé ne votent pas ;
  - le propriétaire peut restaurer ou supprimer définitivement un contenu retiré.
- **Contact** : formulaire pour les membres, boîte de réception privée pour le propriétaire.

## Structure

```
index.html       la page complète : HTML, CSS et JavaScript
countries.json   contours des pays (world-atlas, Natural Earth 1:50m)
```

## Modèle de données

| Collection | Champs principaux |
|---|---|
| `lieux` | film, annee, realisateur, lieu, ville, pays, scene, lat, lng, auteur, cree |
| `photos` | lieu, type (`film` ou `aujourdhui`), asset, auteur, cree |
| `notes` | lieu, cible (`lieu` ou `photo`), photo, motif, texte, auteur, votes {userId: 1, -1 ou 0}, decision, cree |
| `contact/<userId>` | auteur, maj, messages [{id, sujet, texte, email, cree}] |

## Dépendances

- [D3](https://d3js.org) 7.8.5 et [topojson-client](https://github.com/topojson/topojson-client) 3.1.0, chargés par CDN
- [world-atlas](https://github.com/topojson/world-atlas) pour les contours des pays

## Lancer en local

```bash
npx serve .
```

La carte s'affiche, mais sans données : les lieux, photos, notes et messages passent par l'objet `window.claude` du runtime des artefacts claude.ai.

## Feuille de route

- [ ] Déploiement autonome : Supabase (base, authentification, stockage), MapLibre ou Leaflet avec tuiles OpenStreetMap, hébergement Vercel
- [ ] Recherche d'adresse (géocodage)
- [ ] Règles de modération appliquées côté serveur, algorithme « de pont » pour valider les notes
- [ ] Parcours par ville (« Paris au cinéma »)
