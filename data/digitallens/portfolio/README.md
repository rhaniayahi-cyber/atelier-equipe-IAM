# Identifiants des positions du backtest

`backend/portfolio.py` donne à chaque ligne de `data/backtest/positions_2026-11.csv` un identifiant DigitalLens stable, à partir de sa colonne `isin`. Les `id` du backtest (`IXN-…`, `GRID-…`, `STA-…`) ne servent plus de clé : ils dépendent de l'ETF source et changent quand une entreprise change de poche.

1. L'ISIN figure dans `data/research/universe.csv` : on prend son ticker (`issuer_id`, par exemple `SU.PA`). 20 lignes.
2. Sinon, une exception de `issuer-map.csv` (ci-dessous). 2 lignes.
3. Sinon, l'ISIN lui-même (par exemple `KYG9830T1067` pour Xiaomi). 157 lignes.

`issuer-map.csv` ne contient que les exceptions relues à la main, dont l'ISIN n'est pas dans l'univers :

| Colonne | Sens |
| --- | --- |
| backtest_id, isin, backtest_name | Ligne du backtest, telle qu'exportée (la clé est l'ISIN) |
| issuer_id, issuer_name | Entreprise reliée, dans `universe.csv` ou `data/digitallens/real/companies.csv` |
| match, reason | Toujours `manual` et `ISIN not in universe` |
| checked_by | La personne qui a relu, sinon `pending-review` |

- `GRID-322` Quanta Services (`US74762E1029`) = `PWR`, entreprise collectée dans `data/digitallens/real/`. Piège : Quanta Computer (`TW0002382009`, Taïwan) est une autre entreprise et garde son ISIN.
- `GRID-343` STMicroelectronics, ligne Satellite publiée avec l'ISIN de l'action cotée aux États-Unis (`US8610121027`) = `STMPA.PA`, comme la ligne Core (`NL0000226223`, présent dans l'univers). L'entreprise a donc deux positions, Core et Satellite.

L'import refuse une exception dont l'ISIN est absent des positions, déjà dans l'univers, ou relié deux fois. Les tests (`test/test_portfolio.py`) contrôlent les trois règles et les pièges connus.
