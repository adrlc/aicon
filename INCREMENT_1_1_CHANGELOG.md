# AICON Circle Workspace — Increment 1.1

## Scope
This is a focused patch on top of Increment 1.0. Existing AICON routing, Circle Workspace, editor modes, form fields, local draft storage, slide workspace, slide preview, and add-slide/content-block controls are preserved.

## Changes
- Pareto level cards use a two-column layout only on very wide screens, avoiding cramped cards at medium widths.
- Each Pareto level has an editable analysis title (retained from Increment 1.0), with a more explicit hierarchy.
- Levels 2+ can be removed with a dedicated action; rows and title fields at that level and below are removed together, and selected-parent state is cleared accordingly.
- Step 1 validation checks parent-child subtotal consistency and unit consistency. Mismatches are warnings only; data is never silently changed.
- Pareto guidance clarifies that cumulative percentage is calculated within the displayed level and that subtotal mismatches are not auto-corrected.
- Clean, restrained slide preview and existing slide add/select/edit controls are unchanged.

## Verification
- ZIP archive integrity checked after packaging.
- `RisalahTab.tsx` passed TypeScript transpilation syntax diagnostics (0 syntax diagnostics).
- Full dependency installation timed out in this environment, so a full Vite build, type-check, and browser interaction test could not be run.

## Known scope limits
This increment is not a claim of full functional parity with the standalone Gemini prototype. The existing AICON component structure and storage model remain in place to avoid replacing the app shell or duplicating routes. Server-side storage, uploads, immutable submissions, real approval workflow, and audit/version history remain outside this patch.
