# Accès aux données DigitalLens

Les pages importent [api.ts](../frontend/shared/api.ts). Le [contrat](data-contract.md) décrit les objets. Aucun chargement DigitalLens n’est déclenché par Investment ou Research à ce stade.

## Vérification rapide

Lancer `npm run dev` puis ouvrir `api/digitallens.json` sous l’adresse affichée par Vite. Si le serveur tournait déjà avant cette étape, le redémarrer pour relire les modules Python et les JSON. Par défaut Python écoute en local sur 4178.

| URL relative | Origine | Résultat |
|---|---|---|
| api/workshop.json | Kit du professeur | WorkshopSnapshot inchangé |
| api/digitallens.json | data/digitallens/demo/snapshot.json | A 80, B 80, C 73, D suspendue |
| api/digitallens-override.json | data/digitallens/demo/override.json | A seule, 80 puis 84 |
| api/pillar-weights.json | config/pillar-weights.json | Poids officiels en % |
| api/digitallens-portfolio.json | backend/portfolio.py | Vrai portefeuille IAM : 179 positions du backtest au 30/11/2026, 3 entreprises notées en attente du moteur de scoring |

Le serveur accepte GET et HEAD. Les ressources sont préparées au démarrage. La compilation `npm run build` produit les mêmes fichiers dans dist/api. Utiliser un serveur HTTP comme `npm run preview`. Les URL relatives à document.baseURI conservent le préfixe du dépôt sur GitHub Pages. Ne jamais ajouter de barre initiale dans les appels des pages.

## Exemples TypeScript

Depuis un module de domaine sous frontend, dans une fonction asynchrone :

```ts
import { loadDigitalLens, loadReferenceWeights } from "../shared/api.ts"

const demo = await loadDigitalLens()
const company = demo.getCompany("DEMO_A")
const current = demo.getCurrentScore("DEMO_A")
const pillars = current?.pillars
const sources = demo.getEvidence("DEMO_A")
const resilience = sources.filter(e => pillars?.resilience.evidenceIds.includes(e.evidenceId))
const weights = await loadReferenceWeights()
```

Afficher une mention de simulation si demo.simulated est vrai. Afficher « aucune évaluation » si current est null, « suspendu » si current.status vaut missingEvidence. Ne jamais remplacer null par zéro. En cas d’échec, intercepter l’exception et afficher son message via textContent avec une action de nouvelle tentative. Ne pas basculer silencieusement sur Workshop.

```ts
const revision = await loadDigitalLens("override")
const history = revision.getScoreHistory("DEMO_A") // [84, 80] sous forme de CompanyScore
const events = revision.getOverrides("DEMO_A")
const latest = revision.getCurrentScore("DEMO_A") // globalScore = 84
```

### Fonctions disponibles

| Appel | Retour |
|---|---|
| await loadSnapshot(source?) | DigitalLensSnapshot validé, pour un besoin d’accès brut |
| await loadDigitalLens(source?) | Accès local ci-dessous et indicateur simulated |
| await loadReferenceWeights() | PillarWeights, indépendants des scénarios |
| getCompanies() | Company[] |
| getCompany(id) | Company ou null |
| getPositions() | PortfolioPosition[] sans renormalisation, 26 % pour le jeu principal |
| getIndicators(id) | Indicator[] |
| getEvidence(id) | Evidence[] |
| getCurrentScore(id) | CompanyScore le plus récent ou null |
| getScoreHistory(id) | CompanyScore[] du plus récent au plus ancien, version courante incluse |
| getScenarios() | SensitivityScenario[] |
| getOverrides(id?) | ExpertOverride[] de l’entreprise ou tous si id absent |

source vaut « portfolio », « holdings », « demo » ou « override ». « holdings » est le portefeuille réel filtré sur les 3 entreprises analysées avec des preuves réelles (Schneider Electric SU.PA, Prysmian PRY.MI, Quanta Services PWR), avec leurs vrais poids dans le fonds, sans renormalisation ; l'objet d'accès indique alors demo vrai. « demo » est le jeu fictif DEMO_A à DEMO_D, gardé pour les tests et jamais affiché sur le site. Sans argument, c'est le mode choisi dans le sélecteur « Portfolio | Demo » de la barre supérieure (Portfolio par défaut, mémorisé par le navigateur) : Portfolio donne « portfolio », Demo donne « holdings » ; hors navigateur, par exemple dans les tests Node, c'est « demo ». id désigne issuerId, sensible à la casse. Les listes filtrées sont vides pour un identifiant inconnu. Les méthodes locales sont synchrones. Les horodatages UTC sont uniques par entreprise. Chaque appel de chargement reçoit une copie isolée. Traiter les résultats comme des données en lecture seule. La page conserve une requête réussie par URL jusqu’au rechargement. Une erreur libère l’entrée du cache.

