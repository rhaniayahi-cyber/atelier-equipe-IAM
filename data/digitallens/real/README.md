# DigitalLens — Données réelles

Trois tables CSV UTF-8 au format du [contrat](../../../docs/data-contract.md), en snake_case : `issuer_id` correspond à `issuerId`.

| Fichier | Entité | Contenu |
| --- | --- | --- |
| [companies.csv](companies.csv) | Company | SU.PA, PRY.MI et PWR |
| [indicators.csv](indicators.csv) | Indicator | 34 observations de l’exercice 2025 |
| [evidence.csv](evidence.csv) | Evidence | 27 preuves, une par observation disponible |

Ces données sont réelles et attestées. Ne pas les mélanger avec la [démonstration fictive](../demo/README.md) : un lot mixte devrait être signalé comme simulé.

## Conventions

- Identifiants : `IND_SU_001`, `IND_PRY_001`, `IND_PWR_001`… pour les observations, `EV_SU_001`… pour les preuves. Ils ne sont jamais réattribués.
- `evidence_ids` est un tableau JSON dans la cellule. Chaque preuve renvoie à la même entreprise, au même pilier et à son observation (`indicator_id`).
- `period` vaut `2025` pour l’exercice clos le 31 décembre 2025.
- Valeur manquante : `value` vide, `availability` = `missing`, `evidence_ids` = `[]`. Jamais 0.
- `value` est un nombre avec un point décimal, sans séparateur de milliers. Seule exception : `<10%` (plafond) avec `unit` = `text`.
- Les montants restent dans la devise du document, en millions (`EUR million`, `USD million`), sans conversion de devise.
- `justification` commence par le type de valeur, puis reprend la citation et la page, ou la section pour le 10-K :
  - `[reported]` : valeur écrite telle quelle dans le document.
  - `[proxy]` : mesure voisine, dont l’écart est décrit.
  - `[calculated]` : calcul fait à partir de chiffres du document, avec la formule.
  - `[upperBound]` : le document ne donne qu’un plafond.
- `page` est le numéro imprimé dans le document. Le 10-K n’est pas paginé : `page` est vide et la justification indique l’Item et la section.

## Registre des sources

| Émetteur | Document | URL | Publication | Collecte | Droits de publication |
| --- | --- | --- | --- | --- | --- |
| SU.PA | Schneider Electric – 2025 Universal Registration Document (version anglaise) | https://www.se.com/ww/en/download/document/2025-URD/ | 2026-03-27, dépôt auprès de l’AMF | 2026-12-14 | Document public de l’émetteur. Le dépôt publie le lien et de courtes citations, pas le PDF (conservé hors dépôt dans `data/local/`). Droits de reproduction à confirmer avec l’équipe. |
| PRY.MI | Prysmian – Integrated Annual Report 2025 | https://www.prysmian.com/sites/www.prysmian.com/files/media/documents/PRYSMIAN_2025%20-INTEGRATED%20ANNUAL%20REPORT_0.pdf | 2026-03-11, date des rapports des commissaires aux comptes (le rapport n’indique pas de date de publication) | 2026-12-14 | Document public de l’émetteur. Même pratique : lien et courtes citations, PDF conservé dans `data/local/`. Droits de reproduction à confirmer avec l’équipe. |
| PWR | Quanta Services – Form 10-K for the fiscal year ended December 31, 2025 | https://www.sec.gov/ix?doc=/Archives/edgar/data/1050915/000105091526000006/pwr-20251231.htm | 2026-02-19, date de dépôt sur EDGAR | 2026-12-14 | Dépôt public auprès de la SEC. Même pratique : lien et courtes citations, copie HTML conservée dans `data/local/`. |

Les fiches entreprise de SU.PA et PRY.MI reprennent `name`, `isin`, `sector` et `country` de [universe.csv](../../research/universe.csv) (Financial Modeling Prep) ; `ticker` reprend le symbole de cette source. Pour PWR, le nom, le ticker et le pays viennent de la page de couverture du 10-K (NYSE, siège à Houston). Le 10-K ne donne pas d’ISIN : `isin` reste vide. `sector` et `description` restent vides pour les trois émetteurs faute de source retenue.

## Choix à connaître

- SU.PA :
  - `thematic_revenue_share` (83 %) est un proxy : la part du segment Energy Management, qui inclut aussi les bâtiments et le résidentiel.
  - Le chiffre de 30 % pour Data Center & Networks (p. 12) est une part des commandes, pas du chiffre d’affaires. Il n’est pas repris.
  - `rd_to_revenue` est calculé par l’émetteur sur une base cash (p. 23).
  - Les régions sont ventilées selon le marché du client.
- PRY.MI :
  - `thematic_revenue_share` (91,8 %) est calculé à partir des revenus par segment de la p. 13 : (Transmission 3 262 + Power Grid 3 811 + Electrification 10 959) / 19 650.
  - `operating_margin` est une marge d’EBITDA ajusté, pas d’EBITA.
  - `net_debt_to_ebitda` suit la définition des contrats de crédit.
  - `free_cash_flow` est le flux levered du tableau des flux (773). Le rapport cite aussi 1 171 M€ hors éléments non ordinaires.
  - Les régions dépendent du siège de la société qui facture, pas du client.
- PWR :
  - `thematic_revenue_share` (80,8 %) est un proxy : la part du segment Electric, qui inclut aussi les télécommunications et la fibre.
  - `operating_margin` est la marge opérationnelle GAAP, non ajustée.
  - `free_cash_flow` est calculé : flux de trésorerie opérationnel 2 229 970 − dépenses d’investissement 609 154 (milliers de USD). Les produits de cession ne sont pas déduits.
  - `net_debt_to_ebitda` est calculé : (763 898 + 5 231 008 − 439 508) / 2 560 056. La dette est à sa valeur au bilan et l’EBITDA est celui du MD&A, non ajusté.
  - Les régions sont ventilées selon le lieu du chantier, converties de milliers en millions de USD. Arrondie, leur somme fait 28 479,8 pour un total de 28 479,7.
  - `us_revenue_share` (93,0 %) est donné tel quel dans la Note 4.

## Valeurs manquantes

Ces observations ont `value` vide et `availability` = `missing`, car le document ne les donne pas :

| Émetteur | Indicateur | Mesure | Pourquoi |
| --- | --- | --- | --- |
| SU.PA | IND_SU_002 | roic | Absent de l’URD. |
| SU.PA | IND_SU_004 | net_debt_to_ebitda | Ni ratio ni EBITDA dans l’URD. La dette nette (13 721 M€, p. 23) seule ne suffit pas. |
| PRY.MI | IND_PRY_002 | roic | Seulement le ROCE 2024 (16 %) et une cible pour 2028 (p. 12). |
| PRY.MI | IND_PRY_006 | rd_to_revenue | Aucun ratio. La p. 418 donne 59 M€ pour l’IT et la R&D ensemble, en part des investissements. |
| PRY.MI | IND_PRY_007 | top_customer_share | Non mentionné, même sous forme de plafond. |
| PWR | IND_PWR_005 | roic | Absent du 10-K. |
| PWR | IND_PWR_006 | rd_to_revenue | Absent du 10-K. |
