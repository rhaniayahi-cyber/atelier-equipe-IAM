# Contrat de données DigitalLens

## Comment travailler ensemble

| Branche | Produit et consomme |
|---|---|
| feature/dashboard | Lit les positions et scores pour le tableau de bord. Distingue les poids réels des cibles Core 45 %, Satellite 45 %, Startup 10 %. |
| feature/data | Fournit Company, PortfolioPosition, Indicator et Evidence. Contrôle les identifiants, dates, unités et sources. |
| feature/scoring | Produit PillarScore, CompanyScore et les scénarios. Vérifie la couverture et les pondérations. |
| feature/analysis | Lit les évaluations et preuves pour les fiches et comparaisons. Fournit les événements ExpertOverride avec leur nouvelle preuve. |

La Tech Lead coordonne les changements de [types TypeScript](../frontend/shared/types.ts), de [types Python](../backend/contracts.py), du dictionnaire et de la [configuration officielle](../config/pillar-weights.json). Modifier les deux représentations et la documentation ensemble. Ne jamais recopier les poids par défaut dans un module métier.

DigitalLens lit les positions et le rang historique. Aucun score, scénario ou événement ne doit alimenter la sélection, le momentum ou le backtest. Le format WorkshopSnapshot du kit reste inchangé.

## Conventions de transport

Toutes les clés sont obligatoires. Le signe `?` dans les tableaux autorise **null comme valeur**. Aucun champ ne peut être omis. Les listes sans éléments valent `[]`. Les types décrivent les échanges, le futur import devra contrôler les valeurs à l’exécution.

| Dictionnaire | Python 3.9+ | JSON et TypeScript | CSV UTF-8 |
|---|---|---|---|
| str | str | string | texte |
| int, float | int, float | number | nombre décimal avec point, sans séparateur de milliers |
| bool | bool | boolean | true ou false |
| T? | Optional[T], None | T ou null | cellule vide |
| float/str | Union[float, str] | number ou string | convertir selon unit, conserver le texte si text |
| T[] | list[T] | tableau T[] | tableau JSON dans une cellule CSV correctement échappée |
| objet | TypedDict | objet typé | préférer une table par entité, objets imbriqués en JSON si nécessaire |

- Types en PascalCase, clés JSON et TypedDict en camelCase. En Python, les variables internes peuvent rester en snake_case. Les CSV utilisent snake_case. Par exemple `issuer_id` devient `issuerId`, `weight_pct` devient `weightPct`. Le champ Issuer.id du kit correspond à issuerId via une table de correspondance stable si le ticker change.
- Identifiants textuels non vides, sensibles à la casse, uniques par type et jamais réattribués. Les dates civiles suivent YYYY-MM-DD, les instants UTC YYYY-MM-DDTHH:mm:ssZ. Pour period, utiliser YYYY, YYYY-Q1 à YYYY-Q4 ou une date civile.
- Nombres finis. Les pourcentages utilisent l’échelle 0–100 pour les poids et la couverture. Une croissance peut être négative. Une différence de scores s’exprime en points. Les montants utilisent leur propre devise ISO 4217 en majuscules, sans conversion implicite vers la devise de cotation.
- Conserver les données indisponibles à null, jamais à zéro. Un zéro constaté est valide. Pour simulated, true désigne une simulation et false une donnée réelle attestée. Un ensemble mixte, réel et simulé, peut garder simulated = false au niveau global à condition que chaque preuve indique son origine (règle 9).
- Conserver les sources privées et les secrets hors du frontend et des exports publics. Afficher la provenance et les unités.

## Vocabulaires fermés

- **Pillar** — `thematicExposure`, `digitalMaturity`, `innovation`, `financialStrength`, `resilience`
- **Pocket** — `core`, `satellite`, `startup`
- **Stars** — `1`, `2`, `3`, `4`, `5`
- **EvidenceOrigin** — `real`, `dataset`, `simulated` (lu dans Evidence.sourceType, règle 9)
- **DataOrigin** — `real`, `simulated` (profils IA)
- **Quadrant** — `opportunity`, `pricedIn`, `bubbleRisk`, `outsideTheme`
- **NewsFeed** — `rss`, `universe`
- **Availability** — `available`, `missing`, `notApplicable`
- **EvaluationStatus** — `evaluated`, `missingEvidence`, `pending`

PillarWeights et PillarScores sont des objets avec exactement les cinq clés de Pillar, associées respectivement à un nombre et à un PillarScore. La clé du dictionnaire identifie le pilier sans répéter son nom dans le résultat.

## Company

Identité stable de l’entreprise, indépendante des positions.

