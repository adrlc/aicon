# Increment 0.9 — Step 1 Risalah QCC UI refinement

## Scope
Only the Step 1 form card in `src/components/circle/RisalahTab.tsx` was redesigned. The rest of the Circle Workspace and application UI are intentionally unchanged.

## Changes
- KPI rows now use a compact, horizontally scrollable table with clearer column labels, combined source/period inputs, direction labels that are easier for users to interpret, and a single-choice radio control for the focus KPI.
- Pareto input now uses level cards with selectable parent categories. Child breakdowns are shown in relation to the selected parent instead of asking users to manually reason about a flat table's level and parent columns.
- Each Pareto row keeps value, unit, period, and source inputs; rows can be added at each level and levels can be extended after a parent category is selected.
- Step 1 theme fields, draft autosave behavior, validation area, navigation, preview, and other steps remain in place.

## Notes / limitations
- Draft persistence remains browser localStorage, as in the previous increment.
- Pareto cumulative percentage shown in the card is a simple running percentage over the visible rows' current order, not a fully sorted Pareto chart. Users should confirm comparability of units/metrics.
- Parent-child linking currently uses category names, so duplicate category names within the same hierarchy can be ambiguous. A later data-model improvement should use stable row IDs.
- A full dependency install/build was not completed in this environment. TypeScript parser check passed after the UI edit, but the project type check could not run because `vite/client` types were unavailable without installed dependencies.


## Step 2 — Bagian A (revisi terbatas)
- Alur proses disederhanakan menjadi urutan, nama proses, kondisi/temuan proses, dan penanda titik kritis.
- Kolom input/output, standar/parameter, catatan, serta lokasi terpisah dihapus dari Bagian A agar sesuai konsep alur proses yang disepakati.
- Bagian B Observasi 4M+1E dan bagian lain tidak diubah.
