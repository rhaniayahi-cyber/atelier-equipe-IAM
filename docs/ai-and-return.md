# Agent Macro, score IA et rendement attendu

> Proposition de la Tech Lead, validée le 16/12/2026. Document séparé de la méthodologie des piliers
> (`docs/methodology.md`) : le score IA et le rendement attendu **ne modifient ni les notes des piliers,
> ni le score global, ni le backtest**.

Fichiers : `backend/macro.py`, `backend/ai_profile.py`, `backend/simulate_ai_factor.py`,
`config/ai-model.json` (tous les paramètres ci-dessous), publiés dans `api/digitallens-macro.json`
et `api/digitallens-ai.json`. Affichage : Dashboard ; fonctions communes dans `frontend/shared/ai.ts`.

## 1. Agent Macro : le taux sans risque

| Série (ECB Data Portal) | Clé | Rôle |
|---|---|---|
| Euro short-term rate (€STR) | `EST.B.EU000A2X2A25.WT` | **Taux sans risque** du rendement attendu |
| Facilité de dépôt de la BCE | `FM.D.U2.EUR.4F.KR.DFR.LEV` | Affichée à côté (taux directeur) |

- Pourquoi l'€STR : c'est un taux de marché observé chaque jour ouvré (emprunts au jour le jour des banques),
  la référence sans risque de la zone euro ; la facilité de dépôt est une décision de politique monétaire.
- Mise à jour à la main, avec Internet : `python3 -m backend.macro --update`. Le programme interroge
  `https://data-api.ecb.europa.eu/service/data/<flux>/<clé>?lastNObservations=1&format=csvdata`, sans clé ni compte.
- Il enregistre `data/digitallens/macro/ecb-rates.json` : valeur (% par an), date d'observation, adresse et date
  de collecte. Le site, en local comme publié, lit seulement ce fichier ; `npm test` et `npm run build`
  n'appellent jamais Internet.
- **Sans Internet** (délai de 10 s, erreur HTTP, CSV inattendu, taux hors de −2 à 20 %, date future) :
  le fichier précédent est conservé tel quel, le programme le dit et sort avec le code 1. Le site affiche le dernier
  taux connu avec sa date, et « Stale » s'il a plus de 7 jours. Sans aucun fichier : « ECB rate unavailable »,
  et le rendement attendu reste `null` (jamais 0).

Limite : un taux au jour le jour pour un rendement annuel. Extension possible : le taux à 1 an de la courbe AAA
de la BCE (flux `YC`).

## 2. Score IA (0 à 100)

> **Score IA = 50 × Adoption + 30 × Discours + 20 × R&D**, chaque composante ramenée de 0 à 1.

| Composante | Donnée | Échelle | Pourquoi ce poids |
|---|---|---|---|
| Adoption (50) | Questions Digital `dig_q1` à `dig_q5` : « oui » ÷ réponses, **au moins 4 réponses** | directe | Des **faits** documentés : IA en production, gain mesuré, opérations automatisées, ventes numériques, stratégie |
| Discours (30) | `ai_mentions_per_10k_words` | min(densité ÷ 10 ; 1) | Ce que l'entreprise **dit** de l'IA : utile mais déclaratif. Plafond à 10 mentions pour 10 000 mots (Schneider, la plus avancée des entreprises réelles, est à 6,37) |
| R&D (20) | `rd_to_revenue` | min(R&D ÷ 15 % ; 1) | La **capacité** à innover ; 15 % ≈ niveau des éditeurs de logiciels et des fabricants de semi-conducteurs |

- Seules les observations disponibles **et prouvées** comptent (même lecture que le moteur des piliers,
  `usable_indicators` de `backend/scoring.py`).
- Une composante absente n'est jamais comptée 0 : elle est retirée et les poids restants sont ramenés à 100.
  Le score est alors affiché **« partial »** avec le nombre de composantes utilisées (« partial · 2/3 »).
