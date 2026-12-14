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

source est « demo » par défaut ou « override ». id désigne issuerId, sensible à la casse. Les listes filtrées sont vides pour un identifiant inconnu. Les méthodes locales sont synchrones. Les horodatages UTC sont uniques par entreprise. Chaque appel de chargement reçoit une copie isolée. Traiter les résultats comme des données en lecture seule. La page conserve une requête réussie par URL jusqu’au rechargement. Une erreur libère l’entrée du cache.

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
