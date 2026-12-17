# DigitalLens — Méthodologie de notation

> Proposition de Clara (méthodologie et scoring), à valider par l'équipe.
> Les poids sont lus dans `config/pillar-weights.json` ; les seuils seront reportés dans `config/scoring-scales.json`.

## 1. Rôle du score

DigitalLens ne sélectionne pas les titres : la sélection relève du modèle momentum appliqué à chaque poche.
Le score vérifie si une position est cohérente avec la thèse « l'âge de l'électricité » et documente
cette cohérence pour le family office. Les profils obtenus ne sont pas des recommandations d'achat ou de vente,
et une note calculée aujourd'hui ne modifie aucune décision du backtest.

## 2. Les cinq piliers

| Pilier (`pillar`) | Question | Poids | Méthode | Obligatoire |
|---|---|---|---|---|
| `thematicExposure` | Quelle part des ventes vient de l'électricité ? | 35 | Pourcentage du CA | Oui |
| `resilience` | L'entreprise résiste-t-elle à une perturbation ? | 20 | Checklist de 5 questions | Non |
| `financialStrength` | L'entreprise est-elle rentable et peu endettée ? | 15 | 2 ratios | Oui |
| `innovation` | Invente-t-elle des produits qui se vendent ? | 15 | Checklist de 5 questions | Non |
| `digitalMaturity` | Utilise-t-elle réellement le numérique et l'IA ? | 15 | Checklist de 5 questions | Non |

Total des poids : 100.

## 3. Formule

- Contribution d'un pilier = poids × étoiles ÷ 5
- Score global = somme des cinq contributions, sur une échelle de 20 à 100
- Aucun arrondi des contributions ni du score
- Seuils : la borne basse est toujours incluse (« 25-50 % » = de 25 % inclus à 50 % exclu)

## 4. Barèmes

### 4.1 Exposition thématique (`thematicExposure`)

Exposition = ventes liées au thème ÷ ventes consolidées du même exercice.

Activités retenues : réseaux électriques (transport, distribution), câbles et transformateurs,
alimentation électrique des centres de données, électrification et automatisation électrique.
Activités exclues : production d'électricité (turbines à gaz, éoliennes), activités sans lien électrique.

| Part du CA | < 10 % | 10-25 % | 25-50 % | 50-75 % | ≥ 75 % |
|---|---|---|---|---|---|
| Étoiles | 1 | 2 | 3 | 4 | 5 |

Règles : ne pas compter deux fois une vente ; un segment mixte n'est retenu que si l'entreprise publie son découpage.

### 4.2 Solidité financière (`financialStrength`)

Deux indicateurs disponibles dans `universe.csv`, pondérés 50/50 :

| Indicateur | 1 ★ | 2 ★ | 3 ★ | 4 ★ | 5 ★ |
|---|---|---|---|---|---|
| Marge opérationnelle (%) | < 5 | 5-8 | 8-12 | 12-16 | ≥ 16 |
| Dette nette / EBITDA (×) | ≥ 4 | 3-4 | 2-3 | 1-2 | < 1 ou négative |

Étoiles du pilier = moyenne des deux notes, arrondie au demi supérieur (4,5 → 5).
Attention : `round()` de Python arrondit 4,5 à 4 (arrondi bancaire) ; le moteur doit arrondir au demi supérieur.

Entreprise absente de `universe.csv` (par exemple Quanta Services) : la marge opérationnelle et la dette nette / EBITDA
sont calculées à partir du rapport annuel (10-K), avec le document, la page et le calcul enregistrés comme preuve.
Marge = résultat opérationnel ÷ CA ; dette nette = dettes financières − trésorerie ; EBITDA = résultat opérationnel + amortissements.
Une dette nette négative (trésorerie nette) vaut 5 étoiles. Un EBITDA négatif ou nul vaut 1 étoile pour la dette.
Extension possible : ROIC et free cash flow / CA si l'équipe les collecte.

### 4.3 Règle commune aux checklists

Chaque question reçoit `oui`, `non` ou reste sans réponse si aucune preuve n'est trouvée
(une absence d'information n'est jamais un « non »).
Dans les données (`data/digitallens/real/`), les réponses s'écrivent `yes` / `no` ; une réponse dont
`availability` vaut `missing` ou `notApplicable` est une question sans réponse et ne compte pas.

Absence constatée : une réponse `no` est acceptée quand le document contient la section où l'information devrait figurer
et qu'elle n'y est pas ; la justification commence alors par `[reported]` et nomme la section examinée.
Sans section permettant de conclure, la question reste sans réponse (`missing`).

- Étoiles = arrondi(5 × nombre de oui ÷ nombre de réponses), minimum 1
- Au moins 4 réponses sur 5 sont nécessaires ; sinon le pilier passe en `missingEvidence` et le score global est vide

### 4.4 Résilience (`resilience`)

| # | Question | « Oui » si… |
|---|---|---|
| 1 | Pas de client dominant | Aucun client ≥ 10 % du CA (IFRS 8 impose de le signaler) |
| 2 | Pas de région dominante | Plus grosse région < 50 % du CA |
| 3 | Fournisseurs diversifiés | Aucun composant clé dépendant d'un fournisseur unique sans alternative |
| 4 | Carnet de commandes solide | Carnet ÷ CA annuel ≥ 1 |
| 5 | Protection matières premières | Couverture ou indexation des prix décrite (cuivre…) |

La dette et la marge ne sont pas réutilisées ici : elles sont déjà comptées dans `financialStrength`.

### 4.5 Innovation (`innovation`)

