// Cinemap — les guides éditoriaux publiés sur /guides/.
// Chaque guide relie des lieux de la carte (par leur identifiant) à un texte écrit pour l'occasion.
// Pour ajouter un guide : copier un bloc, changer le slug, le texte et les étapes, puis pousser sur GitHub.
// Une étape dont le lieu a été retiré de la carte est simplement ignorée.

export const GUIDES = [
  {
    slug: "paris-lieux-de-tournage-a-pied",
    titre: "Paris au cinéma : une journée sur les lieux de tournage cultes",
    court: "De Montmartre au pont de Bir-Hakeim, trois décors de films à enchaîner en métro, avec les adresses et nos conseils.",
    maj: "2026-12-14",
    intro: [
      "Paris est l'une des villes les plus filmées au monde, et beaucoup de ses décors se visitent librement, sans billet ni réservation. Ce parcours relie trois lieux que la communauté Cinemap a épinglés, de la butte Montmartre à la Seine, dans un ordre qui suit la journée : un café le matin, la montagne Sainte-Geneviève l'après-midi, le pont de Bir-Hakeim au coucher du soleil.",
      "Compte une demi-journée à une journée selon le temps passé dans chaque quartier. Tout se fait en métro et à pied.",
    ],
    etapes: [
      {
        id: "779ae5e8-4729-4cbf-9ed3-e1fee82145f0",
        texte: [
          "Le café des Deux Moulins, au 15 rue Lepic, est le café où travaille Amélie. C'est toujours un vrai café de quartier : on peut s'y asseoir et commander un café. Pourquoi pas une crème brûlée, en souvenir d'Amélie qui aime en casser la croûte du bout de la cuillère ?",
          "Après le café, remonte vers la butte : l'épicerie de M. Collignon, en réalité Au Marché de la Butte, est au 56 rue des Trois-Frères, et le manège du square Louise-Michel, au pied du Sacré-Cœur, apparaît lui aussi dans le film.",
        ],
        pratique: "Métro Blanche (ligne 2) ou Abbesses (ligne 12). Le matin en semaine, la salle est plus calme.",
      },
      {
        id: "ffa9922a-f1f7-403c-b9eb-6faa8fb7652c",
        texte: [
          "Dans « Midnight in Paris », Gil attend au pied de l'église Saint-Étienne-du-Mont quand les douze coups de minuit sonnent et qu'une voiture ancienne l'emmène dans le Paris des années 1920. L'église, à deux pas du Panthéon, mérite aussi la visite pour elle-même : elle abrite la châsse de sainte Geneviève et les tombes de Pascal et de Racine.",
          "Le quartier latin autour se prête à la flânerie : rue Mouffetard, jardin du Luxembourg, librairies de la rue de l'École-de-Médecine.",
        ],
        pratique: "Métro Cardinal Lemoine (ligne 10) ou RER B Luxembourg. Pour la photo comme dans le film, reviens à la nuit tombée.",
      },
      {
        id: "48fe14f1-50f9-4e66-8c48-0f4223f73db1",
        texte: [
          "Le pont de Bir-Hakeim a deux niveaux : la ligne 6 du métro passe en haut, piétons et voitures en bas, sous une allée de colonnes métalliques. C'est sous ce viaduc qu'Ariane fait apparaître un couloir de miroirs dans « Inception ». Le même décor sert aussi dans « Le Dernier Tango à Paris ».",
          "Au milieu du pont, l'escalier descend vers l'allée des Cygnes, une île étroite qui mène en vingt minutes à la réplique de la statue de la Liberté. La vue sur la tour Eiffel depuis le pont est l'une des plus belles de Paris, surtout en fin de journée.",
        ],
        pratique: "Métro Bir-Hakeim ou Passy (ligne 6). Tôt le matin, l'allée centrale est presque vide.",
      },
    ],
    conseils: [
      "Le pass Navigo Easy ou les tickets de métro suffisent pour tout le parcours.",
      "Ces lieux sont des espaces publics ou des commerces en activité : photographie librement, mais sans gêner les clients ni les riverains.",
      "Tu connais un autre décor parisien ? Épingle-le sur la carte : il pourra rejoindre ce guide.",
    ],
  },
  {
    slug: "rome-cinema-dolce-vita-vacances-romaines",
    titre: "Rome au cinéma : sur les traces de « La Dolce Vita » et de « Vacances romaines »",
    court: "La fontaine de Trevi, la Bouche de la Vérité et les studios de Cinecittà : l'âge d'or du cinéma italien en trois étapes.",
    maj: "2026-12-14",
    intro: [
      "Dans les années 1950 et 1960, Rome était la capitale mondiale du cinéma : Hollywood y tournait ses superproductions, et Fellini ou Visconti y inventaient le cinéma moderne. Ce guide réunit trois lieux épinglés sur Cinemap qui racontent cette époque, des places du centre historique jusqu'aux studios.",
      "Les deux premières étapes se font à pied dans le centre ; Cinecittà se rejoint en métro.",
    ],
    etapes: [
      {
        id: "b74ce13a-7721-4eff-a39a-a2f4d73fe3fc",
        texte: [
          "La Bouche de la Vérité est un grand masque de marbre installé sous le porche de l'église Santa Maria in Cosmedin. Selon la légende, elle mord la main des menteurs : dans « Vacances romaines », Gregory Peck fait croire à Audrey Hepburn qu'il vient d'y perdre la sienne. La réaction d'Audrey Hepburn, surprise par cette improvisation, est restée dans le film.",
          "Juste à côté s'étendent le Circo Massimo et le Forum Boarium. Pour prolonger « Vacances romaines », la place d'Espagne et ses marches sont à 30 minutes à pied.",
        ],
        pratique: "Il y a souvent une file d'attente pour la photo avec la main dans la bouche ; une petite participation est généralement demandée. Viens à l'ouverture.",
      },
      {
        id: "08d2f631-8c6a-43c4-8489-e5f77b7efc2a",
        texte: [
          "La scène où Anita Ekberg entre dans la fontaine de Trevi en pleine nuit et appelle Marcello est l'une des images les plus célèbres du cinéma. La fontaine elle-même date du XVIIIe siècle et occupe presque toute une petite place, ce qui la rend saisissante quand on y débouche par les ruelles.",
          "La tradition veut qu'on lance une pièce par-dessus l'épaule pour être sûr de revenir à Rome. Pour l'ambiance « Dolce Vita », termine la soirée via Veneto, la rue des cafés et des paparazzi du film.",
        ],
        pratique: "Se baigner dans la fontaine est interdit et verbalisé. Les conditions d'accès au bord du bassin évoluent : vérifie-les avant ta visite. Tôt le matin, la place est presque vide.",
      },
      {
        id: "9f1f67d7-9c95-40bc-95ef-1b851cd000af",
        texte: [
          "Fondés en 1937, les studios de Cinecittà ont accueilli des centaines de tournages, de « Ben-Hur » aux films de Fellini, qui travaillait au célèbre Teatro 5. Dans « Bellissima » de Luchino Visconti, Anna Magnani y conduit sa petite fille à une audition, avec l'espoir d'en faire une star : le film montre les coulisses du rêve de cinéma de l'après-guerre.",
          "Une partie des studios se visite, avec une exposition permanente et des décors extérieurs.",
        ],
        pratique: "Métro ligne A, station Cinecittà. Consulte le site officiel des studios pour les horaires et les visites guidées.",
      },
    ],
    conseils: [
      "Pour revoir les films avant le voyage : « Vacances romaines » (1953), « La Dolce Vita » (1960) et « Bellissima » (1951).",
      "En été, visite les lieux en plein air tôt le matin ou en soirée : la chaleur et la foule sont fortes en milieu de journée.",
    ],
  },
  {
    slug: "lieux-de-tournage-mythiques-dans-le-monde",
    titre: "8 lieux de tournage mythiques à voir au moins une fois",
    court: "Des marches de Rocky à la Comté du « Seigneur des anneaux » : les décors de films les plus célèbres que l'on peut visiter, avec nos conseils pratiques.",
    maj: "2026-12-14",
    intro: [
      "Certains décors sont devenus aussi célèbres que les films eux-mêmes, au point d'attirer des visiteurs du monde entier. Voici huit lieux épinglés sur Cinemap que l'on peut réellement voir, sur cinq continents. Pour chacun, ce qu'il faut savoir avant d'y aller : ce qui se visite, ce qui se regarde seulement de l'extérieur, et le bon moment pour la photo.",
    ],
    etapes: [
      {
        id: "025e377f-6823-4d1a-b694-0d57d56c01f2",
        texte: [
          "Les 72 marches du Philadelphia Museum of Art sont devenues les « Rocky Steps » : des coureurs du monde entier les gravissent pour lever les bras au sommet, face à la ville, comme Sylvester Stallone. Une statue de Rocky se trouve en bas des marches.",
        ],
        pratique: "Accès libre et gratuit. Tôt le matin, on monte presque seul.",
      },
      {
        id: "29fbacf9-c8dc-47ea-a024-4ba23c2c3fba",
        texte: [
          "Le Timberline Lodge, sur les pentes du mont Hood dans l'Oregon, prête sa façade à l'hôtel Overlook de « Shining ». Les intérieurs ont été tournés en studio en Angleterre. L'hôtel aurait demandé à Kubrick de changer le numéro de la chambre 217 du roman, de peur que plus personne ne veuille y dormir : elle devient la 237 dans le film.",
        ],
        pratique: "C'est un hôtel en activité, ouvert aux visiteurs. La route peut être enneigée en hiver.",
      },
      {
        id: "d121126b-698e-4fa7-9dcf-f9efe7385da5",
        texte: [
          "Le décor de Hobbiton, près de Matamata, a été reconstruit en dur pour la trilogie « Le Hobbit » et conservé depuis : les maisons de hobbits, le Cul-de-Sac de Bilbon et l'auberge du Dragon Vert sont restés en place.",
        ],
        pratique: "Le site se visite uniquement en visite guidée, à réserver à l'avance.",
      },
      {
        id: "adac716c-4e7b-4ef1-887a-95da9f793244",
        texte: [
          "À Matmata, dans le sud tunisien, les habitations berbères sont creusées dans le sol autour d'une cour circulaire. L'hôtel Sidi Driss a servi de maison d'enfance à Luke Skywalker, et l'on y retrouve encore des éléments du décor de Tatooine.",
        ],
        pratique: "L'hôtel accueille toujours des visiteurs, et l'on peut même y dormir.",
      },
      {
        id: "5bde9a65-fe91-4f2e-a996-b21f4830d767",
        texte: [
          "Le viaduc de Glenfinnan, dans les Highlands écossais, est le pont que traverse le Poudlard Express dans la saga « Harry Potter ». En saison, un vrai train à vapeur, le Jacobite, le franchit chaque jour.",
        ],
        pratique: "Un sentier mène à un point de vue au-dessus du viaduc. Renseigne-toi sur les horaires du Jacobite pour voir passer le train.",
      },
      {
        id: "a7eeb064-2b85-4a0a-90ce-68bf1a1789fb",
        texte: [
          "La porte bleue de William dans « Coup de foudre à Notting Hill » se trouve sur Westbourne Park Road, dans un quartier résidentiel de Londres, non loin du marché de Portobello Road où se déroule une grande partie du film.",
        ],
        pratique: "C'est une maison privée : la photo se prend depuis le trottoir, sans déranger les habitants.",
      },
      {
        id: "bdaf8735-d139-4acd-bbff-17ed5f3d8ebd",
        texte: [
          "La caserne Hook & Ladder 8, dans le quartier de Tribeca, est le QG des Ghostbusters. C'est une caserne de pompiers toujours en service, devenue un lieu de pèlerinage pour les fans du film.",
        ],
        pratique: "Elle se regarde de l'extérieur : les pompiers peuvent sortir en intervention à tout moment, ne bloque pas l'entrée.",
      },
      {
        id: "7a8aab74-3695-417b-8303-83c6de74c2e4",
        texte: [
          "Le Park Hyatt Tokyo, dans le quartier de Shinjuku, est l'hôtel de « Lost in Translation ». Bob et Charlotte se rencontrent au New York Bar, au sommet de la tour, avec la ville illuminée en toile de fond.",
        ],
        pratique: "L'hôtel a fermé en 2025 pour une rénovation : vérifie sa réouverture et celle du bar avant d'y aller.",
      },
    ],
    conseils: [
      "Les horaires et conditions de visite changent : vérifie toujours sur le site officiel du lieu avant de partir.",
      "Ajoute ta photo sur la fiche du lieu dans Cinemap : elle aidera les prochains visiteurs à comparer avec le film.",
    ],
  },
];
