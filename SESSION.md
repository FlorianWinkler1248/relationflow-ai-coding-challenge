## AI tools used

Claude Code (Anthropic) — used as an agentic assistant for repository
analysis, implementation, test authoring, and verification.

## Prompts and instructions

The assistant worked through a fixed, phase-gated process, with review and
approval required between phases:

1. Clone the challenge repository and analyse it in full.
2. Produce a written implementation plan and present it for review before
   writing any code.
3. A follow-up instruction asked for a second, deeper review of the plan,
   focused specifically on edge cases and pitfalls, before approval.
4. On approval, implement the plan.
5. Complete `SUBMISSION.md` and `SESSION.md`.

Standing instructions throughout: keep the fix small and focused, maintain
professional code quality, and keep the working tree clean.

## AI outputs accepted

- The analysis locating the defect: `resolveCitations` in `lib/citations.ts`
  ignored the viewer context (`void context`) and turned every resolvable
  evidence reference into a visible citation.
- The implementation plan: enforce the full visibility policy in the resolver
  and leave the display components unchanged.
- The deeper edge-case findings, in particular: the unavailable count is per
  evidence reference, not per distinct source; `canViewSource` returned early
  for internal sources, which would let them bypass later gates; two distinct
  sources share a title, so grouping must use the source id; the validity
  check must compare `validFrom`/`validUntil` against the answer's `asOf`,
  not the evidence `updatedAt`.
- The implementation of `lib/citations.ts`: completed `canViewSource` and
  `canUseEvidence`, added `isEvidenceCurrent` and the redaction helper, and
  made `resolveCitations` enforce the policy.
- The new test file `test/citations-policy.test.ts` (18 tests).
- A one-line fix in `vitest.config.ts` (`fileURLToPath` for the path alias) so
  the test suite resolves on a directory path containing spaces.

## Manual work

- Defined the phase-gated process and reviewed the plan and the deeper
  edge-case analysis at each gate.
- Required the second, deeper pitfalls review before approving implementation.
- Reviewed the final diff, the test run, and the build output.

## Discarded AI output

No assistant output was rejected outright. Two approaches were considered and
deliberately not adopted, since the brief warns against unproven extra policy:

- Treating a source's `classification: "sensitive"` as an exclusion rule — it
  is not in the specified exclusion list, and every sensitive source in the
  fixtures is already excluded by other rules.
- Re-ordering evidence by `confidence` — the retrieval layer already ranks
  evidence, and the answer's evidence order must be preserved.

## Notes

No secrets, access tokens, credentials, or personal data are included in this
submission.
