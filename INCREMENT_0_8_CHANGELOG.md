# Increment 0.8 — Risalah QCC Step 1 usability refinement

## Scope
This is an incremental update on top of Increment 0.7. The existing AICON app structure, routes, Circle Workspace, visual style, local draft storage, and workspace modes are preserved.

## Changes
- Replaced the single free-text KPI inputs in Step 1 with a structured multi-row KPI table.
- Added columns for focus flag, KPI name, target, actual, unit, KPI direction, period, and data source.
- Renamed the generic add-row action to **Tambah KPI** for the KPI table.
- Reworked Pareto input into a structured table with level and parent-category fields so users can record hierarchical breakdowns.
- Added basic validation for KPI names, multiple focus KPIs, Pareto numeric values, level values, parent-category presence, missing parent references, units, and comparable units.
- Kept Pareto breakdown data as structured rows rather than an unstructured multiline note.

## Explicit limitations
- Pareto levels are recorded using level/parent fields; this increment does not yet render an interactive nested tree or a true Pareto chart.
- Pareto percentages are not calculated separately per parent hierarchy.
- KPI achievement percentages are not automatically calculated; the direction field is captured to support a later correctly defined formula.
- Data persistence remains browser localStorage, not a shared server database.
- File uploads, server sync, submission versioning, review workflow, and approval workflow remain unimplemented.

## Verification
- Confirmed the source archive has the expected project-root `package.json` and `src/components/circle/RisalahTab.tsx`.
- Source-level checks only; dependency installation/build/type-check were not run in this environment. Do not treat this as a successful production build verification.