| # | Question | « Oui » si… |
|---|---|---|
| 1 | Effort de R&D | R&D ÷ CA ≥ 4 % |
| 2 | Nouveaux produits | Au moins un lancement sur les deux derniers exercices |
| 3 | Ventes des nouveautés | Une part ou un montant de ventes de nouveaux produits est publié |
| 4 | Brevets ou partenariats | Au moins un élément documenté |
| 5 | Investissement d'avenir | Nouvelles capacités ou technologies annoncées et financées |

Question 1 : si la R&D est manquante (Prysmian) ou sans objet (Quanta Services, entreprise de construction),
la question reste sans réponse. Le ratio capex / CA n'est pas un substitut, car il ne mesure pas la même chose.
Le pilier reste noté s'il conserve au moins 4 réponses.

### 4.6 Maturité digitale et IA (`digitalMaturity`)

| # | Question | « Oui » si… |
|---|---|---|
| 1 | IA en production | Un usage réel est décrit (pas seulement un test ou un budget) |
| 2 | Résultat chiffré | Un gain mesuré est publié |
| 3 | Opérations automatisées | Outils numériques déployés à grande échelle |
| 4 | Vente de numérique | Logiciels ou services numériques vendus aux clients |
| 5 | Stratégie | Le numérique est un axe officiel avec des objectifs |

## 5. Preuves manquantes (conforme au data-contract)

- Si une preuve obligatoire manque (part du CA thématique, marge, dette nette / EBITDA),
  le pilier passe en `missingEvidence`.
- Un pilier à checklist avec moins de 4 réponses passe aussi en `missingEvidence`.
- Dès qu'un pilier est en `missingEvidence`, ses étoiles, sa contribution et le score global valent `null`
  (affiché « Preuve manquante »). Une information manquante n'est jamais remplacée par 0.
- Priorité du statut global : `missingEvidence`, puis `pending`, puis `evaluated`.
- Une valeur indisponible est une cellule vide, jamais 0.
- Convention de couverture (à confirmer) : preuves disponibles ÷ preuves attendues.

### 5.1 Indicateurs informatifs

Certains indicateurs collectés n'entrent pas dans le score : `roic`, `capex_to_revenue`, `patent_count`,
`ai_mention_count`, `ai_mentions_per_10k_words`. Ils s'affichent sur la fiche pour éclairer l'analyste
et pourront alimenter l'agent News.

## 6. Interprétation

| Score | Profil |
|---|---|
| 85 à 100 | Très favorable |
| 70 à moins de 85 | Favorable |
| 55 à moins de 70 | Intermédiaire |
| 40 à moins de 55 | Fragile |
| 20 à moins de 40 | Très fragile |

Alerte : si `thematicExposure` vaut 2 étoiles ou moins, afficher « Exposition faible au thème », quel que soit le score.

## 7. Cas de contrôle

Ordre des notes : exposition, digital, innovation, finance, résilience.

| Cas | Étoiles | Score attendu |
|---|---|---|
| A (fictif) | 5, 3, 4, 4, 3 | 80 |
| B (fictif) | 4, 4, 3, 5, 4 | 80 |
| C (fictif) | 3, 5, 4, 3, 4 | 73 |
| D (fictif) | preuve obligatoire absente | `null` (missingEvidence) |
| A après révision | résilience 3 → 4 | 84 |
| Toutes les notes à 1 / à 5 | — | 20 / 100 |
| Poids dont la somme ≠ 100 | — | calcul refusé |
| Note hors de 1 à 5 | — | calcul refusé |

Scores réels des trois entreprises de démonstration (données de `data/digitallens/real/`) ; le classeur
`docs/scoring/DigitalLens donnees.xlsx` garde les hypothèses initiales de vérification.

| Entreprise | Expo | Digital | Innov. | Finance | Rés. | Score |
|---|---|---|---|---|---|---|
| Schneider Electric (SU.PA) | 5 | 5 | 5 | 5 | 4 | 96 |
| Prysmian (PRY.MI) | 5 | 5 | 5 | 3 | 5 | 94 |
| Quanta Services (PWR) | 5 | 1 | 5 | 3 | 3 | 74 |

## 8. Sensibilité aux poids (tâche C3)

Les trois autres poids restent à 15.

| Scénario | DEMO_A | DEMO_B | DEMO_C | Schneider (SU.PA) | Prysmian (PRY.MI) | Quanta (PWR) |
|---|---|---|---|---|---|---|
| Référence (expo 35, rés. 20) | 80 | 80 | 73 | 96 | 94 | 74 |
| Thème (expo 40, rés. 15) | 82 | 80 | 72 | 97 | 94 | 76 |
| Prudent (expo 30, rés. 25) | 78 | 80 | 74 | 95 | 94 | 72 |

Sur les entreprises fictives, B passe devant A quand la résilience pèse plus : le classement dépend des poids,
qui doivent donc être justifiés.

Sur les trois entreprises réelles, ni le rang ni le profil ne changent dans ces scénarios ; avec exposition 20 et
résilience 35, Prysmian (94) passe devant Schneider (93). Sur les 175 entreprises simulées, 14 changent de profil dans
le scénario Thème et 5 dans le scénario Prudent.

## 9. Limites

- Seuils financiers uniques pour un secteur industriel ; les gestionnaires de réseau régulés demanderaient des seuils propres.
- Seuil de R&D unique (4 %) : un seuil par secteur serait plus juste (un câblier investit naturellement moins qu'un fabricant d'équipements).
- Checklists binaires : elles gagnent en reproductibilité ce qu'elles perdent en nuance.
- Une partie des données de démonstration est synthétique (autorisé par l'enseignant) et signalée comme telle.
