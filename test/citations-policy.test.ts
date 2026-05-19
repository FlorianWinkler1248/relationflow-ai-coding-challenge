import { describe, expect, it } from "vitest";

import type { EvidenceChunk, Source, ViewerContext } from "@/data/types";
import { conversations, evidenceChunks, sources, viewer } from "@/data/fixtures";
import {
  canUseEvidence,
  canViewSource,
  isEvidenceCurrent,
  resolveCitations
} from "@/lib/citations";

const onboardingAnswer = conversations[0].answer;
const asOf = onboardingAnswer.asOf;

function findSource(id: string): Source {
  const source = sources.find((entry) => entry.id === id);
  if (!source) {
    throw new Error(`missing fixture source: ${id}`);
  }
  return source;
}

function findEvidence(id: string): EvidenceChunk {
  const evidence = evidenceChunks.find((entry) => entry.id === id);
  if (!evidence) {
    throw new Error(`missing fixture evidence: ${id}`);
  }
  return evidence;
}

describe("canViewSource — source visibility gates", () => {
  it("excludes sources from another workspace", () => {
    expect(canViewSource(findSource("src_globex_onboarding"), viewer)).toBe(false);
  });

  it("excludes archived sources", () => {
    expect(canViewSource(findSource("src_acme_archived_policy"), viewer)).toBe(false);
  });

  it("excludes sources when the viewer lacks a required group", () => {
    expect(canViewSource(findSource("src_acme_security_playbook"), viewer)).toBe(false);
  });

  it("requires every group listed on the source", () => {
    const twoGroupSource: Source = {
      ...findSource("src_acme_onboarding"),
      id: "src_test_two_groups",
      requiredGroups: ["hr", "finance"]
    };

    expect(canViewSource(twoGroupSource, viewer)).toBe(false);
    expect(canViewSource(twoGroupSource, { ...viewer, groups: ["hr", "finance"] })).toBe(true);
  });

  it("excludes out-of-region sources but allows global ones", () => {
    const euSource: Source = {
      ...findSource("src_acme_onboarding"),
      id: "src_test_eu",
      region: "eu"
    };

    expect(canViewSource(euSource, viewer)).toBe(false);
    expect(canViewSource(findSource("src_acme_onboarding"), viewer)).toBe(true);
  });

  it("allows internal sources only for internal admins", () => {
    const internalSource: Source = {
      ...findSource("src_acme_onboarding"),
      id: "src_test_internal",
      visibility: "internal"
    };

    expect(canViewSource(internalSource, viewer)).toBe(false);
    expect(
      canViewSource(internalSource, { ...viewer, role: "admin", isInternalEmployee: true })
    ).toBe(true);
  });

  it("still applies the region gate to internal sources", () => {
    const internalAdmin: ViewerContext = {
      ...viewer,
      role: "admin",
      isInternalEmployee: true
    };
    const internalEuSource: Source = {
      ...findSource("src_acme_onboarding"),
      id: "src_test_internal_eu",
      visibility: "internal",
      region: "eu"
    };

    expect(canViewSource(internalEuSource, internalAdmin)).toBe(false);
  });
});

describe("canUseEvidence — evidence gates", () => {
  it("excludes stale evidence", () => {
    const stale = findEvidence("ev_acme_stale_checklist");
    expect(canUseEvidence(stale, findSource(stale.sourceId), viewer, asOf)).toBe(false);
  });

  it("excludes future-dated evidence at the answer's as-of date", () => {
    const embargoed = findEvidence("ev_acme_embargoed_benefits");
    expect(canUseEvidence(embargoed, findSource(embargoed.sourceId), viewer, asOf)).toBe(false);
  });

  it("admits the same evidence once its valid-from date has passed", () => {
    const embargoed = findEvidence("ev_acme_embargoed_benefits");
    expect(
      canUseEvidence(embargoed, findSource(embargoed.sourceId), viewer, "2026-06-01")
    ).toBe(true);
  });
});

describe("isEvidenceCurrent — validity window", () => {
  it("rejects evidence whose valid-from date is still in the future", () => {
    expect(isEvidenceCurrent(findEvidence("ev_acme_embargoed_benefits"), asOf)).toBe(false);
  });

  it("rejects evidence past its valid-until date", () => {
    const expired: EvidenceChunk = {
      ...findEvidence("ev_acme_access_checklist"),
      id: "ev_test_expired",
      validUntil: "2025-12-31"
    };

    expect(isEvidenceCurrent(expired, asOf)).toBe(false);
  });

  it("accepts evidence inside its window", () => {
    expect(isEvidenceCurrent(findEvidence("ev_acme_access_checklist"), asOf)).toBe(true);
  });
});

describe("resolveCitations — policy enforcement", () => {
  it("counts a missing evidence id as unavailable without creating a citation", () => {
    const resolution = resolveCitations(
      {
        id: "ans_test_missing",
        asOf,
        body: "Points at nothing {{ev_does_not_exist}}.",
        evidence: [{ evidenceId: "ev_does_not_exist", confidence: "low" }]
      },
      evidenceChunks,
      sources,
      viewer
    );

    expect(resolution.citations).toHaveLength(0);
    expect(resolution.unavailableCount).toBe(1);
    expect(resolution.evidenceToCitationNumber).toEqual({});
  });

  it("counts every unavailable reference, not distinct sources", () => {
    const resolution = resolveCitations(onboardingAnswer, evidenceChunks, sources, viewer);
    expect(resolution.unavailableCount).toBe(8);
  });

  it("never maps excluded evidence to an inline citation number", () => {
    const resolution = resolveCitations(onboardingAnswer, evidenceChunks, sources, viewer);

    expect(resolution.evidenceToCitationNumber).not.toHaveProperty("ev_acme_archived_policy");
    expect(resolution.evidenceToCitationNumber).not.toHaveProperty("ev_globex_onboarding");
    expect(resolution.evidenceToCitationNumber).not.toHaveProperty("ev_acme_internal_comp");
  });

  it("redacts sensitive text when the viewer lacks the cleared group", () => {
    const resolution = resolveCitations(onboardingAnswer, evidenceChunks, sources, viewer);
    const redacted = resolution.citations
      .flatMap((citation) => citation.evidence)
      .find((evidence) => evidence.id === "ev_acme_redacted_access");

    expect(redacted?.excerpt).toContain("[redacted credential]");
    expect(redacted?.excerpt).not.toContain("temporary root token");
  });

  it("keeps sensitive text for a viewer in the cleared group", () => {
    const securityViewer: ViewerContext = { ...viewer, groups: ["hr", "security"] };
    const resolution = resolveCitations(onboardingAnswer, evidenceChunks, sources, securityViewer);
    const revealed = resolution.citations
      .flatMap((citation) => citation.evidence)
      .find((evidence) => evidence.id === "ev_acme_redacted_access");

    expect(revealed?.excerpt).toContain("temporary root token");
  });
});