| Champ | Type | Sens et unité |
|---|---|---|
| issuerId | str | Clé permanente, même si le ticker change. |
| name | str | Raison sociale. |
| ticker | str? | Symbole de cotation. |
| isin | str? | Code ISIN à 12 caractères. |
| country | str? | Pays ISO 3166-1 alpha-2. |
| sector | str? | Secteur selon la classification de la source. |
| currency | str? | Devise de cotation ISO 4217. |
| description | str? | Description de l’activité. |

## PortfolioPosition

Situation d’une entreprise dans une poche à une date donnée. Une même entreprise peut être détenue dans deux poches, avec une position pour chacune (par exemple STMicroelectronics, en Core et en Satellite dans le portefeuille IAM au 30/11/2026).

| Champ | Type | Sens et unité |
|---|---|---|
| issuerId | str | Référence à Company. |
| pocket | Pocket? | Poche attribuée, inconnue ou sans objet hors portefeuille. |
| portfolioDate | str | Date du portefeuille. |
| weightPct | float? | Poids réel en % du portefeuille total. |
| momentumRank | int? | Rang historique fourni, entier ≥ 1. |
| inPortfolio | bool | Présence constatée. |
| eligible | bool? | Admissibilité selon les règles de sélection historiques. |
| simulated | bool | Origine fictive ou réelle de la position. |

## Indicator

Une observation financière ou qualitative.

| Champ | Type | Sens et unité |
|---|---|---|
| indicatorId | str | Clé unique de l’observation. |
| issuerId | str | Référence à Company. |
| pillar | Pillar | Pilier évalué. |
| metric | str | Code stable de la mesure entre périodes. |
| value | float/str? | Nombre ou appréciation textuelle. |
| unit | str | Unité explicite, par exemple %, EUR, × ou text. |
| period | str? | Période financière ou date d’observation. |
| evidenceIds | str[] | Références documentaires de cette observation. |
| availability | Availability | Disponibilité de la valeur. |

## Evidence

Une référence documentaire pour un pilier ou un indicateur de ce pilier.

| Champ | Type | Sens et unité |
|---|---|---|
| evidenceId | str | Clé unique de la preuve. |
| issuerId | str | Référence à Company. |
| pillar | Pillar | Pilier documenté. |
| indicatorId | str? | Observation ciblée, null pour une preuve du pilier seul. |
| documentName | str | Titre du document. |
| sourceType | str | Nature de la source et origine de la preuve : `simulated` (simulée), `dataset` (valeur d’un jeu de données), sinon document réel, par exemple annualReport. |
| url | str? | Lien HTTP(S) publiable. |
| page | int? | Page du document, entier ≥ 1. |
| publishedOn | str? | Date de publication. |
| collectedOn | str | Date de collecte. |
| justification | str | Analyse reliant la source à la note. |
| author | str | Identifiant de l’analyste. |

## PillarScore

Résultat d’un pilier dans une évaluation.

| Champ | Type | Sens et unité |
|---|---|---|
| initialStars | Stars? | Note initiale avant révision. |
| effectiveStars | Stars? | Note retenue après les éventuelles révisions. |
| weightPct | float | Poids appliqué en %, figé pour cette évaluation. |
| contributionPoints | float? | Contribution au total sur 100, en points. |
| justification | str | Motif de la note ou de sa suspension. |
| evidenceIds | str[] | Références aux preuves utilisées. |
| status | EvaluationStatus | État du pilier. |
| overrideId | str? | Dernière intervention appliquée. |

## CompanyScore

Version complète d’une évaluation d’entreprise.

| Champ | Type | Sens et unité |
|---|---|---|
| evaluationId | str | Clé unique de cette version. |
| issuerId | str | Référence à Company. |
| evaluatedAt | str | Horodatage UTC de l’évaluation. |
| pillars | PillarScores | Cinq résultats indexés par identifiant de pilier. |
| globalScore | float? | Score sur 100 ou null si suspendu. |
| coveragePct | float? | Couverture documentaire en %, null si indéterminée. |
| status | EvaluationStatus | État global. |

## ExpertOverride

Événement de révision conservé dans l’historique.

| Champ | Type | Sens et unité |
|---|---|---|
| overrideId | str | Clé unique de l’événement. |
| issuerId | str | Référence à Company. |
| pillar | Pillar | Pilier révisé. |
| previousEvaluationId | str | Version avant la décision. |
| newEvaluationId | str | Nouvelle version créée. |
| previousStars | Stars? | Note effective précédente. |
| newStars | Stars | Nouvelle note proposée et documentée. |
| justification | str | Motivation non vide. |
| newEvidenceId | str | Nouvelle preuve obligatoire. |
| author | str | Identifiant de l’analyste. |
| createdAt | str | Horodatage UTC de la décision. |
| previousGlobalScore | float? | Ancien score sur 100. |
| newGlobalScore | float? | Nouveau score sur 100, éventuellement suspendu. |

