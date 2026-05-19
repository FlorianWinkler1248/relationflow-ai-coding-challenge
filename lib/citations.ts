import type {
  Answer,
  EvidenceChunk,
  EvidenceConfidence,
  EvidenceRedaction,
  Source,
  ViewerContext
} from "@/data/types";

export type ResolvedEvidence = {
  id: string;
  excerpt: string;
  updatedAt: string;
  confidence: EvidenceConfidence;
};

export type ResolvedCitation = {
  id: string;
  sourceId: string;
  title: string;
  ownerTeam: string;
  updatedAt: string;
  citationNumber: number;
  evidence: ResolvedEvidence[];
};

export type CitationResolution = {
  citations: ResolvedCitation[];
  unavailableCount: number;
  evidenceToCitationNumber: Record<string, number>;
};

function isRegionVisible(source: Source, context: ViewerContext): boolean {
  return source.region === "global" || source.region === context.region;
}

function hasRequiredGroups(source: Source, context: ViewerContext): boolean {
  return source.requiredGroups.every((group) => context.groups.includes(group));
}

export function canViewSource(source: Source, context: ViewerContext): boolean {
  // Each rule is an independent gate. The region and group checks must run
  // before the internal-visibility result is returned, otherwise internal
  // sources would bypass them.
  if (source.workspaceId !== context.workspaceId) {
    return false;
  }

  if (source.status !== "active") {
    return false;
  }

  if (!isRegionVisible(source, context)) {
    return false;
  }

  if (!hasRequiredGroups(source, context)) {
    return false;
  }

  if (source.visibility === "internal") {
    return context.role === "admin" && context.isInternalEmployee;
  }

  return true;
}

// Evidence is in window when the answer's as-of date is on or after validFrom
// and on or before validUntil. The fixtures use ISO YYYY-MM-DD dates, which
// order correctly as plain strings, so no Date parsing (or timezone) is needed.
export function isEvidenceCurrent(evidence: EvidenceChunk, asOf: string): boolean {
  if (asOf < evidence.validFrom) {
    return false;
  }

  if (evidence.validUntil !== undefined && asOf > evidence.validUntil) {
    return false;
  }

  return true;
}

export function canUseEvidence(
  evidence: EvidenceChunk,
  source: Source,
  context: ViewerContext,
  asOf: string
): boolean {
  if (evidence.status !== "verified") {
    return false;
  }

  if (!isEvidenceCurrent(evidence, asOf)) {
    return false;
  }

  return canViewSource(source, context);
}

// A redaction's visibleToGroups is an allow-list: a viewer in any one of those
// groups sees the original text; everyone else sees the replacement.
function applyRedactions(
  excerpt: string,
  redactions: EvidenceRedaction[] | undefined,
  context: ViewerContext
): string {
  if (!redactions) {
    return excerpt;
  }

  return redactions.reduce((text, redaction) => {
    const viewerCleared = redaction.visibleToGroups.some((group) =>
      context.groups.includes(group)
    );

    return viewerCleared ? text : text.split(redaction.text).join(redaction.replacement);
  }, excerpt);
}

export function resolveCitations(
  answer: Answer,
  evidenceChunks: EvidenceChunk[],
  allSources: Source[],
  context: ViewerContext
): CitationResolution {
  const evidenceById = new Map(evidenceChunks.map((evidence) => [evidence.id, evidence]));
  const sourcesById = new Map(allSources.map((source) => [source.id, source]));
  const citationBySourceId = new Map<string, ResolvedCitation>();
  const citations: ResolvedCitation[] = [];
  const evidenceToCitationNumber: Record<string, number> = {};
  let unavailableCount = 0;

  for (const reference of answer.evidence) {
    const evidence = evidenceById.get(reference.evidenceId);
    const source = evidence ? sourcesById.get(evidence.sourceId) : undefined;

    if (!evidence || !source || !canUseEvidence(evidence, source, context, answer.asOf)) {
      // Every reference that does not resolve to visible evidence is counted
      // once — missing ids included — and nothing about it is exposed.
      unavailableCount += 1;
      continue;
    }

    // Group by source id, never by title: distinct sources can share a title.
    // A citation number is assigned when a source first gains visible
    // evidence, so numbering follows first-visible order.
    let citation = citationBySourceId.get(source.id);

    if (!citation) {
      citation = {
        id: source.id,
        sourceId: source.id,
        title: source.title,
        ownerTeam: source.ownerTeam,
        updatedAt: source.updatedAt,
        citationNumber: citations.length + 1,
        evidence: []
      };
      citationBySourceId.set(source.id, citation);
      citations.push(citation);
    }

    citation.evidence.push({
      id: evidence.id,
      excerpt: applyRedactions(evidence.excerpt, evidence.redactions, context),
      updatedAt: evidence.updatedAt,
      confidence: reference.confidence
    });
    evidenceToCitationNumber[evidence.id] = citation.citationNumber;
  }

  return { citations, unavailableCount, evidenceToCitationNumber };
}
