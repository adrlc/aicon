# Increment 1.0 — Pareto Card Responsive Refinement

## Scope
Changes are limited to the Step 1 Pareto analysis card in `src/components/circle/RisalahTab.tsx`. The existing Circle Workspace shell, navigation, other Risalah steps, draft persistence, and surrounding visual system are preserved.

## Changes
- Pareto level cards are responsive on narrow screens; category names no longer compete for width with value, unit, cumulative percentage, and delete controls.
- Added an editable **Judul analisis Pareto** field for every level, e.g. `Pareto Level 1: Jenis Defect` or `Breakdown Level 2: Area / Part`. Titles are stored in the existing browser draft state.
- Kept the prototype-inspired hierarchy: select a category in one level to identify the parent used by the next level.
- Pareto rows are displayed from highest to lowest numeric value, and cumulative percentage follows that display order.
- Period and data source remain editable and wrap into a responsive two-column layout on larger cards / one column on narrow views.
- KPI and all other sections are unchanged in this increment.

## Limitations
- Parent-child links still use category names rather than stable row IDs; duplicate category names can be ambiguous.
- Subtotal mismatch warnings and server-side persistence are not added in this increment. Drafts remain in browser `localStorage`.
- A full dependency install/build was not run in this environment.
