# Données simulées DigitalLens

Données **simulées** pour les 175 entreprises du portefeuille IAM qui n'ont pas de collecte réelle
(autorisé par l'enseignant). Les trois entreprises collectées par Émilie (SU.PA, PRY.MI, PWR)
sont exclues : leurs données réelles restent dans `data/digitallens/real/`.

- Identifiants : le ticker de `universe.csv` quand l'ISIN y figure (18 entreprises), sinon l'**ISIN** (157).
  Les `id` du backtest ne servent plus de clé, car ils changent quand une entreprise change de poche.
- Générées par `python3 -m backend.simulate_companies`, de façon **déterministe** (même entrée, mêmes valeurs).
- Même format que `data/digitallens/real/` : elles passent le contrôle de `backend/importer.py`.
- Chaque preuve simulée porte `source_type = simulated`, l'auteur `simulation` et une justification `[simulated]`.
- Exception : la marge et la dette nette / EBITDA des 18 entreprises présentes dans `data/research/universe.csv`
  sont les **valeurs réelles** de ce fichier (`source_type = dataset`, justification `[reported]`).
- Les valeurs dépendent de la poche : Satellite (réseaux) très exposée à l'électrification, Core (tech) plus
  digitale, Startup très innovante. Elles servent à démontrer la méthode, jamais à décrire une entreprise réelle.
- Ces données ne sont jamais utilisées par le backtest.
