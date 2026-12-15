# Correspondance des positions du backtest

`issuer-map.csv` relie un identifiant du backtest (`backtest_id`, colonne `id` de `data/backtest/positions_2026-11.csv`) à l'identifiant DigitalLens (`issuer_id`) d'une entreprise de `data/research/universe.csv` ou de `data/digitallens/real/companies.csv`. Les positions absentes de la table gardent leur `backtest_id` comme identifiant.

| Colonne | Sens |
| --- | --- |
| backtest_id, backtest_name | Ligne du backtest, nom tel qu'exporté |
| issuer_id, issuer_name | Entreprise reliée et son nom dans la source |
| match | `exact` : même nom (sans ponctuation ni forme juridique) et même pays ; `manual` : rapprochement fait à la main |
| checked_by | `auto: name and country` pour `exact`, sinon la personne qui a relu, ou `pending-review` |

La table a été générée une fois puis relue ; l'import ne fait aucun rapprochement automatique. Les tests (`test/test_portfolio.py`) contrôlent chaque ligne : entreprise existante, noms identiques aux sources, pays identique sauf exception documentée (STMicroelectronics : NL dans le backtest, CH dans l'univers), et les pièges connus (GRID-322 Quanta Services = PWR, IXN-152 Quanta Computer n'est pas PWR).

À relire (`pending-review`) : SU.PA, TRN.MI, EDP.LS, STMPA.PA (deux positions, Core et Satellite) et PWR. Un ISIN dans l'export du backtest rendrait la correspondance exacte.