## Répartition

- Dashboard utilise getPositions et getCurrentScore. Conserver les rangs momentum inconnus à null.
- Data utilise getCompanies, getIndicators et getEvidence. Relier les éléments par identifiants.
- Scoring lit les poids officiels et getScenarios. Chaque résultat référence une évaluation précise par evaluationId.
- Analysis utilise les cinq piliers, les références des preuves et l’historique. Charger la variante séparément pour étudier une révision.

La Tech Lead coordonne frontend/shared/{api,validate,types}.ts, frontend/vite.config.ts, backend/{contracts,digitallens,server,__main__}.py, config/pillar-weights.json et les tests d’intégration. Les données réelles nécessiteront une source privée distincte et une validation adaptée derrière les mêmes méthodes. Ne jamais les placer dans la liste publique FILES, ni alimenter le backtest.

## Python et tests

```python
from backend.digitallens import load_public

demo = load_public("digitallens.json")
print([(s["issuerId"], s["globalScore"]) for s in demo["scores"]])
```

Avec Node 24, `npm test` lance notamment test/test_access.py et son client test/data-access.mjs sur des ports temporaires. Le cas d’erreur volontaire renvoie 500 pour une démo absente et 200 pour Workshop. Un export invalide interrompt la compilation.

## Vrai portefeuille IAM

`backend/portfolio.py` assemble `api/digitallens-portfolio.json` au démarrage du serveur et lors de `npm run build` :

- les 179 positions de `data/backtest/positions_2026-11.csv`, **lues seulement** : poids en décimales convertis en % (0.0021 → 0,21), poches Core / Satellite / Startup, date 2026-11-30, `simulated: false`, rang momentum inconnu (`null`) ;
- un identifiant stable par ISIN (colonne `isin` du backtest) : le ticker de `universe.csv` si l'ISIN y figure, sinon une des 2 exceptions de `data/digitallens/portfolio/issuer-map.csv`, sinon l'ISIN lui-même (`KYG9830T1067`). Les `id` du backtest ne servent plus de clé ;
- les fiches de `universe.csv` pour les entreprises reliées, sinon le nom et le pays du backtest ;
- les observations et preuves réelles des 3 entreprises collectées (`data/digitallens/real/`), prioritaires et jamais remplacées ;
- les données simulées des 175 autres (`data/digitallens/simulated/`, autorisées par l'enseignant), mêmes identifiants par ISIN. Chaque preuve indique son origine (`sourceType` : document réel, `dataset` ou `simulated`, règle 9 du contrat) et le site affiche le badge « Simulated data » pour ces entreprises ;
- les évaluations du moteur de scoring (`backend/scoring.py`, appelé sans modification) pour chaque entreprise documentée, datées de la dernière collecte pour un build reproductible. Un score suspendu (preuve manquante) reste `null`, jamais 0 ; une entreprise sans donnée n'a pas d'évaluation (« Not evaluated »). La preuve Finance que le moteur tire de `universe.csv` est signalée comme valeur de jeu de données (`dataset`, règle 9).

Agent Macro et profils IA ([ai-and-return.md](ai-and-return.md)) :

- `api/digitallens-macro.json` : taux de la BCE (€STR et facilité de dépôt) enregistrés par `python3 -m backend.macro --update` dans `data/digitallens/macro/ecb-rates.json`. Le serveur et le build lisent ce fichier, sans appeler la BCE ; sans fichier, la liste des taux est vide (« ECB rate unavailable »).
- `api/digitallens-ai.json` : score IA, facteur IA (simulé) et rendement attendu de chaque entreprise, calculés par `backend/ai_profile.py` avec `config/ai-model.json`.

- `api/digitallens-news.json` : actualités enregistrées par `python3 -m backend.news --update` (Google News RSS pour les 3 entreprises collectées, dernière actualité de `universe.csv` pour les autres) ; titres, dates, sources et liens seulement.
- `api/digitallens-agents.json` : dernier rapport de chaque agent, pour la page « AI Agents » ([agents.md](agents.md)).

Une entreprise peut détenir deux positions dans deux poches (STMicroelectronics). Les pages qui affichent ce portefeuille portent la mention « Model portfolio from the backtest of a fictitious fund ». Aucun score DigitalLens ne remonte vers le backtest.
