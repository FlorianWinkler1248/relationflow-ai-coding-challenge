## What changed?

The defect was in `lib/citations.ts`: `resolveCitations` ignored the viewer
context and turned every resolvable evidence reference into a visible
citation. The fix enforces the full visibility policy in the resolver. The
display components were not changed — they already render only what the
resolver returns.

**`lib/citations.ts`**

- `canViewSource` — completed with region and required-group checks, and
  restructured so each rule is an independent gate. Previously the
  internal-visibility branch returned early; region and group checks now apply
  to internal sources as well.
- `canUseEvidence` — now also rejects evidence outside its validity window via
  the new `isEvidenceCurrent` helper, and takes the answer's `asOf` date.
  Stale, future-dated, and expired evidence is excluded.
- `applyRedactions` (new helper) — replaces a redaction's text unless the
  viewer belongs to one of its cleared groups.
- `resolveCitations` — resolves evidence by exact id, preserves the answer's
  evidence order, groups visible evidence by source id (not by title, since
  two distinct sources share a title), numbers citations by first-visible
  order, and counts every unavailable reference without exposing its metadata.

**`vitest.config.ts`**

- The test path alias now resolves via `fileURLToPath` instead of
  `URL.pathname`, so the suite loads on directories whose path contains spaces.

**`test/citations-policy.test.ts`** (new)

- 18 unit tests: one per exclusion category (workspace, status, region,
  required group, internal visibility, stale, validity window, missing id) and
  for redaction with and without the viewer's cleared group.

## What did you test?

- `npm test` — 24 tests pass: the 6 supplied candidate-facing tests and the 18
  new ones.
- `npm run typecheck` (`tsc --noEmit`) — no errors.
- `npm run build` — the production build succeeds.
- `npm run dev` — all three conversations were verified against the rendered
  output: only viewer-safe evidence is shown, the restricted phrase is
  redacted, the unavailable count is correct, the empty states are correct,
  and no excluded source's title, excerpt, owner, or workspace appears in the
  page.

## Session log

- [x] `SESSION.md` is completed.

## Final commit SHA

`ec8ff547b765ac93b455bfd720612008216347a9`

This is the local solution commit. Confirm or replace it with the final commit
SHA after pushing to the private candidate repository.
