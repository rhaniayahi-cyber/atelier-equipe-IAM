"""Contrat JSON DigitalLens. Voir docs/data-contract.md."""

from typing import Literal, Optional, TypedDict, Union

Pillar = Literal["thematicExposure", "digitalMaturity", "innovation", "financialStrength", "resilience"]

Pocket = Literal["core", "satellite", "startup"]

Stars = Literal[1, 2, 3, 4, 5]

Availability = Literal["available", "missing", "notApplicable"]

EvaluationStatus = Literal["evaluated", "missingEvidence", "pending"]

# Origine d'une preuve, lue dans son sourceType (règle 9 de docs/data-contract.md).
EvidenceOrigin = Literal["real", "dataset", "simulated"]
SIMULATED_SOURCE = "simulated"  # valeur tirée pour la démonstration, justification « [simulated] »
DATASET_SOURCE = "dataset"  # valeur reprise d'un jeu de données, justification « [reported] »


class Company(TypedDict):
    issuerId: str
    name: str
    ticker: Optional[str]
    isin: Optional[str]
    country: Optional[str]
    sector: Optional[str]
    currency: Optional[str]
    description: Optional[str]


class PortfolioPosition(TypedDict):
    """Unique par (issuerId, portfolioDate, pocket) : une entreprise peut figurer dans deux poches."""
    issuerId: str
    pocket: Optional[Pocket]
    portfolioDate: str
    weightPct: Optional[float]
    momentumRank: Optional[int]
    inPortfolio: bool
    eligible: Optional[bool]
    simulated: bool


class Indicator(TypedDict):
    indicatorId: str
    issuerId: str
    pillar: Pillar
    metric: str
    value: Optional[Union[float, str]]
    unit: str
    period: Optional[str]
    evidenceIds: list[str]
    availability: Availability


class Evidence(TypedDict):
    """sourceType porte l'origine : « simulated », « dataset », sinon un document réel (annualReport…)."""
    evidenceId: str
    issuerId: str
    pillar: Pillar
    indicatorId: Optional[str]
    documentName: str
    sourceType: str
    url: Optional[str]
    page: Optional[int]
    publishedOn: Optional[str]
    collectedOn: str
    justification: str
    author: str


class PillarScore(TypedDict):
    initialStars: Optional[Stars]
    effectiveStars: Optional[Stars]
    weightPct: float
    contributionPoints: Optional[float]
    justification: str
    evidenceIds: list[str]
    status: EvaluationStatus
    overrideId: Optional[str]


class PillarScores(TypedDict):
    thematicExposure: PillarScore
    digitalMaturity: PillarScore
    innovation: PillarScore
    financialStrength: PillarScore
    resilience: PillarScore


class CompanyScore(TypedDict):
    evaluationId: str
    issuerId: str
    evaluatedAt: str
    pillars: PillarScores
    globalScore: Optional[float]
    coveragePct: Optional[float]
    status: EvaluationStatus


class ExpertOverride(TypedDict):
    overrideId: str
    issuerId: str
    pillar: Pillar
    previousEvaluationId: str
    newEvaluationId: str
    previousStars: Optional[Stars]
    newStars: Stars
    justification: str
    newEvidenceId: str
    author: str
    createdAt: str
    previousGlobalScore: Optional[float]
    newGlobalScore: Optional[float]


class SensitivityResult(TypedDict):
    evaluationId: str
    simulatedScore: Optional[float]
    deltaPoints: Optional[float]


class PillarWeights(TypedDict):
    thematicExposure: float
    digitalMaturity: float
    innovation: float
    financialStrength: float
    resilience: float


class SensitivityScenario(TypedDict):
    scenarioId: str
    name: str
    weightsPct: PillarWeights
    results: list[SensitivityResult]