## SensitivityResult

Résultat simulé pour une évaluation de référence.

| Champ | Type | Sens et unité |
|---|---|---|
| evaluationId | str | Référence à CompanyScore, qui identifie aussi l’entreprise. |
| simulatedScore | float? | Score simulé sur 100. |
| deltaPoints | float? | Score simulé moins score de référence, en points. |

## SensitivityScenario

Simulation indépendante de la configuration officielle.

| Champ | Type | Sens et unité |
|---|---|---|
| scenarioId | str | Clé unique du scénario. |
| name | str | Nom lisible. |
| weightsPct | PillarWeights | Copie indépendante des cinq poids simulés en %. |
| results | SensitivityResult[] | Un résultat par évaluation de référence. |

## DigitalLensSnapshot

Enveloppe commune des échanges DigitalLens.

| Champ | Type | Sens et unité |
|---|---|---|
| simulated | bool | Origine du jeu complet : true pour un jeu entièrement fictif ; false pour un jeu réel, ou mixte dont chaque preuve indique son origine (règle 9). |
| companies | Company[] | Univers des entreprises. |
| positions | PortfolioPosition[] | Situations datées. |
| indicators | Indicator[] | Observations. |
| evidence | Evidence[] | Sources documentaires. |
| scores | CompanyScore[] | Versions des évaluations conservées. |
| overrides | ExpertOverride[] | Événements successifs. |
| scenarios | SensitivityScenario[] | Simulations séparées. |

## Agent Macro et profils IA

Fichiers séparés du snapshot, décrits dans [ai-and-return.md](ai-and-return.md). Ils ne modifient ni les évaluations ni le backtest.

**MacroSnapshot** (`api/digitallens-macro.json`, écrit par `backend/macro.py`)

| Champ | Type | Sens et unité |
|---|---|---|
| source | str | Fournisseur, ECB Data Portal. |
| retrievedAt | str? | Instant UTC de la collecte, null si aucun taux enregistré. |
| riskFreeSeries | str | Clé de la série utilisée comme taux sans risque (€STR). |
| rates | MacroRate[] | Taux enregistrés ; liste vide = indisponible, jamais 0. |
| simulated | bool | Toujours false : taux réels. |

**MacroRate** — seriesKey (str, clé BCE), name (str), valuePct (float, % par an), observedOn (str, date de l’observation), url (str, adresse de la requête).

**AiSnapshot** (`api/digitallens-ai.json`, calculé par `backend/ai_profile.py`) — simulated (bool, false : jeu mixte dont chaque valeur porte son origine), model (AiModel, copie de `config/ai-model.json`), riskFree (MacroRate?, €STR utilisé), profiles (AiProfile[]).

| Champ d’AiProfile | Type | Sens et unité |
|---|---|---|
| issuerId | str | Référence à Company. |
| aiScore | float? | Score IA de 0 à 100, null si les preuves sont insuffisantes (jamais 0). |
| aiScoreComponents | int | Composantes utilisées, de 0 à 3. |
| aiScorePartial | bool | true si une composante manque (poids ramenés à 100). |
| aiScoreOrigin | DataOrigin? | `real` ou `simulated` selon les preuves utilisées ; null sans score. |
| aiScoreEvidenceIds | str[] | Preuves utilisées. |
| aiScoreJustification | str | Composantes et valeurs, en clair. |
| aiFactor | float? | Bêta sur le panier Big Tech (sans unité). |
| aiFactorOrigin | DataOrigin? | `simulated` en version 1. |
| expectedReturnPct | float? | €STR + facteur × prime, en % par an ; null si une donnée manque. |
| expectedReturnOrigin | DataOrigin? | `simulated` dès qu’une composante l’est. |
| returnScenarios | ReturnScenario[] | premiumPct (float, %) et expectedReturnPct (float?, %) pour chaque variante de prime. |
| quadrant | Quadrant? | `opportunity`, `pricedIn`, `bubbleRisk`, `outsideTheme` ; null si score ou facteur manquant. |

## Agent News et journal des agents

Fichiers séparés du snapshot, décrits dans [agents.md](agents.md).

**NewsSnapshot** (`api/digitallens-news.json`, écrit par `backend/news.py`) — retrievedAt (str?, instant UTC de la récupération), sources (NewsSource[] : feed, name, url), items (NewsItem[]), simulated (bool, toujours false).

