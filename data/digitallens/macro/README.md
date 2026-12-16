# Taux de la BCE (agent Macro)

`ecb-rates.json` est écrit par `python3 -m backend.macro --update` (Internet nécessaire), jamais à la main.

| Série | Clé | Usage |
| --- | --- | --- |
| Euro short-term rate (€STR) | `EST.B.EU000A2X2A25.WT` | Taux sans risque du rendement attendu |
| Facilité de dépôt de la BCE | `FM.D.U2.EUR.4F.KR.DFR.LEV` | Affichée à côté |

- Valeurs en % par an, dernière observation publiée ; `observedOn` est la date de l'observation, `retrievedAt` l'instant de la collecte (UTC).
- Source : ECB Data Portal (Banque centrale européenne), `https://data-api.ecb.europa.eu/`. Données publiques, réutilisables en citant la source.
- Si la mise à jour échoue (pas d'Internet, réponse invalide), ce fichier n'est pas modifié.
- Le site publié lit ce fichier ; `npm test` et `npm run build` n'appellent jamais la BCE.

Méthode : [docs/ai-and-return.md](../../../docs/ai-and-return.md).