class DigitalLensSnapshot(TypedDict):
    """simulated = false est admis pour un jeu mixte si chaque preuve indique son origine (règle 9)."""
    simulated: bool
    companies: list[Company]
    positions: list[PortfolioPosition]
    indicators: list[Indicator]
    evidence: list[Evidence]
    scores: list[CompanyScore]
    overrides: list[ExpertOverride]
    scenarios: list[SensitivityScenario]


# Agent Macro, score IA et rendement attendu (docs/ai-and-return.md). Fichiers séparés du snapshot.
DataOrigin = Literal["real", "simulated"]
Quadrant = Literal["opportunity", "pricedIn", "bubbleRisk", "outsideTheme"]


class MacroRate(TypedDict):
    seriesKey: str
    name: str
    valuePct: float
    observedOn: str
    url: str


class MacroSnapshot(TypedDict):
    """Taux de la BCE enregistrés par backend/macro.py. rates vide : taux indisponible, jamais 0."""
    source: str
    retrievedAt: Optional[str]
    riskFreeSeries: str
    rates: list[MacroRate]
    simulated: bool


class AiScoreWeights(TypedDict):
    """Poids des trois composantes du score IA, somme 100."""
    adoption: float
    discourse: float
    researchAndDevelopment: float


class AiModel(TypedDict):
    aiScoreWeights: AiScoreWeights
    discourseCapPer10kWords: float
    rdCapPct: float
    minAdoptionAnswers: int
    minComponents: int
    aiPremiumPct: float
    aiPremiumVariantsPct: list[float]
    quadrantScore: float
    quadrantFactor: float
    basket: list[str]
    riskFreeSeries: str


class ReturnScenario(TypedDict):
    premiumPct: float
    expectedReturnPct: Optional[float]


class AiProfile(TypedDict):
    issuerId: str
    aiScore: Optional[float]
    aiScoreComponents: int
    aiScorePartial: bool
    aiScoreOrigin: Optional[DataOrigin]
    aiScoreEvidenceIds: list[str]
    aiScoreJustification: str
    aiFactor: Optional[float]
    aiFactorOrigin: Optional[DataOrigin]
    expectedReturnPct: Optional[float]
    expectedReturnOrigin: Optional[DataOrigin]
    returnScenarios: list[ReturnScenario]
    quadrant: Optional[Quadrant]


class AiSnapshot(TypedDict):
    """Jeu mixte : simulated = false, l'origine est portée par chaque valeur (aiScoreOrigin…)."""
    simulated: bool
    model: AiModel
    riskFree: Optional[MacroRate]
    profiles: list[AiProfile]


# Agent News et journal des agents (docs/agents.md). Fichiers séparés du snapshot.
NewsFeed = Literal["rss", "universe"]
AgentId = Literal["macro", "ai", "news"]
AgentMode = Literal["live", "simulation"]
RunStatus = Literal["ok", "failed"]


class NewsSource(TypedDict):
    feed: NewsFeed
    name: str
    url: str


class NewsItem(TypedDict):
    """Titre, date, source et lien seulement : jamais le texte de l'article."""
    issuerId: str
    title: str
    publishedAt: str
    source: str
    url: str
    feed: NewsFeed


class NewsSnapshot(TypedDict):
    retrievedAt: Optional[str]
    sources: list[NewsSource]
    items: list[NewsItem]
    simulated: bool


class AgentReport(TypedDict):
    """Rapport d'une exécution d'agent : écrit par l'agent lui-même, dans data/digitallens/agents/."""
    agentId: AgentId
    name: str
    mode: AgentMode
    ranAt: str
    status: RunStatus
    sources: list[str]
    results: int
    resultLabel: str
    feeds: list[str]
    message: str


class AgentJournal(TypedDict):
    reports: list[AgentReport]

def evidence_origin(evidence: Evidence) -> EvidenceOrigin:
    """Origine d'une preuve : simulée, valeur d'un jeu de données, ou document réel de l'entreprise."""
    if evidence["sourceType"] == SIMULATED_SOURCE:
        return "simulated"
    return "dataset" if evidence["sourceType"] == DATASET_SOURCE else "real"