| Champ de NewsItem | Type | Sens |
|---|---|---|
| issuerId | str | Référence à Company. |
| title | str | Titre de l’annonce, au plus 300 caractères. Jamais le texte de l’article. |
| publishedAt | str | Instant UTC de publication. |
| source | str | Éditeur de l’annonce. |
| url | str | Lien HTTP(S) vers l’annonce. |
| feed | NewsFeed | `rss` (Google News) ou `universe` (universe.csv). |

**AgentJournal** (`api/digitallens-agents.json`) — reports (AgentReport[], un par agent). AgentReport : agentId (`macro`, `ai`, `news`), name, mode (`live`, `simulation`), ranAt (instant UTC), status (`ok`, `failed` ; un échec n’a aucun résultat), sources (str[]), results (int ≥ 0), resultLabel, feeds (str[], au moins un usage), message.

## Règles à vérifier à l’import et à l’évaluation

1. Chaque issuerId renvoie à une entreprise. Une position est unique par triplet (issuerId, portfolioDate, pocket). Une position détenue a une poche et un poids strictement positif. Hors portefeuille, un poids nul confirmé vaut 0. Un export partiel ne doit pas être renormalisé. L’admissibilité est distincte de la présence.
2. Une observation available a une valeur renseignée. Pour missing ou notApplicable, value vaut null. Une preuve liée à une observation doit référencer la même entreprise et le même pilier. Maintenir les liens indicatorId et evidenceIds cohérents. La collecte ne précède pas une publication connue.
3. Lire les poids officiels dans config/pillar-weights.json. Chaque poids est compris entre 0 et 100, leur somme décimale vaut exactement 100. Conserver une copie des poids appliqués dans les évaluations passées. Les poids d’un scénario satisfont aux mêmes contraintes sans modifier cette configuration.
4. Pour un pilier evaluated, les étoiles effectives sont entières de 1 à 5. Sans révision elles égalent les étoiles initiales. Sa contribution en points vaut weightPct × effectiveStars / 5. Le score global est la somme des contributions. Aucun arrondi intermédiaire.
5. Preuve obligatoire absente, même pour un poids nul → missingEvidence, étoiles effectives et contribution à null, globalScore à null. La note initiale vaut null si elle ne peut être établie. Une intervention ne lève pas cette suspension sans preuve valide. Pour une évaluation en attente, utiliser pending et laisser le résultat inconnu à null. Au niveau global, missingEvidence prime sur pending, puis evaluated exige cinq piliers évalués.
6. Convention proposée pour coveragePct à confirmer avant le scoring — pourcentage de preuves obligatoires disponibles et validées parmi les preuves attendues, sans double compte. Si la liste attendue est inconnue ou vide, utiliser null.
7. Chaque révision ajoute un événement et une nouvelle évaluation. Conserver l’ancienne version intacte. Les deux versions et la preuve appartiennent à la même entreprise, la preuve concerne le pilier révisé. L’ancienne note correspond à la note effective précédente. Exiger une justification non blanche et une référence nouvelle. Chaîner les versions successives sans cycle.
8. Une simulation utilise les notes effectives de la version référencée. Si le score de référence est suspendu, simulatedScore et deltaPoints restent null. Ne jamais modifier les positions ni les évaluations officielles.
9. Origine des preuves (EvidenceOrigin : `real`, `dataset`, `simulated`), lue dans sourceType. Une preuve simulée porte sourceType `simulated` et une justification qui commence par `[simulated]` ; une valeur reprise d’un jeu de données porte `dataset` et `[reported]` ; toute autre valeur désigne un document réel, dont la justification ne commence jamais par `[simulated]`. Un jeu mixte garde simulated = false si cette règle est respectée pour chaque preuve, et une donnée simulée ne remplace jamais une donnée réelle. Le site signale par le badge « Simulated data » chaque entreprise qui a au moins une preuve simulée.

## Exemples courts

Extraits de champs, à compléter selon les tableaux.

- Position → `{"weightPct": 4.5, "momentumRank": null, "simulated": true}` signifie 4,5 % du portefeuille et rang inconnu.
- Indicateur → `{"value": 0, "unit": "%", "availability": "available"}` décrit un zéro observé.
- Pilier → `{"status": "missingEvidence", "initialStars": null, "effectiveStars": null, "contributionPoints": null}` suspend aussi le score global.
- Historique → `E1 → révision R1 → E2 → révision R2 → E3`. Un scénario portant sur E1 garde cette référence après R2.
