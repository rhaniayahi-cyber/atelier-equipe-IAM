# Agents DigitalLens

> Page du site : **AI Agents** (`#agents`). Chaque agent est un petit programme Python sans dépendance,
> lancé à la main ; il enregistre ses résultats dans un fichier daté et sourcé, et un rapport dans le journal.
> Le site, en local comme publié, lit seulement ces fichiers : ni `npm test` ni `npm run build` n'appellent Internet.

| Agent | Programme | Mode | Outils et sources | Alimente |
|---|---|---|---|---|
| Macro agent | `python3 -m backend.macro --update` | Live | ECB Data Portal : €STR, facilité de dépôt | Rendement attendu, bandeau du taux |
| AI agent | `python3 -m backend.simulate_companies` | Simulation (175 entreprises) | Générateur déterministe, positions du backtest (lues), `universe.csv` | Score IA, piliers |
| (analyste) | collecte à la main | Réel (3 entreprises) | Rapports annuels, `data/digitallens/real/` | Score IA, piliers |
| News agent | `python3 -m backend.news --update` | Live | Flux RSS public de Google News, `universe.csv` | Suivi de l'actualité (Dashboard, fiche entreprise) |

Méthode du Macro agent et du score IA : [ai-and-return.md](ai-and-return.md).

## News agent

- **Flux RSS** pour les 3 entreprises collectées par l'analyste : recherche Google News sur le nom exact
  (« Schneider Electric », « Prysmian », « Quanta Services »), 5 annonces les plus récentes par entreprise.
- **universe.csv** pour les entreprises du portefeuille qui y figurent : la dernière actualité déjà présente
  dans le fichier (colonnes `news.latest.*`, Financial Modeling Prep), avec cette source.
- Seuls le **titre, la date, la source et le lien** sont gardés : jamais le texte ni l'extrait des articles.
  Le suffixe « - Source » que Google News ajoute au titre est retiré, la source ayant sa propre colonne.
- Fichier `data/digitallens/news/news.json` : date de récupération, sources (adresse de chaque flux) et annonces.
- **Sans Internet** (délai de 10 s, erreur HTTP, XML illisible, flux vide) : le fichier précédent est conservé
  tel quel, le programme le dit et sort avec le code 1 ; le rapport du journal indique l'échec.
- Fonctions communes pour la fiche entreprise : `getNews(id)` dans `frontend/shared/api.ts`,
  `newsListHtml(items)` dans `frontend/shared/news.ts`.

## Journal des agents

Chaque exécution en ligne de commande écrit `data/digitallens/agents/<agent>.json` (`macro`, `ai`, `news`) :

| Champ | Sens |
|---|---|
| agentId, name | Agent |
| mode | `live` (source réelle interrogée) ou `simulation` |
| ranAt | Date et heure de l'exécution, UTC |
| status | `ok`, ou `failed` (les données précédentes sont conservées, aucun résultat) |
| sources | Fournisseurs et adresses interrogés |
| results, resultLabel | Nombre de résultats et leur description |
| feeds | Ce que les résultats alimentent |
| message | Remarque (par exemple la cause d'un échec) |

Le rapport est écrit après les résultats et ne les modifie jamais. Le site le sert dans
`api/digitallens-agents.json` ; un agent jamais lancé apparaît « Never run ».
