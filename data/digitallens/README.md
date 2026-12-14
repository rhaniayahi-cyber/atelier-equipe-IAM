# Données DigitalLens

| Fichier | Contenu |
| --- | --- |
| [companies.csv](companies.csv) | Émetteurs suivis : `issuer_id,name,isin,sector,country` |
| [indicators.csv](indicators.csv) | Une ligne par indicateur et par émetteur : `issuer_id,indicator,value,unit,period,source` |
| [evidence.csv](evidence.csv) | Les extraits qui justifient un indicateur : `issuer_id,indicator,excerpt,page,source_url,published_at` |

Les fichiers sont en CSV UTF-8. Joignez-les sur `issuer_id`, qui doit exister dans [universe.csv](../research/universe.csv). `indicator` relie une preuve à une ligne de `indicators.csv`. Une ventilation utilise un suffixe, par exemple `revenue_by_region.north_america`.

Une cellule vide signifie que la donnée est manquante. Elle n’est jamais lue comme 0. `unit` indique l’unité de `value`, `source` sa provenance. `value` s’écrit avec un point décimal et sans séparateur de milliers. Le validateur garde `value` en texte : une borne comme `<10%` est acceptée telle quelle, avec `unit` à `upper bound`. `page` est le numéro imprimé dans le document. `published_at` suit le format ISO 8601.

Sources :

- `companies.csv` reprend les champs de `universe.csv` (Financial Modeling Prep).
- SU.PA : Document d’enregistrement universel 2025 de Schneider Electric (version anglaise), exercice 2025, déposé auprès de l’AMF le 27 mars 2026. Le PDF reste dans `data/local/`. Seules les valeurs écrites telles quelles dans le document sont reprises, sans calcul. `thematic_revenue_share` est une approximation : la part du segment Energy Management, qui inclut aussi les bâtiments et le résidentiel. Le chiffre de 30 % pour Data Center & Networks (p. 12) est une part des commandes, pas du chiffre d’affaires, et n’est donc pas repris. `top_customer_share` vaut `<10%` : le document n’indique qu’un plafond (p. 505). Le ROIC et le ratio dette nette / EBITDA ne figurent pas dans le document. `rd_to_revenue` est calculé sur une base cash (p. 23). Les preuves renvoient au document publié sur https://www.se.com/ww/en/download/document/2025-URD/.
- PRY.MI : indicateurs et preuves à renseigner.

`python3 -m backend.digitallens` signale les lignes en double, les cellules vides et les émetteurs absents de l’univers.
