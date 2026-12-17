# DigitalLens — Organisation du travail en équipe

Document de référence unique pour les quatre membres. Il complète, sans les remplacer :

- le [contrat de données](data-contract.md), qui décrit les objets échangés ;
- le [guide d'accès aux données](data-access.md), qui explique comment les lire ;
- le [jeu de démonstration](../data/digitallens/demo/README.md), qui donne les résultats attendus.

> **Statut — bilan au 17/12/2026.** Ce document décrit l'organisation réellement suivie : les rôles de la [section 2](#2-organisation-de-léquipe) sont ceux que chacune a tenus, et les statuts des fichiers (section 4) et des tâches (section 9) indiquent ce qui a été fait, avec les PR correspondantes. Toutes les tâches sont terminées sauf D2 (comparaison, en cours) et D3 (révision par un expert, non réalisée, prochaine étape). Les fiches de mission (section 6) et le planning (section 8) gardent la répartition initiale, prévue avant le changement des rôles.

## Sommaire

1. [Le projet en bref](#1-le-projet-en-bref)
2. [Organisation de l'équipe](#2-organisation-de-léquipe)
3. [Architecture commune](#3-architecture-commune)
4. [Matrice de propriété des fichiers](#4-matrice-de-propriété-des-fichiers)
5. [Règles de collaboration](#5-règles-de-collaboration)
6. [Fiches de mission individuelles](#6-fiches-de-mission-individuelles)
7. [Dépendances entre fonctionnalités](#7-dépendances-entre-fonctionnalités)
8. [Ordre de développement et planning](#8-ordre-de-développement-et-planning)
9. [Les douze fiches de tâches (futures Issues)](#9-les-douze-fiches-de-tâches-futures-issues)
10. [Procédure GitHub pas à pas](#10-procédure-github-pas-à-pas)
11. [Étapes de validation](#11-étapes-de-validation)
12. [Décisions à valider par l'équipe](#12-décisions-à-valider-par-léquipe)

### Petit lexique

| Terme | Signification simple |
|---|---|
| Dépôt (repository) | Le dossier du projet avec tout son historique, hébergé sur GitHub. |
| Branche | Une copie de travail parallèle. Chacune travaille sur la sienne sans gêner les autres. |
| `main` | La branche de référence, toujours fonctionnelle. On n'y travaille jamais directement. |
| Commit | Une photo enregistrée de vos modifications, avec un message qui explique pourquoi. |
| Push | Envoyer vos commits sur GitHub. |
| Pull Request (PR) | Une demande pour intégrer votre branche dans `main`, relue par une autre personne. |
| Issue | Une fiche de tâche sur GitHub : besoin, checklist, critères d'acceptation. |
| Conflit | Deux personnes ont modifié les mêmes lignes. Git demande de choisir. |
| Frontend | Ce qui s'affiche dans le navigateur (TypeScript, HTML, CSS), dossier `frontend/`. |
| Backend | Le serveur Python qui prépare et sert les données, dossier `backend/`. |
| Données fictives | Le jeu `data/digitallens/demo/`, avec quatre entreprises DEMO_A à DEMO_D. |

---

## 1. Le projet en bref

### Notre fonds et la thèse de l'âge de l'électricité

Notre fonds repose sur la thèse de **l'âge de l'électricité** : électrification des usages, réseaux, stockage, équipements et logiciels qui rendent cette transition possible. Il comprend trois poches, avec des poids cibles :

| Poche | Cible | Rôle |
|---|---:|---|
| Core | 45 % | Entreprises établies, au cœur de la thèse |
| Satellite | 45 % | Expositions plus ciblées ou plus cycliques |
| Startup | 10 % | Paris de croissance |

La sélection des titres repose sur le **momentum** et sur les règles propres à chaque poche. Elle a été testée par un **backtest historique**.

### Ce que fait DigitalLens

DigitalLens **contrôle et explique** l'exposition thématique et fondamentale des entreprises du portefeuille. Chaque entreprise reçoit de 1 à 5 étoiles sur cinq piliers :

| Pilier (clé technique) | Question posée | Poids officiel |
|---|---|---:|
| Exposition thématique (`thematicExposure`) | L'activité est-elle réellement liée à l'électrification ? | 35 % |
| Maturité digitale (`digitalMaturity`) | L'entreprise utilise-t-elle le numérique pour créer de la valeur ? | 15 % |
| Innovation (`innovation`) | Investit-elle et innove-t-elle ? | 15 % |
| Solidité financière (`financialStrength`) | Son bilan et sa rentabilité sont-ils solides ? | 15 % |
| Résilience (`resilience`) | Résiste-t-elle aux chocs (fournisseurs, cycles, réglementation) ? | 20 % |

Les poids officiels sont lus dans [config/pillar-weights.json](../config/pillar-weights.json). Le score global sur 100 est la somme des contributions `poids × étoiles / 5`. **Chaque note doit s'appuyer sur une preuve** (document, page, date, justification). Si une preuve obligatoire manque, le score est **suspendu** (valeur `null`), jamais remplacé par zéro.

### Séparation stricte avec le backtest

> **Règle absolue — DigitalLens observe le portefeuille, il ne le choisit pas.**

- DigitalLens **lit** les positions, les poches et le rang momentum. Il ne les **modifie** jamais.
- Aucun score, scénario de sensibilité ou Expert Override ne doit alimenter la sélection, le momentum ou le backtest. Sinon, on introduirait un **biais d'anticipation** : utiliser aujourd'hui une information qui n'était pas disponible à la date du backtest.
- Le dépôt ne contient pas de moteur de backtest et n'en contiendra pas dans ce projet.
- Les données fictives (`DEMO_*`) ne représentent ni nos positions réelles ni nos résultats de backtest.

---

## 2. Organisation de l'équipe

| Membre | Rôle | Branche | Domaine du code |
|---|---|---|---|
| **Rhania Yahi** | Tech Lead · Dashboard · Agents | `feature/dashboard`, `feature/real-portfolio`, `feature/agents-page`… | Fichiers communs, `frontend/dashboard/`, `frontend/agents/`, `frontend/shared/`, API et agents dans `backend/` |
| **Clara Hammadi** | Méthodologie · Scoring · Fiche entreprise | `feature/scoring`, `feature/scoring-engine`, `feature/company-sheet`, `feature/methodology-page` | `docs/methodology.md`, `backend/scoring.py`, `frontend/analysis/`, `frontend/methodology/` |
| **Émilie Gabriel** | Données réelles · Companies | `feature/data`, `feature/companies`, `feature/checklists-complete` | `data/digitallens/real/`, `backend/importer.py`, `frontend/research/` |
| **Lena Meira** | Stratégie du fonds · Backtest | `feature/backtest` | `data/backtest/`, `frontend/backtest/` |

### Responsabilités tenues

**Rhania Yahi — Tech Lead.** Architecture, contrat de données et API. Dashboard et mode Demo. Agents Macro, News et AI, score IA et rendement attendu. Identité visuelle, intégration des fonctionnalités, relecture des Pull Requests et déploiement.

**Clara Hammadi — Méthodologie et scoring.** Méthodologie des cinq piliers et moteur de notation Python. Fiche entreprise. Page Methodology et simulateur de sensibilité des poids. Page Compare.

**Émilie Gabriel — Données réelles.** Collecte des données réelles de Schneider, Prysmian et Quanta Services : preuves et checklists. Import et validation des données. Page Companies.

**Lena Meira — Stratégie et backtest.** Stratégie et backtest du fonds, export des résultats. Page Backtest.

---

## 3. Architecture commune

### Ce qui existe déjà

```text
                         NAVIGATEUR
    ┌────────────────────────────────────────────────────┐
    │ index.html ─ main.ts ─ router.ts      (Tech Lead)   │
    │                     │                              │
    │   dashboard/   research/   analysis/   methodology/ │
    │   (Rhania)     (Émilie)    (Clara)     (Clara)      │
    │                     │                              │
    │          shared/api.ts · validate.ts · types.ts     │
    └─────────────────────┬──────────────────────────────┘
                          │ requêtes « api/… .json »
    ┌─────────────────────▼──────────────────────────────┐
    │ backend/server.py  (port local 4178, GET et HEAD)    │
    │   workshop.py      → api/workshop.json   (kit)       │
    │   digitallens.py   → api/digitallens.json            │
    │                    → api/digitallens-override.json   │
    │                    → api/pillar-weights.json         │
    └─────────────────────┬──────────────────────────────┘
                          │
       data/research/ (professeur, gelé)
       data/digitallens/demo/ (fictif, gelé)
       config/pillar-weights.json (poids officiels)
```

- **En local** — `npm run dev` lance Vite et le serveur Python. Vite transmet les requêtes `/api` au serveur Python.
- **Sur GitHub Pages** — `npm run build` exporte les mêmes JSON dans `dist/api/`. Pages ne sert que des **fichiers statiques** : aucun code Python ne tourne en ligne. Conséquence importante : le formulaire Expert Override et SQLite ne fonctionneront **qu'en local**. La démo publiée pourra seulement afficher un historique préenregistré, signalé comme tel.

### Fonctions disponibles pour toutes

Importées depuis `frontend/shared/api.ts` (voir le [guide d'accès](data-access.md)) :

| Appel | Résultat |
|---|---|
| `await loadDigitalLens(source?)` | Objet d'accès ci-dessous, `source` = `"demo"` (défaut) ou `"override"` |
| `await loadReferenceWeights()` | Les cinq poids officiels en % |
| `await loadSnapshot(source?)` | Le jeu complet validé, pour un accès brut |
| `getCompanies()` · `getCompany(id)` | Entreprises |
| `getPositions()` | Positions, sans renormalisation |
| `getIndicators(id)` · `getEvidence(id)` | Observations et preuves d'une entreprise |
| `getCurrentScore(id)` · `getScoreHistory(id)` | Évaluation courante et historique |
| `getScenarios()` · `getOverrides(id?)` | Scénarios de sensibilité et révisions |

Côté Python : `backend/digitallens.py` fournit `load_public(nom)` et les contrôles `validate_weights` et `validate_demo`. Les types Python sont dans `backend/contracts.py`.

### Résultats attendus du jeu fictif

| Entreprise | Poche | Poids | Étoiles (expo / digital / innov / finance / résilience) | Score /100 |
|---|---|---:|---|---:|
| DEMO_A | Satellite | 7 % | 5 / 3 / 4 / 4 / 3 | 80 (84 après révision) |
| DEMO_B | Satellite | 6 % | 4 / 4 / 3 / 5 / 4 | 80 |
| DEMO_C | Core | 9 % | 3 / 5 / 4 / 3 / 4 | 73 |
| DEMO_D | Satellite | 4 % | 5 / 3 / 4 / — / 3 | suspendu (`null`), couverture 88,89 % |

Total des poids fictifs : 26 %, à **ne pas** renormaliser. Pas de Startup. Rang momentum et admissibilité inconnus (`null`).

### Comment ajouter une page sans conflit

Le principe : **chaque membre travaille dans son propre dossier**. Les fichiers communs (`index.html`, `router.ts`, `main.ts`, `style.css`) ne reçoivent qu'**une ligne par page**, ajoutée par la Tech Lead dans l'Issue A1.

1. A1 crée une route vide et une fonction d'affichage provisoire pour chaque domaine, par exemple `renderMethodology(content)` dans `frontend/methodology/methodology.ts`.
2. Chaque membre remplace ensuite le **contenu** de sa fonction dans son dossier, sans toucher au routeur.
3. Chaque domaine a sa feuille de style, importée par son propre module TypeScript (`import "./methodology.css"`). Vite l'inclut automatiquement. `style.css` reste réservé aux couleurs, typographies et composants communs.
4. Vite réunit toutes les feuilles en un seul fichier. Le routeur écrit donc le nom de la page sur la zone principale (`<main data-page="methodology">`), et **chaque règle d'une feuille de domaine commence par `[data-page="…"]`** pour ne s'appliquer qu'à ses pages. `test/routes.mjs` le vérifie.
5. Les liens vers une fiche ou une comparaison se construisent avec `companyHref(id)` et `compareHref(a, b)` de `frontend/routes.ts`, jamais à la main.

Routes (fixées en A1) :

| Route | Page | Responsable |
|---|---|---|
| `#dashboard` (et adresse vide) | Tableau de bord DigitalLens, page d'accueil | Rhania |
| `#companies` | Companies : recherche et filtres DigitalLens | Émilie |
| `#company/DEMO_A` | Fiche entreprise | Clara |
| `#compare` | Choix de deux entreprises à comparer | Clara |
| `#compare/DEMO_A/DEMO_B` | Comparaison | Clara |
| `#methodology` | Méthodologie et sensibilité | Clara |
| `#investment` | Page du kit, conservée | Rhania |
| `#research` | Page Research du kit, conservée | Émilie |
| `#research/ID` | Fiche émetteur du kit, conservée | Clara |
| toute autre adresse | Page « Page not found » | Rhania |

Langue de l'interface : anglais, comme les pages du kit.

---

## 4. Matrice de propriété des fichiers

**Légende**

- **Responsable** — la personne qui écrit et maintient le fichier.
- **Consultation** — qui peut le lire et l'utiliser. Par défaut, toute l'équipe.
- **Coordination TL** — qui doit prévenir la Tech Lead (Rhania) **avant** de le modifier.
- **Risque de conflit** — 🔴 élevé (plusieurs personnes ont besoin d'y toucher), 🟠 moyen, 🟢 faible.

### 4.1 Fichiers communs et configuration

| Chemin | Rôle | Responsable | Consultation | Coordination TL | Statut | Risque |
|---|---|---|---|---|---|---|
| `README.md` | Présentation du kit et démarrage | Rhania | Toutes | Toutes | Existant | 🟠 |
| `AGENTS.md`, `CLAUDE.md` | Consignes pour les agents (Orca) | Rhania | Toutes | Toutes | Existant | 🟢 |
| `.github/workflows/check.yml`, `deploy.yml` | Tests automatiques des PR, déploiement Pages | Rhania | Toutes | Toutes | Existant | 🟢 |
| `.github/ISSUE_TEMPLATE/besoin.md`, `pull_request_template.md` | Modèles d'Issue et de PR | Rhania | Toutes | Toutes | Existant | 🟢 |
| `.claude/skills/`, `.agents/skills/` | Skills `git-commit` et `github-issues` | Rhania | Toutes | Toutes | Existant | 🟢 |
| `package.json`, `package-lock.json` | Scripts npm et dépendances | Rhania | Toutes | Toutes · **aucune dépendance sans accord** | Existant | 🔴 |
| `.gitignore` | Fichiers exclus de Git (`data/local/`, `.env`) | Rhania | Toutes | Toutes | Existant | 🟠 |
| `config/pillar-weights.json` | Poids officiels des cinq piliers | Rhania (contenu proposé par Clara) | Toutes | Toutes, surtout Clara | Existant | 🔴 |
| `docs/data-contract.md` | Contrat de données | Rhania | Toutes | Toutes | Existant | 🔴 |
| `docs/data-access.md` | Guide d'accès aux données | Rhania | Toutes | Toutes | Existant | 🟠 |
| `docs/team-workflow.md` | Ce document | Rhania | Toutes | Toutes | Créé en 5.5 | 🟠 |

### 4.2 Frontend commun

| Chemin | Rôle | Responsable | Consultation | Coordination TL | Statut | Risque |
|---|---|---|---|---|---|---|
| `frontend/index.html` | Squelette HTML et menu | Rhania | Toutes | Toutes | Existant | 🔴 |
| `frontend/main.ts` | Démarrage et chargement initial | Rhania | Toutes | Toutes | Existant | 🔴 |
| `frontend/router.ts` | Appelle la page de chaque domaine, titre de l'onglet et lien actif | Rhania | Toutes | Toutes | Existant | 🔴 |
| `frontend/routes.ts` | Liste des adresses (`parseRoute`, `companyHref`, `compareHref`), sans DOM ni CSS | Rhania | Toutes | Toutes | Créé en A1 | 🔴 |
| `frontend/style.css` | Identité visuelle commune | Rhania | Toutes | Toutes | Existant | 🔴 |
| `frontend/view.ts`, `frontend/format.ts` | Utilitaires d'affichage et de format (`escape`, `quantity`…) | Rhania | Toutes | Toutes | Existant | 🟠 |
| `frontend/types.ts` | Types du kit (Workshop) | Rhania | Toutes | Toutes | Existant | 🟢 |
| `frontend/tsconfig.json`, `frontend/vite.config.ts` | Configuration TypeScript et Vite | Rhania | Toutes | Toutes | Existant | 🟠 |
| `frontend/shared/types.ts` | Types DigitalLens (TypeScript) | Rhania | Toutes | Toutes | Existant | 🔴 |
| `frontend/shared/api.ts` | Fonctions communes d'accès | Rhania | Toutes | Toutes | Existant | 🔴 |
| `frontend/shared/validate.ts` | Contrôles des données reçues | Rhania | Toutes | Toutes | Existant | 🟠 |
| `frontend/shared/ui.ts` | Petits composants partagés (bandeau « Simulation », message d'erreur) | Rhania | Toutes | Toutes | Créé en A1 | 🟠 |

### 4.3 Frontend par domaine

| Chemin | Rôle | Responsable | Consultation | Coordination TL | Statut | Risque |
|---|---|---|---|---|---|---|
| `frontend/dashboard/investment.ts` | Page Investment du kit | Rhania | Toutes | — | Existant | 🟢 |
| `frontend/dashboard/dashboard.ts` | Tableau de bord DigitalLens | Rhania | Toutes | — | Créé en A1, contenu en A2 | 🟢 |
| `frontend/dashboard/metrics.ts` | Calculs du tableau de bord (poches, couverture, alertes) | Rhania | Toutes | — | Créé en A2 | 🟢 |
| `frontend/dashboard/dashboard.css` | Styles du tableau de bord | Rhania | Toutes | — | Créé en A1 | 🟢 |
| `frontend/research/research.ts` | Page Research du kit | Émilie | Toutes | — | Existant | 🟢 |
| `frontend/research/companies.ts` | Page Companies (Research DigitalLens) | Émilie | Toutes | — | Créé en A1, contenu en B3 | 🟢 |
| `frontend/research/filters.ts` | Recherche et filtres | Émilie | Toutes | — | Créé en B3 | 🟢 |
| `frontend/research/research.css` | Styles de la page Companies | Émilie | Toutes | — | Créé en A1 | 🟢 |
| `frontend/analysis/issuer.ts` | Fiche émetteur du kit | Clara | Toutes | Émilie (lien depuis Research) | Existant | 🟠 |
| `frontend/analysis/company.ts` | Fiche entreprise DigitalLens | Clara | Toutes | — | Créé en A1, contenu en D1 (avec `sheet.ts`) | 🟢 |
| `frontend/analysis/stars.ts` | Affichage des étoiles, **réutilisé par Rhania et Émilie** | Clara | Toutes | Rhania, Émilie (signature de la fonction) | Non créé : étoiles dans `sheet.ts` (D1) | 🟠 |
| `frontend/analysis/evidence.ts` | Consultation des preuves | Clara | Toutes | — | Non créé : preuves dans `sheet.ts` (D1) | 🟢 |
| `frontend/analysis/radar.ts` | Radar à cinq branches (SVG, sans dépendance) | Clara | Toutes | — | En cours (D2) | 🟢 |
| `frontend/analysis/compare.ts` | Choix et comparaison de deux entreprises | Clara | Toutes | — | Créé en A1 (choix et page vide), contenu en cours (D2) | 🟢 |
| `frontend/analysis/override.ts` | Formulaire Expert Override et historique | Clara | Toutes | — | Non réalisé (D3, prochaine étape) | 🟢 |
| `frontend/analysis/analysis.css` | Styles de la fiche et de la comparaison | Clara | Toutes | — | Créé en A1 | 🟢 |
| `frontend/methodology/methodology.ts` | Page Méthodologie | Clara | Toutes | — | Créé en A1, contenu en C3 | 🟢 |
| `frontend/methodology/sensitivity.ts` | Curseurs de pondérations simulées | Clara | Toutes | — | Créé en C3 | 🟢 |
| `frontend/methodology/methodology.css` | Styles de la méthodologie | Clara | Toutes | — | Créé en A1 | 🟢 |

### 4.4 Backend Python

| Chemin | Rôle | Responsable | Consultation | Coordination TL | Statut | Risque |
|---|---|---|---|---|---|---|
| `backend/workshop.py` | Données du kit du professeur | Rhania | Toutes | **Ne pas modifier** | Existant | 🟢 |
| `backend/server.py` | Routes HTTP locales | Rhania | Toutes | Émilie, Clara, Lena (nouvelles routes) | Existant | 🔴 |
| `backend/__main__.py` | Lancement et export du build | Rhania | Toutes | Émilie, Clara (nouveaux exports) | Existant | 🔴 |
| `backend/contracts.py` | Types DigitalLens (Python) | Rhania | Toutes | Toutes | Existant | 🔴 |
| `backend/digitallens.py` | Lecture, validation et export du jeu fictif | Rhania | Toutes | Toutes | Existant | 🟠 |
| `backend/importer.py` | Import et contrôle des données réelles | Émilie | Toutes | Clara (format attendu par le scoring) | Créé en B2 | 🟢 |
| `backend/scoring.py` | Moteur de scoring | Clara | Toutes | Émilie, Rhania (format des entrées et sorties) | Créé en C2 | 🟢 |
| `backend/overrides.py` | Enregistrement des révisions dans SQLite (`sqlite3` de Python, sans dépendance) | Clara | Toutes | Rhania (route) | Non réalisé (D3, prochaine étape) | 🟢 |

### 4.5 Données

| Chemin | Rôle | Responsable | Consultation | Coordination TL | Statut | Risque |
|---|---|---|---|---|---|---|
| `data/research/` | Données du professeur | Professeur | Toutes | **Interdit de modifier** (empreintes vérifiées par les tests) | Existant | 🟢 |
| `data/digitallens/demo/` | Jeu fictif de référence | Rhania | Toutes | **Gelé**, modification seulement par décision collective | Existant | 🟢 |
| `config/scoring-scales.json` | Barèmes : seuils de chaque indicateur pour 1 à 5 étoiles | Clara | Toutes | Émilie (indicateurs collectés) | Non créé : seuils dans `backend/scoring.py`, repris par `frontend/methodology/scales.ts` | 🟠 |
| `data/digitallens/real/` | Données réelles **publiables** (sources publiques, droits vérifiés) et registre des sources `README.md` | Émilie | Toutes | Toutes (décision de publication) | Créé en B1–B2 | 🟠 |
| `data/local/` | Données privées et base SQLite `digitallens.sqlite`, **jamais versionnées** | Émilie (données), Clara (base) | Sur chaque poste | — | Ignoré par Git | 🟢 |

### 4.6 Documentation et tests

| Chemin | Rôle | Responsable | Consultation | Coordination TL | Statut | Risque |
|---|---|---|---|---|---|---|
| `docs/methodology.md` | Barèmes, indicateurs et justification des poids | Clara | Toutes | Émilie | Créé en C1 | 🟢 |
| `test/test_workshop.py` | Tests du kit | Rhania | Toutes | Ne pas modifier | Existant | 🟢 |
| `test/test_contract.py`, `test_demo.py`, `test_access.py`, `data-access.mjs` | Tests du socle commun | Rhania | Toutes | Toutes | Existant | 🟠 |
| `test/test_routes.py` + `test/routes.mjs` | Tests des adresses, du menu et de la portée des CSS de domaine | Rhania | Toutes | Toutes | Créé en A1 | 🟠 |
| `test/test_dashboard.py` + `test/dashboard.mjs` | Tests des calculs du tableau de bord | Rhania | Toutes | — | Créé en A2 | 🟢 |
| `test/test_import.py` | Tests de l'import | Émilie | Toutes | — | Créé en B2 | 🟢 |
| `test/test_scoring.py` | Tests du scoring et de la sensibilité | Clara | Toutes | — | Créé en C2 | 🟢 |
| `test/test_overrides.py` | Tests des révisions et de SQLite | Clara | Toutes | — | Non réalisé (D3, prochaine étape) | 🟢 |

> `npm test` découvre automatiquement les fichiers `test/test_*.py`. Les calculs écrits en TypeScript peuvent être testés comme `test/data-access.mjs` : un petit script Node lancé par un test Python. Node 24 sait importer directement les fichiers `.ts`.

### 4.7 Fichiers à risque de conflit élevé 🔴

| Fichier | Pourquoi | Règle |
|---|---|---|
| `router.ts`, `index.html`, `main.ts` | Toute nouvelle page y ajoute une ligne | Routes créées **une fois** dans A1. Ensuite, chacune remplit sa propre fonction. |
| `style.css` | Tout le monde voudrait ajuster un style | Un fichier CSS par domaine. `style.css` ne reçoit que les éléments communs. |
| `shared/types.ts`, `contracts.py`, `data-contract.md` | Un champ ajouté doit l'être aux trois endroits | Demande à la Tech Lead, puis **une seule PR « contrat »** qui modifie les trois ensemble. |
| `server.py`, `__main__.py` | Nouvelles routes (import, scoring, révision) | Décrire la route dans l'Issue. La Tech Lead l'ajoute ou relit la modification. |
| `config/pillar-weights.json` | Change tous les scores | Proposition d'Émilie, décision collective, PR dédiée. |
| `package.json` | Une dépendance change le fichier de verrouillage | Aucune nouvelle dépendance sans accord. Préférer la bibliothèque standard. |

---

## 5. Règles de collaboration

1. **Une branche par personne**, créée depuis `main` **après** la fusion du socle commun (étape 5.7). Ne jamais travailler sur `main`.
2. **Une Pull Request par fiche de tâche** (A1, B2…), petite et relisible. Après chaque fusion, remettre sa branche à jour depuis `main`.
3. **Rester dans son dossier.** Pour un fichier « Coordination TL », écrire d'abord un message à Rhania (ou un commentaire dans l'Issue) avec : le fichier, la modification, la raison.
4. **Ne jamais modifier** `data/research/` (professeur), ni `data/digitallens/demo/` (jeu fictif gelé) sans décision collective.
5. **Données réelles** : sources publiques et droits vérifiés seulement dans `data/digitallens/real/`. Tout export à usage restreint dans `data/local/`. Aucune clé d'API dans le code.
6. **Toujours afficher** la provenance, l'unité, la date et la mention « Simulation » si `simulated` est vrai.
7. **`null` n'est jamais zéro.** Une valeur manquante s'affiche « — » ou « suspendu ».
8. **Tout calcul qui influence un résultat affiché a son test** (consigne AGENTS.md).
9. **Relecture croisée obligatoire** : une autre personne relit le diff et lance les tests avant la fusion. La Tech Lead fusionne.
10. **Aucune information DigitalLens ne remonte vers la sélection, le momentum ou le backtest.**
11. **Communication** : un point d'équipe court par semaine (voir [planning](#8-ordre-de-développement-et-planning)). Tout blocage de plus d'une demi-journée est signalé dans l'Issue.

### Conventions Git

| Élément | Convention | Exemple |
|---|---|---|
| Branches | `feature/<domaine>` | `feature/scoring` |
| Message de commit | `type: action au présent`, en minuscules | `feat: compute pillar contributions` |
| Types de commit | `feat` (fonction), `fix` (correction), `test`, `docs`, `style` (CSS), `refactor`, `chore` | `docs: describe scoring scales` |
| Titre de PR | `[ID] Titre de la fiche` | `[C2] Moteur de scoring Python et tests` |
| Corps de PR | Modèle du dépôt : changement, comment vérifier, résultats des tests, `Closes #numéro` | — |
| Cible de PR | `main` de **rhaniayahi-cyber/atelier-equipe-IAM** | jamais le dépôt du professeur |

---

## 6. Fiches de mission individuelles

> **Répartition initiale.** Ces fiches datent du lancement. Les rôles ont ensuite changé : les rôles réellement tenus sont ceux de la [section 2](#2-organisation-de-léquipe), et les statuts des tâches sont dans la [section 9](#9-les-douze-fiches-de-tâches-futures-issues).
>
> Les charges sont **indicatives**, pour des débutantes en programmation qui travaillent avec Orca. Elles incluent lecture, tests et relecture.

### 6.1 Rhania — Tech Lead et Dashboard

**Objectif.** Donner à l'équipe un cadre commun stable (navigation, styles, pages vides), construire le tableau de bord du portefeuille, puis intégrer et publier le travail de toutes.

**Branche.** `feature/dashboard`

**Fichiers à modifier.** `frontend/dashboard/` · `frontend/index.html` · `frontend/main.ts` · `frontend/router.ts` · `frontend/style.css` · `frontend/shared/` · `backend/server.py` · `backend/__main__.py` · `test/test_dashboard.py` · `test/dashboard.mjs` · documentation commune.

**À éviter sans coordination.** Les dossiers des autres (`research/`, `analysis/`, `methodology/`), `backend/scoring.py`, `backend/importer.py`, `backend/overrides.py`. Les données du professeur : jamais.

**Fonctions existantes.** `loadDigitalLens()` → `getPositions()`, `getCompanies()`, `getCurrentScore(id)` ; `loadReferenceWeights()` ; `escape`, `quantity` dans `format.ts`. Plus tard : `stars.ts` de Clara.

**Données fictives.** Quatre positions (7 + 6 + 9 + 4 = 26 %), aucune Startup, rangs momentum `null`, DEMO_D suspendue, couverture 88,89 %.

**Fonctionnalités, dans l'ordre.**

1. Routes et pages vides pour les quatre domaines, menu, fichiers CSS par domaine (A1).
2. Bandeau « Simulation » et message d'erreur communs (A1).
3. Tableau des positions : entreprise, poche, poids, rang momentum, score, statut (A2).
4. Répartition réelle par poche comparée aux cibles 45 / 45 / 10, sans renormaliser (A2).
5. Couverture : nombre d'entreprises évaluées, suspendues, en attente (A2).
6. Alertes de cohérence thématique, par exemple exposition thématique ≤ 2 étoiles ou score suspendu (A2, seuils à valider avec Émilie).
7. Intégration, vérification de la démo publiée (A3).

**Dépendances.** Aucune pour A1. A2 réutilise les étoiles de Clara (D1), mais peut commencer avec un affichage texte. Les seuils d'alerte viennent d'Émilie (C1). Les positions réelles nécessitent l'export du portefeuille (B2).

**Tests.** `npm test`, `npm run build`. Tests de `metrics.ts` : somme par poche = 26 % sur le jeu fictif, poche Startup = 0 %, DEMO_D comptée « suspendue », aucun `null` transformé en 0.

**Résultats attendus.** Toutes les pages accessibles par le menu. Un tableau de bord qui affiche les quatre entreprises fictives, l'écart aux cibles et une alerte pour DEMO_D.

**Charge indicative.** A1 : 6–8 h · A2 : 12–16 h · A3 : 8–12 h, plus 1–2 h par semaine de relecture.

**Critères de validation de la PR.** Tests et build verts. Aucun changement de style imprévu sur Investment. Les autres membres ont confirmé que leurs pages vides s'affichent. Les calculs du tableau de bord sont testés.

**Avec les données fictives :** A1 en entier et A2 en entier. **Avec les données réelles :** vérification des pondérations réelles, du rang momentum et des alertes réelles (fin A2, A3).

### 6.2 Lena — Data et Financial Research

**Objectif.** Fournir des données réelles fiables et sourcées, puis permettre de les explorer dans la page Research.

**Branche.** `feature/data`

**Fichiers à modifier.** `frontend/research/` · `backend/importer.py` · `data/digitallens/real/` · `test/test_import.py` · `data/local/` (sur son poste uniquement).

**À éviter sans coordination.** `shared/types.ts`, `contracts.py`, `data-contract.md` (nouveau champ = demande à la Tech Lead) · `server.py`, `__main__.py` (nouvel export) · `config/scoring-scales.json` (Émilie) · `analysis/issuer.ts` (Clara).

**Fonctions existantes.** `getCompanies()`, `getCompany(id)`, `getIndicators(id)`, `getEvidence(id)`. Côté Python : `validate_demo` et les types de `contracts.py`, réutilisables pour contrôler l'import.

**Données fictives.** 36 observations et 35 preuves, avec une preuve manquante volontaire (DEMO_D, dette nette / EBITDA). Liens réciproques entre indicateurs et preuves.

**Fonctionnalités, dans l'ordre.**

1. Liste des entreprises du portefeuille réel et des documents à collecter (B1).
2. Registre des sources : document, page, date de publication, date de collecte, justification (B1).
3. Collecte des indicateurs des cinq piliers selon la liste d'Émilie (B1, dès que C1 propose la liste).
4. Format d'import (CSV ou JSON) conforme au contrat, et script de contrôle (B2).
5. Rapport des données manquantes par entreprise et par pilier (B2).
6. Page Research : recherche par nom, ticker, activité, filtres par poche, pilier, statut (B3).

**Dépendances.** La liste des indicateurs dépend d'Émilie (C1). Le format d'import se coordonne avec Émilie (C2) et la Tech Lead (contrat). B3 n'a besoin que des données fictives.

**Tests.** Un import valide réussit. Un identifiant inconnu, une date de collecte antérieure à la publication, une preuve d'une autre entreprise ou une valeur `available` vide sont refusés. Les filtres retrouvent les bonnes entreprises fictives.

**Résultats attendus.** Un jeu réel conforme au contrat, chaque note appuyée par une preuve consultable, et une page Research filtrable.

**Charge indicative.** B1 : 15–25 h (collecte documentaire, la plus longue) · B2 : 10–14 h · B3 : 8–12 h.

**Critères de validation de la PR.** Tests verts. Chaque valeur a une unité, une période et une source. Aucune donnée à usage restreint dans les fichiers versionnés. Les valeurs manquantes restent `null`.

**Avec les données fictives :** B3 en entier, la structure du registre (B1) et le script de contrôle (B2). **Avec les données réelles :** la collecte (B1) et l'import final (B2).

### 6.3 Émilie — Scoring et Methodology

**Objectif.** Définir une méthode de notation claire et justifiée, puis la programmer et la tester pour que chaque score soit reproductible.

**Branche.** `feature/scoring`

**Fichiers à modifier.** `docs/methodology.md` · `config/scoring-scales.json` · `backend/scoring.py` · `test/test_scoring.py` · `frontend/methodology/`.

**À éviter sans coordination.** `config/pillar-weights.json` (proposition puis décision collective) · `shared/types.ts`, `contracts.py`, `data-contract.md` · `server.py`, `__main__.py` · `data/digitallens/demo/`.

**Fonctions existantes.** `loadReferenceWeights()`, `getScenarios()`, `getCurrentScore(id)`. Côté Python : `load_public("digitallens.json")`, `validate_weights`, types `PillarScore`, `CompanyScore`, `SensitivityScenario`.

**Données fictives.** Scores attendus A 80, B 80, C 73, D suspendu. Scénarios THEME (A 82, B 80, C 72) et DEF (A 78, B 80, C 74). Révision de A : 80 → 84. Attention : les étoiles fictives sont **imposées**, elles ne découlent d'aucun barème.

**Fonctionnalités, dans l'ordre.**

1. Liste des indicateurs par pilier, preuves obligatoires et seuils de 1 à 5 étoiles (C1).
2. Justification écrite des poids 35 / 15 / 15 / 15 / 20 (C1).
3. Calcul des contributions et du score à partir d'étoiles données, en retrouvant exactement les résultats fictifs (C2).
4. Suspension `missingEvidence` et statut `pending` (C2).
5. Couverture documentaire (`coveragePct`), convention à confirmer (C2).
6. Passage des indicateurs aux étoiles selon les barèmes (C2, avec des cas inventés dans les tests).
7. Scénarios de sensibilité sans modifier la configuration officielle (C3).
8. Page Méthodologie avec explication et curseurs de poids (C3).

**Dépendances.** Aucune pour démarrer. Lena dépend de la liste d'indicateurs (C1) : la publier tôt, même provisoire. Clara dépend du recalcul après révision (C2).

**Tests.** Retrouver 80, 80, 73 et `null`. Retrouver 82 / 78 pour A dans les scénarios. Pas d'arrondi intermédiaire. Poids qui ne totalisent pas 100 refusés. Une preuve manquante, même pour un poids nul, suspend le score.

**Résultats attendus.** Une méthode lisible par un jury, un moteur testé qui reproduit le jeu fictif et une page qui montre l'effet d'un changement de pondération.

**Charge indicative.** C1 : 10–15 h · C2 : 12–18 h · C3 : 10–14 h.

**Critères de validation de la PR.** Tests verts couvrant chaque règle du contrat (règles 3 à 6 et 8). Aucun poids recopié dans le code : lecture de `config/pillar-weights.json`. La configuration officielle n'est jamais modifiée par une simulation.

**Avec les données fictives :** C2 et C3 entièrement. **Avec les données réelles :** validation finale des barèmes (C1) et scores réels.

### 6.4 Clara — Visualisation et Expert Override

**Objectif.** Rendre chaque évaluation compréhensible (fiche, étoiles, radar, preuves, comparaison) et permettre à un analyste de la réviser de façon traçable.

**Branche.** `feature/analysis`

**Fichiers à modifier.** `frontend/analysis/` · `backend/overrides.py` · `test/test_overrides.py` · `data/local/digitallens.sqlite` (sur son poste, non versionné).

**À éviter sans coordination.** `server.py` (route d'enregistrement) · `backend/scoring.py` (Émilie) · types communs · la signature de `stars.ts` une fois utilisée par Rhania et Lena.

**Fonctions existantes.** `getCompany(id)`, `getCurrentScore(id)`, `getScoreHistory(id)`, `getEvidence(id)`, `getOverrides(id)`, `loadDigitalLens("override")`.

**Données fictives.** A et B à score égal (80) avec des profils différents, idéal pour la comparaison. DEMO_D avec une preuve manquante. Variante de révision de A : résilience 3 → 4 étoiles, 80 → 84.

**Fonctionnalités, dans l'ordre.**

1. Fiche entreprise : identité, score, statut, couverture, mention « Simulation » (D1).
2. Composant étoiles réutilisable, avec une étoile « — » pour un pilier suspendu (D1).
3. Liste des preuves par pilier : document, page, date, lien, justification (D1).
4. Radar à cinq branches en SVG, sans bibliothèque (D2).
5. Comparaison de deux entreprises : radars superposés et tableau des écarts (D2).
6. Historique des évaluations à partir de la variante « override » (D3).
7. Formulaire Expert Override : nouvelle note, justification non vide, nouvelle preuve obligatoire (D3).
8. Enregistrement local dans SQLite et recalcul par le moteur d'Émilie (D3).

**Dépendances.** D1 et D2 : aucune. D3 : le recalcul dépend d'Émilie (C2), la route HTTP de la Tech Lead. Lena et Rhania réutiliseront `stars.ts`.

**Tests.** La fiche de D affiche « suspendu » et la preuve manquante. A et B s'affichent avec le même score et des radars différents. Une révision sans justification ou sans nouvelle preuve est refusée. L'ancienne évaluation reste intacte après une révision.

**Résultats attendus.** Une fiche claire pour chaque entreprise, une comparaison visuelle et un historique des révisions vérifiable.

**Charge indicative.** D1 : 10–14 h · D2 : 12–16 h · D3 : 14–20 h (la plus technique).

**Critères de validation de la PR.** Tests verts. Aucun `null` affiché comme zéro. Radar lisible au clavier et avec une alternative textuelle. Révisions conformes à la règle 7 du contrat. Aucune base SQLite versionnée.

**Avec les données fictives :** D1, D2 et l'historique de D3. **Avec les données réelles :** uniquement la vérification finale. Le formulaire fonctionne avec le moteur d'Émilie, réel ou fictif.

---

## 7. Dépendances entre fonctionnalités

```mermaid
flowchart LR
  S[Socle commun fusionné] --> A1[A1 Routes et styles]
  A1 --> A2[A2 Dashboard]
  A1 --> B3[B3 Research]
  A1 --> D1[D1 Fiches et étoiles]
  A1 --> C3[C3 Méthodologie]
  C1[C1 Barèmes] --> B1[B1 Collecte]
  C1 --> C2[C2 Moteur de scoring]
  B1 --> B2[B2 Import réel]
  C2 --> C3
  C2 --> D3[D3 Expert Override]
  D1 --> D2[D2 Radar et comparaison]
  D1 --> A2
  B2 --> A3[A3 Intégration et déploiement]
  A2 --> A3
  B3 --> A3
  C3 --> A3
  D2 --> A3
  D3 --> A3
```

Lecture simple : une flèche signifie « a besoin de ». Les dépendances « douces » ne bloquent pas, car un remplaçant provisoire suffit :

| Besoin | Remplaçant provisoire en attendant |
|---|---|
| Étoiles de Clara pour A2 et B3 | Afficher le nombre d'étoiles en texte (« 4/5 ») |
| Moteur d'Émilie pour D3 | Utiliser les scores de la variante `override` |
| Données réelles pour A2, B3, D1 | Utiliser le jeu fictif |
| Barèmes définitifs pour B1 | Liste d'indicateurs provisoire de C1 |

---

## 8. Ordre de développement et planning

Planning indicatif sur quatre semaines après la fusion du socle commun, avant la soutenance de janvier. Les semaines comptent en semaines de travail : à adapter aux vacances de chacune.

### Catégories de tâches

| Catégorie | Tâches | Peut commencer |
|---|---|---|
| Indépendantes | A1, C1, D1 (contenu dans son dossier), structure du registre de B1 | Tout de suite |
| Avec données fictives | A2, B3, C2, C3, D1, D2, historique de D3 | Dès A1 fusionnée |
| Dépendantes de la méthodologie | Collecte de B1, passage indicateurs → étoiles de C2, alertes de A2 | Après P2 |
| Dépendantes des données réelles | B2, vérification de A2, scores réels | Après P3 |
| Intégration finale | A3, recette collective, déploiement | Après P4 |

### Calendrier

| Semaine | Rhania | Lena | Émilie | Clara |
|---|---|---|---|---|
| 1 | **A1** (en priorité, 2–3 jours) puis début A2 | B1 : liste des entreprises, registre des sources | **C1** : indicateurs et preuves obligatoires | D1 : fiche et étoiles (dans son dossier) |
| 2 | A2 avec les données fictives | B1 : collecte · B3 : recherche et filtres | C2 : calcul et suspension | D1 terminé · D2 : radar |
| 3 | A2 alertes · relectures | B2 : import et contrôles | C2 terminé · C3 : sensibilité | D2 comparaison · D3 : historique et formulaire |
| 4 | **A3** : intégration et déploiement | B2 terminé · corrections | C3 page Méthodologie | D3 : SQLite et recalcul |

### Points de synchronisation

| Point | Moment | Contenu | Qui |
|---|---|---|---|
| **P0** | Avant la semaine 1 | Socle commun fusionné dans `main` (étape 5.7), branches créées, décisions de la section 12 | Toutes |
| **P1** | Milieu de semaine 1 | A1 fusionnée : chacune met sa branche à jour et vérifie sa page vide | Rhania → toutes |
| **P2** | Fin de semaine 1 | Liste provisoire des indicateurs et preuves obligatoires (C1) | Émilie → Lena |
| **P3** | Fin de semaine 2 | Format d'import validé, signature de `stars.ts` figée, entrées et sorties du moteur figées | Lena, Émilie, Clara |
| **P4** | Fin de semaine 3 | Gel des fonctionnalités : uniquement des corrections ensuite | Toutes |
| **P5** | Semaine 4 | Recette collective sur la démo publiée et répétition de la soutenance | Toutes |

---

## 9. Les douze fiches de tâches (futures Issues)

> **A1 à D3 sont des identifiants internes.** GitHub attribuera ses propres numéros (#…) à la création. Elles seront créées plus tard, avec le skill `github-issues`, dans **rhaniayahi-cyber/atelier-equipe-IAM**. Chaque fiche suit le modèle `besoin.md` du dépôt.

### A1 — Architecture, navigation et identité visuelle

- **Responsable** : Rhania · **Branche** : `feature/dashboard`
- **Statut** : **Terminée** — PR #5 (et #13 pour l'identité visuelle)
- **Description** : Toutes les membres ont besoin d'une page accessible par le menu pour travailler sans toucher au routeur. Résultat attendu : un menu Dashboard, Research, Méthodologie, une route de fiche et de comparaison, chacune avec une page vide « en construction » et sa feuille de style.
- **Checklist**
  - [ ] Routes `#dashboard`, `#companies`, `#company/ID`, `#compare`, `#compare/ID/ID`, `#methodology`, avec `#investment` et `#research` du kit conservées
  - [ ] Une fonction d'affichage provisoire par domaine dans le dossier de chacune
  - [ ] Fichiers `dashboard.css`, `research.css`, `analysis.css`, `methodology.css`
  - [ ] Couleurs et typographie communes dans `style.css`
  - [ ] Bandeau « Simulation » et message d'erreur avec bouton « Réessayer » dans `shared/ui.ts`
  - [ ] Investment et Research du kit toujours accessibles
- **Dépendances** : socle commun fusionné.
- **Fichiers** : `frontend/index.html`, `main.ts`, `router.ts`, `routes.ts`, `style.css`, `shared/ui.ts`, nouveaux modules vides et CSS par domaine, `test/test_routes.py`, `test/routes.mjs`, `.gitignore`.
- **Critères d'acceptation** : chaque route s'affiche, le titre de l'onglet change, le menu indique la page courante, `npm test` et `npm run build` réussissent, chaque membre a confirmé sa page.

### A2 — Dashboard et indicateurs du portefeuille

- **Responsable** : Rhania · **Branche** : `feature/dashboard`
- **Statut** : **Terminée** — PR #15, puis #18, #22 et #26
- **Description** : Le gérant veut voir d'un coup d'œil la composition du portefeuille et la qualité de sa couverture DigitalLens. Exemple : « Satellite 17 % (cible 45 %), 3 entreprises évaluées sur 4, 1 suspendue ».
- **Checklist**
  - [ ] Tableau des positions : entreprise, poche, poids, rang momentum, score, statut
  - [ ] Répartition réelle par poche et écart aux cibles 45 / 45 / 10, sans renormalisation
  - [ ] Couverture : évaluées, suspendues, en attente, sans évaluation
  - [ ] Alertes de cohérence thématique (seuils validés avec Émilie)
  - [ ] Calculs isolés dans `metrics.ts` et testés
- **Dépendances** : A1 · D1 (étoiles, provisoirement en texte) · C1 (seuils d'alerte) · B2 (vérification réelle).
- **Fichiers** : `frontend/dashboard/dashboard.ts`, `metrics.ts`, `dashboard.css`, `test/test_dashboard.py`, `test/dashboard.mjs`.
- **Critères d'acceptation** : sur le jeu fictif, total 26 %, Startup 0 %, DEMO_D signalée suspendue, rangs momentum affichés « — ». Tests verts.

### A3 — Intégration générale et préparation du déploiement

- **Responsable** : Rhania · **Branche** : `feature/dashboard`
- **Statut** : **Terminée** — intégration au fil des PR, déploiement GitHub Pages, README réécrit (`docs/readme-and-cleanup`)
- **Description** : L'équipe doit présenter une démo publique cohérente et un parcours local complet pour la soutenance.
- **Checklist**
  - [ ] Fusion des PR dans l'ordre et mise à jour des branches
  - [ ] Parcours complet vérifié : dashboard → research → fiche → comparaison → méthodologie
  - [ ] Choix des données publiées (fictives ou réelles publiables) appliqué à l'export
  - [ ] Mention claire du mode lecture seule sur GitHub Pages (Expert Override local seulement)
  - [ ] Activation de GitHub Pages et vérification du lien public
  - [ ] README mis à jour avec le démarrage et la démo
- **Dépendances** : A2, B2, B3, C3, D2, D3.
- **Fichiers** : `README.md`, `backend/__main__.py`, `backend/server.py`, `docs/`.
- **Critères d'acceptation** : `main` passe `npm test` et `npm run build`, la démo publiée s'ouvre et affiche les données attendues, toute l'équipe a fait la recette.

### B1 — Collecte et documentation des preuves financières

- **Responsable** : Émilie (prévu : Lena) · **Branche** : `feature/data`
- **Statut** : **Terminée** — PR #8, #10 et #23 (Émilie), complétée par #27
- **Description** : Chaque note doit être justifiée par une source vérifiable. Exemple : « Rapport annuel 2025, p. 42, publié le 2026-03-15, collecté le 2026-12-20 : part du chiffre d'affaires liée aux réseaux ».
- **Checklist**
  - [ ] Liste des entreprises du portefeuille réel et identifiants `issuerId` stables
  - [ ] Liste des documents à collecter par entreprise
  - [ ] Registre des sources dans `data/digitallens/real/README.md`
  - [ ] Collecte des indicateurs de la liste C1, avec unité et période
  - [ ] Vérification des droits de publication de chaque source
- **Dépendances** : C1 (liste provisoire suffisante pour commencer) · export des positions réelles (Rhania).
- **Fichiers** : `data/digitallens/real/`, `data/local/`.
- **Critères d'acceptation** : chaque indicateur a une preuve avec document, page, date et justification, les manques sont listés explicitement, rien de restreint n'est versionné.

### B2 — Importation et validation des données réelles

- **Responsable** : Émilie (prévu : Lena) · **Branche** : `feature/data`
- **Statut** : **Terminée** — PR #8 (Émilie), export ajouté en #18
- **Description** : Transformer la collecte en un `DigitalLensSnapshot` conforme et contrôlé, que toutes les pages pourront lire par les mêmes fonctions.
- **Checklist**
  - [ ] Format d'import décrit et validé avec Émilie et Rhania
  - [ ] `backend/importer.py` qui lit, contrôle et produit le jeu réel
  - [ ] Rapport des données manquantes par entreprise et pilier
  - [ ] Règles 1 et 2 du contrat vérifiées
  - [ ] Route ou export ajouté avec la Tech Lead
- **Dépendances** : B1 · C2 (format d'entrée du moteur) · Tech Lead (route, contrat).
- **Fichiers** : `backend/importer.py`, `test/test_import.py`, `data/digitallens/real/`.
- **Critères d'acceptation** : un import correct passe, des cas erronés sont refusés avec un message clair, `simulated` vaut `false` pour les données réelles, tests verts.

### B3 — Research, recherche et filtres

- **Responsable** : Émilie (prévu : Lena) · **Branche** : `feature/data`
- **Statut** : **Terminée** — PR #12 (Émilie)
- **Description** : Un analyste veut retrouver rapidement une entreprise et ses indicateurs. Exemple : filtrer « Satellite » et « score suspendu » renvoie DEMO_D.
- **Checklist**
  - [ ] Liste des entreprises DigitalLens avec score et statut
  - [ ] Recherche par nom, ticker et activité
  - [ ] Filtres par poche, pilier, statut et disponibilité des données
  - [ ] Lien vers la fiche entreprise de Clara
  - [ ] Mention « Simulation » si nécessaire
- **Dépendances** : A1 · D1 (lien et étoiles, provisoirement en texte).
- **Fichiers** : `frontend/research/companies.ts`, `filters.ts`, `research.css`.
- **Critères d'acceptation** : les filtres donnent les bons résultats sur le jeu fictif, la recherche ne tient pas compte des majuscules, une liste vide affiche « aucun résultat ».

### C1 — Barèmes et méthodologie des cinq piliers

- **Responsable** : Clara (prévu : Émilie) · **Branche** : `feature/scoring`
- **Statut** : **Terminée** — PR #9 et #16 (Clara)
- **Description** : L'équipe et le jury doivent comprendre comment une entreprise obtient 1 à 5 étoiles sur chaque pilier, et pourquoi l'exposition thématique pèse 35 %.
- **Checklist**
  - [ ] Indicateurs par pilier avec unité et période
  - [ ] Preuves obligatoires par pilier
  - [ ] Seuils de 1 à 5 étoiles dans `config/scoring-scales.json`
  - [ ] Justification des poids officiels dans `docs/methodology.md`
  - [ ] Convention de couverture documentaire proposée (règle 6 du contrat)
  - [ ] Liste provisoire transmise à Lena dès la fin de semaine 1
- **Dépendances** : aucune.
- **Fichiers** : `docs/methodology.md`, `config/scoring-scales.json`.
- **Critères d'acceptation** : relue et validée par l'équipe, chaque seuil a une unité, aucun poids recopié hors de `config/pillar-weights.json`.

### C2 — Moteur de scoring Python et tests

- **Responsable** : Clara (prévu : Émilie) · **Branche** : `feature/scoring`
- **Statut** : **Terminée** — PR #20 (Clara), branché sur le portefeuille en #22
- **Description** : Calculer automatiquement et de façon reproductible les étoiles, contributions et scores à partir des indicateurs et des preuves.
- **Checklist**
  - [ ] Contribution = poids × étoiles / 5, somme sans arrondi intermédiaire
  - [ ] Suspension `missingEvidence` et statut `pending`
  - [ ] Calcul de `coveragePct`
  - [ ] Passage indicateurs → étoiles selon `scoring-scales.json`
  - [ ] Fonction de recalcul utilisable après une révision (pour Clara)
  - [ ] Tests reproduisant A 80, B 80, C 73, D suspendu
- **Dépendances** : C1.
- **Fichiers** : `backend/scoring.py`, `test/test_scoring.py`.
- **Critères d'acceptation** : tous les résultats fictifs retrouvés, règles 3 à 5 du contrat testées, les poids sont lus dans la configuration.

### C3 — Sensibilité des pondérations et page Méthodologie

- **Responsable** : Clara (prévu : Émilie) · **Branche** : `feature/scoring`
- **Statut** : **Terminée** — PR #29 (Clara)
- **Description** : Montrer comment le classement évolue si l'on change les poids, sans jamais modifier la méthode officielle. Exemple : THEME fait passer A de 80 à 82.
- **Checklist**
  - [ ] Calcul de scénarios conforme à `SensitivityScenario`
  - [ ] Score de référence suspendu → résultat et écart à `null`
  - [ ] Page Méthodologie : piliers, poids, barèmes, exemples
  - [ ] Curseurs de poids simulés avec contrôle de la somme à 100
  - [ ] Tableau des écarts en points
- **Dépendances** : A1 · C2.
- **Fichiers** : `frontend/methodology/methodology.ts`, `sensitivity.ts`, `methodology.css`, `test/test_scoring.py`.
- **Critères d'acceptation** : THEME et DEF reproduits, la configuration officielle reste inchangée, la page indique clairement qu'il s'agit d'une simulation.

### D1 — Fiches entreprises et étoiles

- **Responsable** : Clara · **Branche** : `feature/analysis`
- **Statut** : **Terminée** — PR #28 (Clara)
- **Description** : Un analyste ouvre une entreprise et comprend sa note et ses sources. Exemple : la fiche de DEMO_D affiche « score suspendu — preuve manquante : dette nette / EBITDA ».
- **Checklist**
  - [ ] Fiche : identité, poche, score, statut, couverture
  - [ ] Composant `stars.ts` réutilisable, avec un état suspendu
  - [ ] Étoiles et justification par pilier
  - [ ] Preuves par pilier avec lien, page et dates
  - [ ] Entreprise inconnue → message et retour
- **Dépendances** : A1.
- **Fichiers** : `frontend/analysis/company.ts`, `stars.ts`, `evidence.ts`, `analysis.css`.
- **Critères d'acceptation** : les quatre fiches fictives s'affichent correctement, aucun `null` affiché comme zéro, étoiles lisibles par un lecteur d'écran.

### D2 — Radar et comparaison interactive

- **Responsable** : Clara · **Branche** : `feature/analysis`
- **Statut** : **En cours** — page Compare (Clara)
- **Description** : Comparer deux profils à score égal. Exemple : A et B ont 80, mais A est plus thématique et B plus solide financièrement.
- **Checklist**
  - [ ] Radar SVG à cinq branches, sans bibliothèque
  - [ ] Pilier suspendu signalé sur le radar
  - [ ] Choix de deux entreprises et radars superposés
  - [ ] Tableau des écarts par pilier en étoiles et en points
  - [ ] Alternative textuelle au graphique
- **Dépendances** : D1.
- **Fichiers** : `frontend/analysis/radar.ts`, `compare.ts`, `analysis.css`.
- **Critères d'acceptation** : la comparaison A/B montre les bons écarts, aucune nouvelle dépendance, le graphique reste lisible en petit écran.

### D3 — Expert Override, historique et persistance

- **Responsable** : Clara · **Branche** : `feature/analysis`
- **Statut** : **Non réalisée, prochaine étape**
- **Description** : Un analyste corrige une note avec une nouvelle preuve, et l'équipe peut retracer chaque décision. Exemple : résilience de A 3 → 4, score 80 → 84, ancienne version conservée.
- **Checklist**
  - [ ] Historique des évaluations (variante `override`)
  - [ ] Formulaire : pilier, nouvelle note, justification obligatoire, nouvelle preuve obligatoire
  - [ ] `backend/overrides.py` avec `sqlite3` de Python, base dans `data/local/`
  - [ ] Recalcul du score par le moteur d'Émilie
  - [ ] Route d'enregistrement ajoutée avec la Tech Lead
  - [ ] Mode lecture seule sur GitHub Pages
- **Dépendances** : D1 · C2 · Tech Lead (route).
- **Fichiers** : `frontend/analysis/override.ts`, `backend/overrides.py`, `test/test_overrides.py`.
- **Critères d'acceptation** : règle 7 du contrat respectée et testée, la révision de A reproduit 80 → 84, une saisie incomplète est refusée, la base n'est pas versionnée.

---

## 10. Procédure GitHub pas à pas

Toutes les commandes se tapent dans le terminal d'Orca, à la racine du projet. Le dépôt de l'équipe est **`rhaniayahi-cyber/atelier-equipe-IAM`**. Le dépôt du professeur (`upstream`) ne reçoit **jamais** nos Issues ni nos PR.

### 10.1 Récupérer le dépôt commun (une seule fois)

```sh
gh auth status                       # suis-je connectée à GitHub ?
gh auth login --web --git-protocol https   # seulement si la commande précédente échoue
gh repo clone rhaniayahi-cyber/atelier-equipe-IAM
cd atelier-equipe-IAM
npm ci                               # installe les outils du projet
```

### 10.2 Vérifier le dépôt distant

```sh
git remote get-url origin
```

Le résultat doit être `https://github.com/rhaniayahi-cyber/atelier-equipe-IAM.git`. Sinon, ne rien envoyer et prévenir Rhania.

### 10.3 Mettre `main` à jour

```sh
git switch main          # aller sur main
git pull origin main     # récupérer la dernière version de l'équipe
```

### 10.4 Créer sa branche (après la fusion du socle commun)

À faire **une seule fois**, quand Rhania annonce que le socle est dans `main` (point P0) :

```sh
git switch main
git pull origin main
git switch -c feature/data           # remplacer par sa propre branche
```

Les jours suivants, on revient simplement dessus avec `git switch feature/data`.

### 10.5 Vérifier ses modifications

```sh
git status               # quels fichiers ont changé ?
git diff                 # quelles lignes exactement ?
```

Vérifier que **seuls des fichiers de son domaine** apparaissent. Un fichier inattendu ? Demander avant de continuer.

### 10.6 Tester son travail

```sh
npm test                 # tests automatiques
npm run build            # vérification des types et compilation
npm run dev              # ouvrir l'adresse affichée et tester à la main
```

### 10.7 Préparer les fichiers concernés

```sh
git add frontend/research/filters.ts frontend/research/research.css
git diff --staged        # relire exactement ce qui sera enregistré
```

Nommer les fichiers un par un. Éviter `git add .`, qui peut embarquer des fichiers involontaires.

### 10.8 Réaliser un commit après relecture

Faire relire le diff par une autre membre (consigne AGENTS.md), puis :

```sh
git commit -m "feat: filter research by pocket and status"
```

Dans Orca, le skill `git-commit` guide ces étapes.

### 10.9 Envoyer sa branche sur GitHub

```sh
git push -u origin feature/data      # la première fois
git push                             # les fois suivantes
```

### 10.10 Ouvrir une Pull Request vers le dépôt de l'équipe

```sh
gh pr create --repo rhaniayahi-cyber/atelier-equipe-IAM \
  --base main --head feature/data \
  --title "[B3] Research, recherche et filtres" \
  --body-file pr.md
```

`--repo` est **obligatoire** : sans lui, GitHub peut proposer le dépôt du professeur. Le fichier `pr.md` (non versionné) suit le modèle : changement, comment vérifier, résultats des tests, `Closes #numéro`. Les tests automatiques se lancent alors sur GitHub.

### 10.11 Récupérer les modifications des autres membres

Après chaque fusion annoncée dans `main` :

```sh
git switch feature/data
git fetch origin                     # télécharger sans rien modifier
git merge origin/main                # intégrer main dans sa branche
npm test
```

### 10.12 Gérer un conflit avec l'aide de la Tech Lead

Si `git merge` affiche `CONFLICT` :

1. **Ne pas paniquer, rien n'est perdu.** `git status` liste les fichiers en conflit.
2. Dans chaque fichier, Git a placé des repères :

   ```text
   <<<<<<< HEAD
   votre version
   =======
   la version de main
   >>>>>>> origin/main
   ```

3. Si le fichier est dans **votre dossier**, garder la bonne version, supprimer les repères, puis :

   ```sh
   git add chemin/du/fichier
   git commit                         # termine la fusion
   npm test
   ```

4. Si le fichier est **commun** (🔴 dans la matrice) ou en cas de doute : annuler et appeler Rhania.

   ```sh
   git merge --abort                  # revient exactement à l'état d'avant
   ```

Ne jamais utiliser `git push --force` ni supprimer une branche sans accord de la Tech Lead.

---

## 11. Étapes de validation

| Niveau | Quand | Qui | Vérification |
|---|---|---|---|
| 1. Auto-contrôle | Avant chaque commit | La développeuse | `git diff`, `npm test`, `npm run build`, test manuel |
| 2. Relecture croisée | Avant la PR | Une autre membre | Lecture du diff, test du parcours décrit dans la PR |
| 3. Contrôle automatique | À l'ouverture de la PR | GitHub Actions (`check.yml`) | `npm ci`, `npm test`, `npm run build` |
| 4. Validation Tech Lead | Avant fusion | Rhania | Respect de la matrice, du contrat et de la séparation avec le backtest |
| 5. Fusion | Après validation | Rhania | Fusion dans `main`, annonce à l'équipe |
| 6. Recette collective | Point P5 | Toutes | Démo publiée et parcours local complets |

### Checklist commune de PR

- [ ] La PR correspond à une seule fiche (A1 à D3) et la référence
- [ ] Seuls les fichiers prévus sont modifiés, ou la coordination est indiquée
- [ ] `npm test` et `npm run build` réussissent
- [ ] Les calculs ajoutés ont des tests
- [ ] Provenance, unités et mention « Simulation » affichées
- [ ] Aucun `null` transformé en zéro
- [ ] Aucune donnée restreinte, aucun secret, aucune nouvelle dépendance non validée
- [ ] Aucun lien vers la sélection, le momentum ou le backtest
- [ ] Une autre membre a relu et testé

### Instructions de démarrage

1. Lire ce document, puis le [contrat](data-contract.md), le [guide d'accès](data-access.md) et le [jeu fictif](../data/digitallens/demo/README.md).
2. Récupérer le dépôt et installer le projet (section 10.1).
3. Lancer `npm run dev`, ouvrir l'adresse affichée, puis `api/digitallens.json` pour voir les données fictives.
4. Lancer `npm test` : tous les tests doivent réussir avant de commencer.
5. Après P0, créer sa branche (section 10.4) et ouvrir sa première fiche de tâche.
6. Commencer par ce qui ne dépend de personne (voir le [planning](#8-ordre-de-développement-et-planning)).

---

## 12. Décisions à valider par l'équipe

| # | Décision | Proposition | Qui décide |
|---|---|---|---|
| 1 | Attribution nominative des rôles | Celle de la section 2 | Toutes |
| 2 | Une branche par personne et une PR par fiche | Oui, avec mise à jour depuis `main` après chaque fusion | Toutes |
| 3 | Pages du kit (Investment, Research) | Conservées. DigitalLens ajoute ses pages. Research évolue vers les entreprises DigitalLens (B3) | Rhania, Lena |
| 4 | Langue de l'interface | Le kit est en anglais. Choisir une seule langue pour toutes les pages | Toutes |
| 5 | Données publiées sur GitHub Pages | Jeu fictif par défaut. Données réelles seulement si les sources sont publiques et les droits vérifiés | Toutes |
| 6 | Source des positions réelles, poches et rang momentum | Export en lecture seule du portefeuille fourni par Rhania, importé par B2 | Rhania, Lena |
| 7 | Liste des indicateurs et preuves obligatoires | Proposée par Émilie en C1 (P2) | Émilie, Lena |
| 8 | Convention de couverture documentaire | Celle du contrat (règle 6), à confirmer en C1 | Émilie |
| 9 | Seuils des alertes de cohérence thématique | Exposition thématique ≤ 2 étoiles, score suspendu ou couverture < 100 % | Rhania, Émilie |
| 10 | Identifiant `author` dans les preuves et révisions | Un pseudonyme court par membre, sans adresse électronique | Toutes |
| 11 | Format d'import (CSV ou JSON) | CSV en snake_case, converti selon le contrat | Lena, Émilie, Rhania |
| 12 | Expert Override en ligne | Local uniquement. Lecture seule sur Pages | Toutes |
| 13 | Rythme des points d'équipe | Un point court par semaine, plus les points P0 à P5 | Toutes |
