# Export du backtest pour DigitalLens (page « Backtest », lecture seule)

Source : résultats validés par Lena le 14/12/2026 (backtest du fonds Électrification et IA, version officielle avec couverture A+B). Aucun calcul nouveau : ces fichiers ne font que remettre en forme les résultats validés. Script : exporter_digitallens.py (code du backtest).

Conventions communes
- Monnaie : euros, sans couverture de change. Rendements nets de frais (1 % par an et 15 points de base par transaction).
- Période : fin décembre 2014 (base 100) à fin novembre 2026, données mensuelles (143 mois).
- Nombres en décimales : 0.156 = 15,6 %. Point décimal, séparateur virgule, dates au format AAAA-MM.
- Colonnes : fund = fonds officiel (avec couverture A+B) ; fund_unhedged = même fonds sans couverture ; msci_world = MSCI World net en euros (mesuré par l'ETF iShares IWDA) ; nasdaq100_eur = Nasdaq-100 en euros.
- Performances simulées d'un fonds fictif ; elles ne préjugent pas des performances futures.

Fichiers
| Fichier | Contenu | Colonnes |
|---|---|---|
| nav_monthly.csv | Valeur liquidative base 100 fin 2014 | month, fund, fund_unhedged, msci_world |
| key_metrics.csv | Indicateurs sur toute la période | metric (months, annualized_return, annualized_volatility, max_drawdown, sharpe_estr, tracking_error, information_ratio, annualized_excess_return), fund, fund_unhedged, msci_world |
| period_returns.csv | Rendements 1 an, 3 ans, 5 ans, depuis l'origine, 2026 | period, fund, fund_unhedged, msci_world |
| calendar_returns.csv | Rendements par année civile (2026 : jusqu'à fin novembre) | year, fund, fund_unhedged, msci_world |
| drawdown_monthly.csv | Baisse depuis le plus haut précédent, chaque mois (0 = au plus haut) | month, fund, fund_unhedged, msci_world |
| hedge_monthly.csv | Montant couvert par les futures Nasdaq-100, en part de l'actif (0 = pas de couverture) | month, hedge_notional_pct_nav |
| pocket_weights_2026-11.csv | Poids des poches Core, Satellite, Startup au 30/11/2026 | pocket, weight |
| country_weights_2026-11.csv | Poids par pays au 30/11/2026 (code pays de la société) | country, weight |
| positions_2026-11.csv | Les 179 lignes au 30/11/2026, triées par poids | id, isin, company, pocket, country, weight |
| stress_tests.csv | Pertes sur trois épisodes passés | episode, fund, fund_unhedged, msci_world, nasdaq100_eur |
| stress_hypothetical.csv | Choc hypothétique de -40 % sur le Nasdaq-100, expositions du 30/11/2026 | scenario, fund, fund_unhedged |

Remarques
- Sharpe calculé avec le taux sans risque €STR (EONIA avant 2019).
- Les poids par poche ne sont disponibles qu'au 30/11/2026 ; les cibles sont 45/45/10, la poche Startup a été vide de 2019 à 2022.
- Les identifiants (id) sont internes au projet et liés à l'ETF source : IXN = Core, GRID = Satellite, STA = Startup. Une société présente dans deux ETF a deux id (par exemple Arista : STA-001 et IXN-022) ; si elle change de poche, son id change. Pour relier les sociétés entre fichiers, utiliser l'ISIN (colonne isin, tel que publié par l'ETF source ; renseigné pour les 179 lignes).