- Il faut au moins 2 composantes, dont l'Adoption ; sinon le score vaut `null` (« Insufficient evidence »).
- Origine : **real** si toutes les preuves utilisées sont réelles, **simulated** dès qu'une preuve est simulée
  (marqueur « sim » à l'écran).
- Calcul en `Decimal`, sans arrondi intermédiaire.

Cas de contrôle (données réelles, testés) :

| Entreprise | Adoption | Discours | R&D | Score IA |
|---|---|---|---|---|
| Schneider (SU.PA) | 4/4 = 1 | 6,37 → 0,637 | 5,9 % → 0,393 | 50 + 19,11 + 7,87 = **76,98** (3/3) |
| Prysmian (PRY.MI) | 4/4 = 1 | 2,93 → 0,293 | absente | (50 + 8,79) ÷ 80 × 100 = **73,49**, partial 2/3 |
| Quanta Services (PWR) | 0/4 = 0 | 0,37 → 0,037 | sans objet | (0 + 1,11) ÷ 80 × 100 = **1,39**, partial 2/3 |

## 3. Facteur IA (version 1, simulée)

Définition : bêta des rendements hebdomadaires d'une entreprise sur un panier équipondéré de Big Tech
(NVDA, MSFT, GOOGL, AMZN, META), sur 2 ans. β = 1 : le titre bouge comme le panier.

Données disponibles : **aucune série de cours**. `universe.csv` ne donne que deux rendements (1 mois, 1 an) pour
20 de nos entreprises et aucune Big Tech ; le backtest ne donne que la valeur du fonds. Le facteur est donc
**simulé et marqué** (`data/digitallens/simulated/ai-factor.csv`, `source_type = simulated`,
justification `[simulated]`), y compris pour les trois entreprises réelles :

- tirage déterministe par entreprise ; plage selon la poche de la plus grosse position :
  Core 0,8 à 1,6 ; Satellite 0,2 à 0,9 ; Startup 1,5 à 2,2 ;
- tirage **indépendant du score IA**, pour que le tableau « opportunité ou bulle » ne soit pas décidé d'avance.

Limite : le panier Big Tech suit aussi le marché ; un vrai bêta mélangerait « IA » et « marché ».
Version 2 possible : bêtas réels des entreprises cotées, à partir de cours téléchargés en local.

## 4. Rendement attendu

> **Rendement attendu (% par an) = €STR + facteur IA × prime de risque IA**

**Prime de risque IA : 5 % par an**, variantes 3 % et 7 % (infobulle de la colonne et `returnScenarios`).

Justification. Le panier Big Tech a par construction un facteur IA de 1 : la prime est donc le rendement
au-delà du taux sans risque attendu du panier lui-même. On l'estime par
prime de risque actions × bêta du panier sur le marché :

- **Prime de risque actions implicite : 4,62 %** au 1er décembre 2026 (S&P 500, « ERP (T12m with sustainable
  payout) »). Source : Aswath Damodaran, NYU Stern, *Implied Equity Risk Premium by month*,
  `https://pages.stern.nyu.edu/~adamodar/pc/implprem/ERPbymonth.xlsx`, consulté le 16/12/2026. Sur la même ligne :
  3,97 % (T12m) et 3,55 % (normalisée) ; ces écarts justifient les variantes.
- **Bêta du panier sur le marché : environ 1,1** (hypothèse de l'équipe, non estimée faute de séries de cours).
- 4,62 % × 1,1 ≈ 5,1 % → **5 %**. Variantes : 3 % (proche de la prime normalisée de 3,55 %, arrondie vers le bas) et 7 % (4,62 % avec
  un bêta du panier de 1,5).
- Les rendements passés des Big Tech, bien supérieurs sur dix ans, ne sont pas utilisés : ce serait projeter
  une éventuelle bulle dans l'avenir.

Exemple : Schneider, €STR 2,443 % et facteur IA simulé 0,55 → 2,443 + 0,55 × 5 = **5,193 %** (simulé, car le facteur l'est).
Le rendement est `null` sans taux sans risque ou sans facteur, et **simulé** dès qu'une composante l'est
(en version 1, toujours, puisque le facteur est simulé).

## 5. Tableau « score IA vs facteur IA »

Seuils fixes, borne basse incluse : score IA 50 et facteur IA 1,0.

| | Facteur IA < 1 | Facteur IA ≥ 1 |
|---|---|---|
| **Score IA ≥ 50** | Opportunity : de l'IA documentée que le marché ne paie pas encore | Priced in : IA documentée, déjà dans le cours |
| **Score IA < 50** | Outside the AI theme | **Bubble risk** : le titre bouge comme une valeur IA, sans preuve |

Chaque case donne le nombre d'entreprises (une entreprise avec deux positions compte une fois) et la part du fonds.
Une entreprise sans score IA ou sans facteur n'est pas classée. Le classement ne constitue pas une recommandation :
avec un facteur simulé, il montre la démarche, pas une opinion sur une entreprise réelle.

## 6. Limites

- Facteur IA simulé : le classement et le rendement attendu illustrent la méthode.
- Score IA déclaratif pour une partie (vocabulaire) ; plafonds et poids fixés par jugement, à revoir avec des données réelles.
- Modèle à un facteur : il ignore les autres sources de rendement (marché, thème de l'électrification, taille).
