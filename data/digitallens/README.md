# Données DigitalLens

| Fichier | Contenu |
| --- | --- |
| [companies.csv](companies.csv) | Émetteurs suivis : `issuer_id,name,isin,sector,country` |
| [indicators.csv](indicators.csv) | Une ligne par indicateur et par émetteur : `issuer_id,indicator,value,unit,period,source` |
| [evidence.csv](evidence.csv) | Les extraits qui justifient un indicateur : `issuer_id,indicator,excerpt,source_url,published_at` |

Les fichiers sont en CSV UTF-8. Joignez-les sur `issuer_id`, qui doit exister dans [universe.csv](../research/universe.csv). `indicator` relie une preuve à une ligne de `indicators.csv`.

Une cellule vide signifie que la donnée est manquante. Elle n’est jamais lue comme 0. `unit` indique l’unité de `value`, `source` sa provenance. `published_at` suit le format ISO 8601.

Le fichier `companies.csv` reprend les champs de `universe.csv` (source : Financial Modeling Prep). Les indicateurs et les preuves de SU.PA et PRY.MI restent à renseigner.

`python3 -m backend.digitallens` signale les lignes en double, les cellules vides et les émetteurs absents de l’univers.
