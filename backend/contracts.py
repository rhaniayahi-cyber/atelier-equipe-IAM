"""Contrat JSON DigitalLens. Voir docs/data-contract.md."""

from typing import Literal, Optional, TypedDict, Union

Pillar = Literal["thematicExposure", "digitalMaturity", "innovation", "financialStrength", "resilience"]

Pocket = Literal["core", "satellite", "startup"]

Stars = Literal[1, 2, 3, 4, 5]

Availability = Literal["available", "missing", "notApplicable"]

EvaluationStatus = Literal["evaluated", "missingEvidence", "pending"]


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
    simulated: bool
    companies: list[Company]
    positions: list[PortfolioPosition]
    indicators: list[Indicator]
    evidence: list[Evidence]
    scores: list[CompanyScore]
    overrides: list[ExpertOverride]
    scenarios: list[SensitivityScenario]
