# DigitalLens — Échantillon entièrement fictif

Les deux JSON sont des [DigitalLensSnapshot](../../../docs/data-contract.md) autonomes. Charger un seul fichier à la fois dans les tests. Aucun appel réseau, aucune donnée fournisseur, aucune attribution réelle. Conserver la mention « Simulation » à l’écran. Ne jamais utiliser ces exemples pour le backtest ou la sélection.

## Jeu principal

[snapshot.json](snapshot.json) contient quatre positions au 30 juin 2026, 36 observations de 2025, 35 fiches simulées, quatre évaluations et deux scénarios. Les poids fictifs de 7, 6, 9 et 4 % représentent un extrait de 26 %. Ne pas le renormaliser. Il ne contient aucune Startup et ne reproduit pas les cibles du fonds. Rang momentum et admissibilité sont inconnus.

Les étoiles suivent l’ordre exposition, digitalisation, innovation, finance, résilience. Les notes sont imposées pour les tests. Aucun barème ne se déduit des observations.

| Entreprise | Poche | Étoiles | Référence /100 | Thématique /100 (écart en points) | Défensif /100 (écart en points) |
|---|---|---|---:|---:|---:|
| DEMO_A | Satellite | 5 / 3 / 4 / 4 / 3 | 80 | 82 (+2) | 78 (−2) |
| DEMO_B | Satellite | 4 / 4 / 3 / 5 / 4 | 80 | 80 (0) | 80 (0) |
| DEMO_C | Core | 3 / 5 / 4 / 3 / 4 | 73 | 72 (−1) | 74 (+1) |
| DEMO_D | Satellite | 5 / 3 / 4 / null / 3 | null | null | null |

Les poids figés dans les évaluations proviennent de [la configuration commune](../../../config/pillar-weights.json). Contribution en points = poids en % × étoiles / 5. THEME déplace 5 points de résilience vers l’exposition, DEF fait l’inverse. Les écarts de D restent null.

Convention de démonstration pour la couverture documentaire — une fiche obligatoire par observation, soit neuf par entreprise. D conserve la marge mais manque de preuve sur la dette nette / EBITDA. Sa couverture vaut 8/9, soit 88,89 % arrondis à deux décimales. Les autres ont 100 %. Une preuve complémentaire de révision ne change pas le dénominateur.

## Variante de révision

[override.json](override.json) reprend uniquement A pour limiter la duplication. Il conserve son évaluation initiale complète et ajoute une preuve de qualification d’un fournisseur de secours, une décision et une seconde évaluation. La résilience passe de 3 à 4 étoiles, sa contribution de 12 à 16 points et le total de 80 à 84. Suivre previousEvaluationId et newEvaluationId pour comparer les versions. Ne pas additionner les deux scores ni fusionner les fichiers.

## Travail en parallèle

- Dashboard — joindre positions et entreprises par issuerId, afficher une couverture partielle et un score suspendu.
- Data — tester la recherche par activité et vérifier les liens réciproques entre indicateurs et preuves.
- Scoring — comparer les contributions et les résultats des deux scénarios aux valeurs ci-dessus.
- Analysis — comparer A et B à score égal, afficher le manque de preuve de D et parcourir la révision de A.

Depuis la racine, lancer `npm test` pour contrôler les fichiers. Le test d’intégrité fixe les empreintes des fichiers du professeur à leur état initial dans cet atelier. Réexaminer ces empreintes seulement si le jeu pédagogique de référence change volontairement.
