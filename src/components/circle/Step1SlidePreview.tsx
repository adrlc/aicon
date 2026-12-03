import React from 'react';
import {
  TrendingUp, BarChart2, GitBranch, CheckCircle2, AlertCircle,
  FileText, Image as ImageIcon, Video, Layers, ChevronRight,
  ArrowRight, Info, Sparkles, SlidersHorizontal, Table as TableIcon,
  Eye, Check, Target, ArrowUpRight, ArrowDownRight
} from 'lucide-react';

export type Step1TemplateType =
  | 'step1-kpi'
  | 'step1-pareto'
  | 'step1-breakdown-summary'
  | 'step1-selected-branch'
  | 'step1-conclusion'
  | 'step1-kpi-pareto'; // legacy fallback

export interface SlideBlock {
  id: string;
  kind: 'text' | 'table' | 'image' | 'document' | 'data' | 'video';
  title: string;
  body: string;
}

export interface RisalahSlide {
  id: string;
  title: string;
  subtitle?: string;
  isTemplate?: boolean;
  templateType?: Step1TemplateType;
  kpiDisplayMode?: 'auto' | 'chart' | 'cards' | 'table';
  kpiXAxisTitle?: string;
  kpiYAxisTitle?: string;
  showCumulativeCurve?: boolean;
  blocks: SlideBlock[];
}

export type StructuredRow = Record<string, string>;

interface Step1SlidePreviewProps {
  slide: RisalahSlide;
  slideIndex: number;
  totalSlides: number;
  documentTitle: string;
  documentTheme: string;
  circleName?: string;
  kpiRows: StructuredRow[];
  paretoRows: StructuredRow[];
  paretoUnit: string;
  paretoPeriod: string;
  paretoMaxLevel: number;
  selectedParetoParents: Record<number, string>;
  draftConclusion: string;
  draftValues: Record<string, string>;
  getKpiAchievement: (row: StructuredRow) => string;
  getActiveSelectedForLevel: (level: number) => string;
}

/**
 * Computes numeric KPI achievement percentage (%) based on direction
 */
export const computeKpiNumericAchievement = (row: StructuredRow): number | null => {
  if ((row.target ?? '').trim() === '' || (row.actual ?? '').trim() === '') return null;
  const target = Number(row.target);
  const actual = Number(row.actual);
  if (!Number.isFinite(target) || !Number.isFinite(actual) || target <= 0 || actual <= 0) return null;

  const lowerIsBetter = row.direction === 'Semakin rendah semakin baik';
  if (lowerIsBetter) {
    return (target / actual) * 100;
  } else {
    return (actual / target) * 100;
  }
};

/**
 * Checks whether KPI is considered achieved based on target, actual, and direction
 */
export const isKpiAchieved = (row: StructuredRow): boolean | null => {
  if ((row.target ?? '').trim() === '' || (row.actual ?? '').trim() === '') return null;
  const target = Number(row.target);
  const actual = Number(row.actual);
  if (!Number.isFinite(target) || !Number.isFinite(actual)) return null;

  const lowerIsBetter = row.direction === 'Semakin rendah semakin baik';
  return lowerIsBetter ? actual <= target : actual >= target;
};

/**
 * Helper to calculate Pareto items with frequency, share, and cumulative %
 */
export const computeLevelPareto = (rows: StructuredRow[]) => {
  const sorted = [...rows].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
  const total = sorted.reduce((sum, r) => {
    const val = Number(r.value);
    return sum + (Number.isFinite(val) && val >= 0 ? val : 0);
  }, 0);
  let runCum = 0;
  const items = sorted.map(row => {
    const val = Number(row.value);
    const num = Number.isFinite(val) && val >= 0 ? val : 0;
    const share = total > 0 ? (num / total) * 100 : 0;
    runCum += share;
    return {
      row,
      numericValue: num,
      share,
      cumulative: Math.min(100, runCum)
    };
  });
  return { items, total, hasValues: total > 0 };
};

/**
 * Generates dynamic template slides for Step 1
 */
export const getStep1TemplateSlides = (
  kpiRows: StructuredRow[],
  paretoRows: StructuredRow[],
  paretoMaxLevel: number,
  selectedParetoParents: Record<number, string>,
  existingSlides: RisalahSlide[]
): RisalahSlide[] => {
  const hasBreakdownData = paretoMaxLevel >= 2 && paretoRows.some(r => Number(r.level) >= 2 && (r.category ?? '').trim());
  
  const findExisting = (type: Step1TemplateType) => existingSlides.find(s => s.templateType === type);

  const templates: RisalahSlide[] = [];

  // Slide 1: Kinerja Indikator KPI
  const existingKpi = findExisting('step1-kpi');
  templates.push({
    id: existingKpi?.id || 'step1-tmpl-kpi',
    title: existingKpi?.title || 'Menentukan Tema — Kinerja Indikator KPI',
    subtitle: existingKpi?.subtitle || 'Pencapaian Indikator Kinerja Utama (%) Terhadap Target 100%',
    isTemplate: true,
    templateType: 'step1-kpi',
    kpiDisplayMode: existingKpi?.kpiDisplayMode || 'auto',
    blocks: []
  });

  // Slide 2: Pareto Utama (Level 1)
  const existingPareto = findExisting('step1-pareto');
  templates.push({
    id: existingPareto?.id || 'step1-tmpl-pareto',
    title: existingPareto?.title || 'Menentukan Tema — Analisa Pareto Utama (Level 1)',
    subtitle: existingPareto?.subtitle || 'Frekuensi Masalah Prioritas dan Kurva Persentase Kumulatif',
    isTemplate: true,
    templateType: 'step1-pareto',
    showCumulativeCurve: existingPareto?.showCumulativeCurve !== false,
    blocks: []
  });

  // Slide 3: Ringkasan Breakdown Bertingkat (jika ada data breakdown)
  if (hasBreakdownData) {
    const existing2 = findExisting('step1-breakdown-summary');
    templates.push({
      id: existing2?.id || 'step1-tmpl-breakdown-summary',
      title: existing2?.title || 'Ringkasan Breakdown Masalah Bertingkat',
      subtitle: existing2?.subtitle || 'Analisis Grafik Pareto Seluruh Level Breakdown (Level 2 Terdalam)',
      isTemplate: true,
      templateType: 'step1-breakdown-summary',
      showCumulativeCurve: existing2?.showCumulativeCurve !== false,
      blocks: []
    });
  }

  // Slide 4: Pendalaman Cabang Terpilih (jika ada data breakdown)
  if (hasBreakdownData) {
    const existing3 = findExisting('step1-selected-branch');
    templates.push({
      id: existing3?.id || 'step1-tmpl-selected-branch',
      title: existing3?.title || 'Pendalaman Cabang Terpilih (Connected Path)',
      subtitle: existing3?.subtitle || 'Alur Rantai Masalah dari Pareto Level 1 ke Objek Fokus Perbaikan',
      isTemplate: true,
      templateType: 'step1-selected-branch',
      blocks: []
    });
  }

  // Slide 5: Kesimpulan Masalah & Objek Perbaikan
  const existing4 = findExisting('step1-conclusion');
  templates.push({
    id: existing4?.id || 'step1-tmpl-conclusion',
    title: existing4?.title || 'Kesimpulan Masalah & Objek Perbaikan',
    subtitle: existing4?.subtitle || 'Rumusan Tema Masalah Kuantitatif Berdasarkan Analisis Pareto & Breakdown',
    isTemplate: true,
    templateType: 'step1-conclusion',
    blocks: []
  });

  return templates;
};

/**
 * Unified KPI Achievement Percentage (%) Bar Chart
 */
export const KpiAchievementBarChart: React.FC<{
  validKpis: StructuredRow[];
  getKpiAchievement: (row: StructuredRow) => string;
}> = ({ validKpis, getKpiAchievement }) => {
  const kpiData = validKpis.map(kpi => {
    const isFocus = kpi.focus === 'Ya';
    const numAch = computeKpiNumericAchievement(kpi);
    const achieved = isKpiAchieved(kpi);
    const textAch = getKpiAchievement(kpi);

    return {
      kpi,
      isFocus,
      numAch,
      achieved,
      textAch,
      label: kpi.name || 'KPI'
    };
  });

  // Calculate Y axis maximum
  const validAchievements = kpiData.map(d => d.numAch).filter((val): val is number => val !== null && Number.isFinite(val));
  const maxAchievement = validAchievements.length > 0 ? Math.max(...validAchievements, 100) : 100;
  // Ensure target 100% line is comfortably placed below the top padding
  const tickMax = Math.max(120, Math.ceil(maxAchievement * 1.15));

  const svgWidth = 520;
  const svgHeight = 210;
  const paddingLeft = 44;
  const paddingRight = 20;
  const paddingTop = 24;
  const paddingBottom = 46;

  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;

  const getYForPercent = (pct: number) => paddingTop + chartHeight - (pct / tickMax) * chartHeight;

  // 100% target line position
  const y100 = getYForPercent(100);

  const n = kpiData.length;
  const slotWidth = chartWidth / Math.max(n, 1);
  const barWidth = Math.min(Math.max(slotWidth * 0.52, 22), 60);

  const getBarX = (index: number) => paddingLeft + index * slotWidth + (slotWidth - barWidth) / 2;

  // Generate Y-axis grid ticks
  const ticks = [0, 25, 50, 75, 100];
  if (tickMax > 125 && tickMax <= 160) ticks.push(125, 150);
  else if (tickMax > 160) ticks.push(150, Math.round(tickMax));

  return (
    <div className="flex h-full w-full flex-col justify-between min-h-0">
      <div className="flex-1 w-full min-h-0 flex items-center justify-center">
        <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-full overflow-visible select-none">
          {/* Horizontal Grid Lines */}
          {ticks.map(pct => {
            const y = getYForPercent(pct);
            const is100 = pct === 100;
            return (
              <g key={pct}>
                <line
                  x1={paddingLeft}
                  y1={y}
                  x2={svgWidth - paddingRight}
                  y2={y}
                  stroke={is100 ? 'transparent' : '#F1F5F9'}
                  strokeWidth="1"
                />
                <text
                  x={paddingLeft - 6}
                  y={y + 3}
                  fontSize="7.5"
                  fill={is100 ? '#DC2626' : '#94A3B8'}
                  fontWeight={is100 ? 'bold' : '600'}
                  textAnchor="end"
                  fontFamily="sans-serif"
                >
                  {pct}%
                </text>
              </g>
            );
          })}

          {/* 100% Target Red Dashed Line */}
          <line
            x1={paddingLeft}
            y1={y100}
            x2={svgWidth - paddingRight}
            y2={y100}
            stroke="#EF4444"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <text
            x={svgWidth - paddingRight - 4}
            y={y100 - 4}
            fontSize="8"
            fill="#DC2626"
            fontWeight="bold"
            textAnchor="end"
            fontFamily="sans-serif"
          >
            Garis Target 100%
          </text>

          {/* KPI Achievement Bars */}
          {kpiData.map((d, idx) => {
            const x = getBarX(idx);
            const val = d.numAch ?? 0;
            const y = getYForPercent(val);
            const h = Math.max(0, paddingTop + chartHeight - y);

            const isAchieved = val >= 100;
            const barColor = isAchieved ? '#008FA8' : '#E11D48'; // Tosca (#008FA8) if >= 100%, Red (#E11D48) if < 100%

            const rawLabel = d.label;
            const label = rawLabel.length > 14 ? `${rawLabel.slice(0, 13)}…` : rawLabel;

            return (
              <g key={idx}>
                <title>{`${rawLabel}: Target ${d.kpi.target} ${d.kpi.unit}, Aktual ${d.kpi.actual} ${d.kpi.unit} (${d.textAch})`}</title>

                {/* Focus indicator halo */}
                {d.isFocus && (
                  <rect
                    x={x - 2}
                    y={y - 2}
                    width={barWidth + 4}
                    height={h + 2}
                    rx="5"
                    fill="none"
                    stroke="#008FA8"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                )}

                {/* Bar */}
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={h}
                  rx="4"
                  fill={barColor}
                  opacity="0.9"
                  className="transition-all hover:opacity-100"
                />

                {/* Percentage value label on top of bar */}
                <text
                  x={x + barWidth / 2}
                  y={y - 4}
                  fontSize="8.5"
                  fontWeight="800"
                  fill={barColor}
                  textAnchor="middle"
                  fontFamily="sans-serif"
                >
                  {val.toFixed(1)}%
                </text>

                {/* Focus Badge below X axis if focus */}
                {d.isFocus && (
                  <text
                    x={x + barWidth / 2}
                    y={paddingTop + chartHeight + 11}
                    fontSize="6.5"
                    fontWeight="800"
                    fill="#008FA8"
                    textAnchor="middle"
                    fontFamily="sans-serif"
                  >
                    ★ FOKUS
                  </text>
                )}

                {/* KPI Category Name */}
                <text
                  x={x + barWidth / 2}
                  y={paddingTop + chartHeight + (d.isFocus ? 21 : 13)}
                  fontSize="8"
                  fontWeight={d.isFocus ? '800' : '600'}
                  fill="#1E293B"
                  textAnchor="middle"
                  fontFamily="sans-serif"
                >
                  {label}
                </text>

                {/* Target vs Actual brief label */}
                <text
                  x={x + barWidth / 2}
                  y={paddingTop + chartHeight + (d.isFocus ? 30 : 23)}
                  fontSize="6.5"
                  fontWeight="500"
                  fill="#64748B"
                  textAnchor="middle"
                  fontFamily="sans-serif"
                >
                  T: {d.kpi.target} | A: {d.kpi.actual} {d.kpi.unit}
                </text>
              </g>
            );
          })}

          {/* Base X Axis line */}
          <line
            x1={paddingLeft}
            y1={paddingTop + chartHeight}
            x2={svgWidth - paddingRight}
            y2={paddingTop + chartHeight}
            stroke="#CBD5E1"
            strokeWidth="1.2"
          />
        </svg>
      </div>

      {/* Legend */}
      <div className="mt-1 flex items-center justify-center gap-5 text-[clamp(7px,0.7vw,9.5px)] text-[#64748B] shrink-0">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-3.5 rounded-xs bg-[#008FA8]" />
          <span className="font-semibold text-[#006F80]">Pencapaian ≥ 100% (Tercapai)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-3.5 rounded-xs bg-[#E11D48]" />
          <span className="font-semibold text-rose-700">Pencapaian &lt; 100% (Belum Tercapai)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 border-t-2 border-dashed border-[#EF4444]" />
          <span className="font-semibold text-rose-600">Garis Target (100%)</span>
        </div>
      </div>
    </div>
  );
};

/**
 * Slide 1: Kinerja Indikator KPI (Dedicated Slide)
 */
export const Slide1KpiPerformance: React.FC<Step1SlidePreviewProps> = ({
  slide,
  kpiRows,
  getKpiAchievement
}) => {
  const displayMode = slide.kpiDisplayMode || 'auto';
  const validKpis = kpiRows.filter(k => (k.name ?? '').trim());
  const showChart = displayMode === 'chart' || displayMode === 'auto';
  const showCards = displayMode === 'cards';
  const showTable = displayMode === 'table';

  const focusKpi = validKpis.find(k => k.focus === 'Ya');

  return (
    <div className="flex h-full w-full flex-col gap-2 min-h-0">
      {/* Slide Header Info */}
      <div className="flex flex-wrap items-center justify-between border-b border-[#EEF2F6] pb-1.5 shrink-0 gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <TrendingUp className="h-4.5 w-4.5 text-[#008FA8]" />
            <h4 className="text-[clamp(10px,1vw,14px)] font-black text-[#12263A]">
              Grafik Pencapaian Seluruh Indikator KPI (%)
            </h4>
          </div>
          <p className="text-[clamp(7.5px,0.75vw,10px)] text-[#64748B]">
            Perbandingan persentase pencapaian kinerja relatif terhadap garis target 100%
          </p>
        </div>

        <div className="flex items-center gap-2">
          {focusKpi && (
            <div className="rounded-lg bg-[#E8F7F9] border border-[#B8E2E8] px-2.5 py-1 text-right">
              <span className="block text-[7px] uppercase font-bold text-[#006F80]">KPI Fokus Utama</span>
              <span className="text-[clamp(8.5px,0.85vw,11.5px)] font-black text-[#008FA8]">
                {focusKpi.name}
              </span>
            </div>
          )}
          <div className="rounded-lg bg-slate-100 px-2.5 py-1 text-right">
            <span className="block text-[7px] uppercase font-bold text-slate-600">Total Indikator</span>
            <span className="text-[clamp(8.5px,0.85vw,11.5px)] font-black text-[#1E293B]">
              {validKpis.length} KPI
            </span>
          </div>
        </div>
      </div>

      {/* Main Slide Content Area */}
      <div className="flex-1 overflow-y-auto min-h-0 pr-0.5 flex flex-col justify-center">
        {validKpis.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[#DCE5EC] bg-white p-6 text-center">
            <Info className="h-6 w-6 text-[#94A3B8] mb-1.5" />
            <p className="text-[clamp(9px,0.9vw,12px)] font-bold text-[#64748B]">Belum Ada Indikator KPI</p>
            <p className="text-[clamp(7.5px,0.75vw,10px)] text-[#94A3B8]">
              Isi nama KPI, target, aktual, dan satuan pada tabel form Step 1.
            </p>
          </div>
        ) : showCards ? (
          /* Card View */
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {validKpis.map((kpi, idx) => {
              const achieved = isKpiAchieved(kpi);
              const isFocus = kpi.focus === 'Ya';
              return (
                <div
                  key={idx}
                  className={`rounded-xl p-3 border transition ${
                    isFocus
                      ? 'border-[#008FA8] bg-linear-to-r from-[#F0FAFB] to-white shadow-xs'
                      : 'border-[#E2E8F0] bg-white shadow-2xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1 mb-1.5">
                    <div className="flex items-center gap-1 min-w-0">
                      {isFocus && (
                        <span className="rounded bg-[#008FA8] px-1.5 py-0.2 text-[7px] font-bold text-white uppercase shrink-0">
                          Fokus
                        </span>
                      )}
                      <span className="truncate text-[clamp(9px,0.9vw,12px)] font-bold text-[#1E293B]">
                        {kpi.name}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-extrabold uppercase shrink-0 ${
                        achieved === true
                          ? 'bg-emerald-100 text-emerald-800'
                          : achieved === false
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {achieved === true ? '✓ Tercapai' : achieved === false ? '✗ Belum' : '—'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1 pt-1.5 border-t border-[#EEF2F6] text-[clamp(7.5px,0.75vw,10px)]">
                    <div>
                      <span className="block text-[#64748B] text-[7.5px]">Target</span>
                      <span className="font-semibold text-[#334155]">
                        {kpi.target || '—'} {kpi.unit}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#64748B] text-[7.5px]">Aktual</span>
                      <span className="font-semibold text-[#334155]">
                        {kpi.actual || '—'} {kpi.unit}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-[#64748B] text-[7.5px]">Pencapaian</span>
                      <span className="font-bold text-[#008FA8]">{getKpiAchievement(kpi)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : showTable ? (
          /* Table View */
          <div className="overflow-x-auto rounded-xl border border-[#DCE5EC] bg-white">
            <table className="w-full text-left text-[clamp(8px,0.8vw,11px)]">
              <thead className="bg-[#F8FAFC] text-[#475569] font-bold border-b border-[#E2E8F0]">
                <tr>
                  <th className="p-2.5">Indikator KPI</th>
                  <th className="p-2.5 text-center">Arah KPI</th>
                  <th className="p-2.5 text-center">Target</th>
                  <th className="p-2.5 text-center">Aktual</th>
                  <th className="p-2.5 text-center">Satuan</th>
                  <th className="p-2.5 text-center">Pencapaian (%)</th>
                  <th className="p-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {validKpis.map((kpi, idx) => {
                  const achieved = isKpiAchieved(kpi);
                  const isFocus = kpi.focus === 'Ya';
                  return (
                    <tr key={idx} className={isFocus ? 'bg-[#F0FAFB]' : 'hover:bg-[#F8FAFC]'}>
                      <td className="p-2.5 font-bold text-[#1E293B]">
                        <div className="flex items-center gap-1.5">
                          {isFocus && <span className="h-2 w-2 rounded-full bg-[#008FA8] shrink-0" />}
                          <span>{kpi.name}</span>
                        </div>
                      </td>
                      <td className="p-2.5 text-center text-[#64748B] text-[8px]">
                        {kpi.direction || 'Semakin tinggi...'}
                      </td>
                      <td className="p-2.5 text-center font-semibold text-[#334155]">{kpi.target}</td>
                      <td className="p-2.5 text-center font-semibold text-[#334155]">{kpi.actual}</td>
                      <td className="p-2.5 text-center text-[#64748B]">{kpi.unit}</td>
                      <td className="p-2.5 text-center font-black text-[#008FA8]">
                        {getKpiAchievement(kpi)}
                      </td>
                      <td className="p-2.5 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[8px] font-bold ${
                            achieved === true
                              ? 'bg-emerald-100 text-emerald-800'
                              : achieved === false
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {achieved === true ? 'Tercapai' : achieved === false ? 'Belum Tercapai' : '—'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* Main Unified KPI Achievement Bar Chart */
          <KpiAchievementBarChart validKpis={validKpis} getKpiAchievement={getKpiAchievement} />
        )}
      </div>
    </div>
  );
};

/**
 * Clean SVG Combination Bar & Cumulative Polyline Chart for Pareto
 * NO 80% cutoff line! Features category highlighting.
 */
export const ParetoSvgChart: React.FC<{
  items: { row: StructuredRow; numericValue: number; share: number; cumulative: number }[];
  total: number;
  unit: string;
  showCumulativeCurve: boolean;
  selectedCategory?: string;
  height?: number;
}> = ({ items, total, unit, showCumulativeCurve, selectedCategory, height = 210 }) => {
  const svgWidth = 520;
  const svgHeight = height;
  const paddingLeft = 44;
  const paddingRight = 44;
  const paddingTop = 22;
  const paddingBottom = 42;

  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;

  const maxVal = Math.max(...items.map(it => it.numericValue), 1);
  const tickMax = Math.ceil(maxVal * 1.15) || 10;

  const n = items.length;
  const slotWidth = chartWidth / Math.max(n, 1);
  const barWidth = Math.min(Math.max(slotWidth * 0.54, 16), 56);

  const getBarX = (index: number) => paddingLeft + index * slotWidth + (slotWidth - barWidth) / 2;
  const getCenterPointX = (index: number) => paddingLeft + index * slotWidth + slotWidth / 2;
  const getYForVal = (val: number) => paddingTop + chartHeight - (val / tickMax) * chartHeight;
  const getYForPercent = (pct: number) => paddingTop + chartHeight - (pct / 100) * chartHeight;

  // Polyline points
  const points = items.map((it, idx) => `${getCenterPointX(idx)},${getYForPercent(it.cumulative)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-full overflow-visible select-none">
      {/* Background horizontal grid lines (0%, 25%, 50%, 75%, 100%) */}
      {[0, 25, 50, 75, 100].map(pct => {
        const y = getYForPercent(pct);
        return (
          <g key={pct}>
            <line x1={paddingLeft} y1={y} x2={svgWidth - paddingRight} y2={y} stroke="#F1F5F9" strokeWidth="1" />
            {/* Right % label */}
            <text
              x={svgWidth - paddingRight + 5}
              y={y + 3}
              fontSize="7.5"
              fill="#94A3B8"
              fontFamily="sans-serif"
              fontWeight="600"
            >
              {pct}%
            </text>
          </g>
        );
      })}

      {/* Left Frequency Axis Labels */}
      {[0, 0.5, 1].map(ratio => {
        const val = Math.round(tickMax * ratio);
        const y = getYForVal(val);
        return (
          <text
            key={ratio}
            x={paddingLeft - 6}
            y={y + 3}
            fontSize="8"
            fill="#64748B"
            textAnchor="end"
            fontFamily="sans-serif"
            fontWeight="600"
          >
            {val.toLocaleString('id-ID')}
          </text>
        );
      })}

      {/* Bars */}
      {items.map((it, idx) => {
        const x = getBarX(idx);
        const y = getYForVal(it.numericValue);
        const h = Math.max(0, paddingTop + chartHeight - y);

        const isHighlighted = selectedCategory
          ? (it.row.category ?? '').trim().toLowerCase() === selectedCategory.trim().toLowerCase()
          : idx === 0;

        const rawLabel = it.row.category || `Item ${idx + 1}`;
        const label = rawLabel.length > 13 ? `${rawLabel.slice(0, 12)}…` : rawLabel;

        return (
          <g key={it.row.id || idx}>
            <title>{`${rawLabel}: ${it.numericValue.toLocaleString('id-ID')} ${unit} (${it.share.toFixed(1)}%)`}</title>
            {/* Bar */}
            <rect
              x={x}
              y={y}
              width={barWidth}
              height={h}
              rx="4"
              fill={isHighlighted ? '#008FA8' : '#38BDF8'}
              opacity={isHighlighted ? 1 : 0.85}
              className="transition-all hover:opacity-100"
            />

            {/* Value on top of bar */}
            <text
              x={x + barWidth / 2}
              y={y - 4}
              fontSize="8.5"
              fontWeight="bold"
              fill={isHighlighted ? '#006F80' : '#12263A'}
              textAnchor="middle"
              fontFamily="sans-serif"
            >
              {it.numericValue.toLocaleString('id-ID')}
            </text>

            {/* Category label below X axis */}
            <text
              x={x + barWidth / 2}
              y={paddingTop + chartHeight + 13}
              fontSize="8"
              fontWeight={isHighlighted ? '800' : '600'}
              fill={isHighlighted ? '#008FA8' : '#1E293B'}
              textAnchor="middle"
              fontFamily="sans-serif"
            >
              {label}
            </text>
            <text
              x={x + barWidth / 2}
              y={paddingTop + chartHeight + 23}
              fontSize="7"
              fontWeight="500"
              fill="#64748B"
              textAnchor="middle"
              fontFamily="sans-serif"
            >
              {it.share.toFixed(1)}%
            </text>
          </g>
        );
      })}

      {/* Cumulative line & markers */}
      {showCumulativeCurve && (
        <>
          <polyline
            fill="none"
            stroke="#F59E0B"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={points}
          />
          {items.map((it, idx) => {
            const cx = getCenterPointX(idx);
            const cy = getYForPercent(it.cumulative);
            return (
              <g key={`pt-${idx}`}>
                <circle cx={cx} cy={cy} r="3.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.5" />
                <text
                  x={cx}
                  y={cy - 5}
                  fontSize="7"
                  fontWeight="bold"
                  fill="#D97706"
                  textAnchor="middle"
                  fontFamily="sans-serif"
                >
                  {it.cumulative.toFixed(0)}%
                </text>
              </g>
            );
          })}
        </>
      )}

      {/* Base X Axis line */}
      <line
        x1={paddingLeft}
        y1={paddingTop + chartHeight}
        x2={svgWidth - paddingRight}
        y2={paddingTop + chartHeight}
        stroke="#CBD5E1"
        strokeWidth="1.2"
      />
    </svg>
  );
};

/**
 * Slide 2: Pareto Utama (Level 1 Dedicated Slide)
 */
export const Slide2ParetoMain: React.FC<Step1SlidePreviewProps> = ({
  slide,
  paretoRows,
  paretoUnit,
  paretoPeriod,
  draftValues,
  getActiveSelectedForLevel
}) => {
  const showCurve = slide.showCumulativeCurve !== false;

  const lvl1Rows = paretoRows.filter(r => (Number(r.level) || 1) === 1 && (r.category ?? '').trim());
  const { items: paretoItems, total: paretoTotal } = computeLevelPareto(lvl1Rows);

  const paretoTitle = draftValues?.paretoTitle1 || 'Pareto Masalah Level 1';
  const selectedCat = getActiveSelectedForLevel(1) || paretoItems[0]?.row.category;

  return (
    <div className="flex h-full w-full flex-col justify-between gap-2 min-h-0">
      {/* Header Info */}
      <div className="flex flex-wrap items-center justify-between border-b border-[#EEF2F6] pb-2 gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <BarChart2 className="h-4.5 w-4.5 text-[#008FA8]" />
            <h4 className="text-[clamp(10px,1vw,14px)] font-black text-[#12263A]">{paretoTitle}</h4>
          </div>
          <p className="text-[clamp(7.5px,0.75vw,10px)] text-[#64748B]">
            Periode: <strong className="text-[#334155]">{paretoPeriod || 'Belum diisi'}</strong> · Satuan:{' '}
            <strong className="text-[#334155]">{paretoUnit || 'pcs'}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedCat && (
            <div className="rounded-lg bg-[#E8F7F9] border border-[#B8E2E8] px-2.5 py-1 text-right">
              <span className="block text-[7px] uppercase font-bold text-[#006F80]">Kategori Prioritas (Highlight)</span>
              <span className="text-[clamp(8.5px,0.85vw,11.5px)] font-black text-[#008FA8]">
                {selectedCat}
              </span>
            </div>
          )}
          <div className="rounded-lg bg-slate-100 border border-slate-200 px-3 py-1 text-right">
            <span className="block text-[7.5px] uppercase font-bold text-slate-600">Total Frekuensi Masalah</span>
            <span className="text-[clamp(10px,1vw,14px)] font-black text-[#1E293B]">
              {paretoTotal.toLocaleString('id-ID')} <span className="text-[8px] font-semibold">{paretoUnit}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main Chart Area */}
      <div className="flex-1 flex flex-col justify-center min-h-0 relative">
        {paretoItems.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#DCE5EC] bg-white p-6 text-center">
            <BarChart2 className="h-8 w-8 text-[#94A3B8] mb-1.5" />
            <p className="text-[clamp(9px,0.9vw,12px)] font-bold text-[#64748B]">Data Pareto Level 1 Belum Diisi</p>
            <p className="text-[clamp(7.5px,0.75vw,10px)] text-[#94A3B8]">
              Masukkan daftar kategori dan frekuensi masalah pada tabel form Step 1.
            </p>
          </div>
        ) : (
          <div className="w-full h-full flex flex-col justify-between">
            <div className="flex-1 min-h-0 w-full flex items-center justify-center">
              <ParetoSvgChart
                items={paretoItems}
                total={paretoTotal}
                unit={paretoUnit}
                showCumulativeCurve={showCurve}
                selectedCategory={selectedCat}
                height={220}
              />
            </div>

            {/* Legend */}
            <div className="mt-1 flex items-center justify-center gap-5 text-[clamp(7px,0.7vw,9.5px)] text-[#64748B] shrink-0">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-3.5 rounded-xs bg-[#008FA8]" />
                <span className="font-semibold text-[#1E293B]">Prioritas Utama (Fokus)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-3.5 rounded-xs bg-[#38BDF8]" />
                <span>Frekuensi Masalah ({paretoUnit})</span>
              </div>
              {showCurve && (
                <div className="flex items-center gap-1.5">
                  <span className="h-0.5 w-3.5 bg-[#F59E0B]" />
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                  <span className="font-semibold text-[#D97706]">Kurva Persentase Kumulatif (%)</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Slide 1 (Legacy Fallback): Kinerja & Pareto Utama Combined
 */
export const Slide1KpiPareto: React.FC<Step1SlidePreviewProps> = (props) => {
  return <Slide2ParetoMain {...props} />;
};

/**
 * Slide 3: Ringkasan Breakdown Bertingkat
 */
export const Slide2BreakdownSummary: React.FC<Step1SlidePreviewProps> = ({
  paretoRows,
  paretoUnit,
  paretoMaxLevel,
  draftValues,
  selectedParetoParents,
  slide
}) => {
  const showCurve = slide.showCumulativeCurve !== false;

  const breakdownLevels: number[] = [];
  for (let l = 2; l <= paretoMaxLevel; l++) {
    if (paretoRows.some(r => Number(r.level) === l && (r.category ?? '').trim())) {
      breakdownLevels.push(l);
    }
  }

  return (
    <div className="flex h-full w-full flex-col gap-2 min-h-0">
      <div className="flex items-center justify-between border-b border-[#EEF2F6] pb-1.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <GitBranch className="h-4 w-4 text-[#008FA8]" />
          <span className="text-[clamp(9.5px,0.95vw,13px)] font-bold text-[#12263A]">
            Analisis Grafik Pareto Seluruh Level Breakdown
          </span>
        </div>
        <span className="rounded-full bg-[#E8F7F9] px-2.5 py-0.5 text-[clamp(7px,0.7vw,9.5px)] font-bold text-[#006F80]">
          {breakdownLevels.length} Level Analisis Lanjutan
        </span>
      </div>

      <div
        className={`grid h-full gap-3 min-h-0 overflow-y-auto ${
          breakdownLevels.length === 1 ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
        }`}
      >
        {breakdownLevels.map(lvl => {
          const lvlRows = paretoRows.filter(r => Number(r.level) === lvl && (r.category ?? '').trim());
          const { items: lvlItems, total: lvlTotal } = computeLevelPareto(lvlRows);
          const lvlTitle = draftValues?.[`paretoTitle${lvl}`] || `Breakdown Level ${lvl}`;
          const activeChoice = selectedParetoParents[lvl];

          const parentGroups = Array.from(new Set(lvlRows.map(r => (r.parent ?? '').trim()))).filter(Boolean);

          return (
            <div
              key={lvl}
              className="flex flex-col rounded-xl border border-[#DCE5EC] bg-white p-2.5 shadow-2xs overflow-hidden justify-between"
            >
              <div className="flex items-start justify-between gap-1 border-b border-[#EEF2F6] pb-1.5 mb-1 shrink-0">
                <div>
                  <h4 className="text-[clamp(8.5px,0.85vw,11.5px)] font-extrabold text-[#1E293B]">
                    {lvlTitle}
                  </h4>
                  <div className="flex flex-wrap items-center gap-1 mt-0.5">
                    {parentGroups.map((p, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center rounded bg-[#F1F5F9] px-1.5 py-0.2 text-[7px] font-bold text-[#475569]"
                      >
                        Induk: {p}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="block text-[7px] text-[#64748B] uppercase">Subtotal</span>
                  <span className="text-[clamp(8.5px,0.85vw,11.5px)] font-bold text-[#008FA8]">
                    {lvlTotal.toLocaleString('id-ID')}{' '}
                    <span className="text-[7.5px] font-normal">{paretoUnit}</span>
                  </span>
                </div>
              </div>

              {/* Real Pareto SVG Chart for Breakdown Level */}
              <div className="flex-1 min-h-[140px] flex items-center justify-center">
                <ParetoSvgChart
                  items={lvlItems}
                  total={lvlTotal}
                  unit={paretoUnit}
                  showCumulativeCurve={showCurve}
                  selectedCategory={activeChoice}
                  height={150}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Slide 4: Pendalaman Cabang Terpilih (Connected Path)
 */
export const Slide3SelectedBranch: React.FC<Step1SlidePreviewProps> = ({
  paretoRows,
  paretoUnit,
  paretoPeriod,
  paretoMaxLevel,
  draftValues,
  selectedParetoParents,
  getActiveSelectedForLevel
}) => {
  interface PathNode {
    level: number;
    title: string;
    category: string;
    value: number;
    unit: string;
    shareOfLevel: number;
    reason?: string;
    isTop: boolean;
  }

  const nodes: PathNode[] = [];

  // Level 1 Node
  const lvl1Rows = paretoRows.filter(r => (Number(r.level) || 1) === 1 && (r.category ?? '').trim());
  const sortedLvl1 = [...lvl1Rows].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
  const activeL1 = getActiveSelectedForLevel(1);
  const chosenL1 = sortedLvl1.find(r => r.category === activeL1) || sortedLvl1[0];

  if (chosenL1) {
    const val = Number(chosenL1.value) || 0;
    const total1 = sortedLvl1.reduce((sum, r) => sum + (Number(r.value) || 0), 0);
    nodes.push({
      level: 1,
      title: draftValues?.paretoTitle1 || 'Pareto Level 1',
      category: chosenL1.category,
      value: val,
      unit: paretoUnit || 'pcs',
      shareOfLevel: total1 > 0 ? (val / total1) * 100 : 100,
      reason: draftValues?.paretoReason1,
      isTop: sortedLvl1[0]?.category === chosenL1.category
    });
  }

  // Level 2+ Nodes along chosen branch
  for (let l = 2; l <= paretoMaxLevel; l++) {
    const parentCat = nodes[nodes.length - 1]?.category;
    if (!parentCat) break;

    const childRows = paretoRows.filter(
      r => Number(r.level) === l &&
        (r.category ?? '').trim() &&
        (r.parent ?? '').trim().toLowerCase() === parentCat.toLowerCase()
    );
    if (childRows.length === 0) break;

    const sortedChildren = [...childRows].sort((a, b) => (Number(b.value) || 0) - (Number(a.value) || 0));
    const activeChild = selectedParetoParents[l];
    const chosenChild = sortedChildren.find(r => r.category === activeChild || r.id === activeChild) || sortedChildren[0];

    if (chosenChild) {
      const val = Number(chosenChild.value) || 0;
      const totalLvl = sortedChildren.reduce((sum, r) => sum + (Number(r.value) || 0), 0);
      nodes.push({
        level: l,
        title: draftValues?.[`paretoTitle${l}`] || `Breakdown Level ${l}`,
        category: chosenChild.category,
        value: val,
        unit: paretoUnit || 'pcs',
        shareOfLevel: totalLvl > 0 ? (val / totalLvl) * 100 : 100,
        reason: draftValues?.[`paretoReason${l}`],
        isTop: sortedChildren[0]?.category === chosenChild.category
      });
    }
  }

  const finalNode = nodes[nodes.length - 1];
  const initialValue = nodes[0]?.value || 0;
  const finalValue = finalNode?.value || 0;
  const pctOfInitial = initialValue > 0 ? (finalValue / initialValue) * 100 : 100;

  return (
    <div className="flex h-full w-full flex-col justify-between gap-3 min-h-0">
      {/* Path Flow Diagram */}
      <div className="flex-1 flex flex-col justify-center rounded-xl border border-[#DCE5EC] bg-linear-to-b from-white to-[#F8FAFC] p-3 shadow-2xs">
        <div className="mb-2 text-[clamp(7.5px,0.75vw,10px)] font-bold uppercase tracking-wider text-[#006F80] flex items-center justify-between">
          <span>Alur Penelusuran Masalah Spesifik</span>
          <span className="text-[#64748B] lowercase font-normal">
            periode {paretoPeriod || 'Jan–Mar 2026'}
          </span>
        </div>

        <div className="flex items-center justify-center gap-2 overflow-x-auto py-2">
          {nodes.map((node, idx) => {
            const isLast = idx === nodes.length - 1;
            return (
              <React.Fragment key={idx}>
                <div
                  className={`flex flex-col min-w-[130px] max-w-[170px] rounded-xl p-3 border transition ${
                    isLast
                      ? 'border-[#008FA8] bg-white ring-2 ring-[#008FA8]/20 shadow-md'
                      : 'border-[#CBD5E1] bg-white shadow-2xs'
                  }`}
                >
                  <div className="flex items-center justify-between text-[7px] font-bold uppercase tracking-wide mb-1 text-[#64748B]">
                    <span>Level {node.level}</span>
                    {isLast ? (
                      <span className="rounded bg-[#008FA8] px-1.5 py-0.2 text-white font-extrabold">
                        Fokus Akhir
                      </span>
                    ) : (
                      <span>{node.shareOfLevel.toFixed(0)}%</span>
                    )}
                  </div>

                  <h5 className="truncate text-[clamp(9px,0.9vw,12px)] font-black text-[#1E293B] mb-0.5">
                    {node.category}
                  </h5>
                  <p className="truncate text-[7.5px] text-[#64748B] mb-2">{node.title}</p>

                  <div className="mt-auto border-t border-[#EEF2F6] pt-1.5 flex items-baseline justify-between text-[clamp(8px,0.8vw,11px)]">
                    <span className="font-extrabold text-[#008FA8]">
                      {node.value.toLocaleString('id-ID')}
                    </span>
                    <span className="text-[7.5px] text-[#64748B] font-medium">{node.unit}</span>
                  </div>
                </div>

                {!isLast && (
                  <div className="flex flex-col items-center justify-center text-[#008FA8] shrink-0">
                    <ArrowRight className="h-4 w-4 stroke-[2.5]" />
                    <span className="text-[6.5px] font-bold text-[#64748B] mt-0.5">breakdown</span>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Rationale & Metrics Callout */}
      <div className="grid grid-cols-12 gap-3 shrink-0">
        <div className="col-span-8 rounded-xl border border-[#DCE5EC] bg-white p-2.5 shadow-2xs">
          <div className="text-[clamp(7.5px,0.75vw,10px)] font-bold text-[#1E293B] flex items-center gap-1.5 mb-1">
            <Info className="h-3.5 w-3.5 text-[#008FA8]" />
            <span>Dasar & Rasionalisasi Pemilihan Fokus</span>
          </div>

          {nodes.some(n => !n.isTop && n.reason) ? (
            <div className="rounded-lg bg-amber-50/70 border border-amber-200/60 p-2 text-[clamp(7.5px,0.75vw,10px)] text-amber-900 leading-relaxed">
              <strong>Alasan Pemilihan Cabang:</strong>{' '}
              {nodes.find(n => !n.isTop && n.reason)?.reason}
            </div>
          ) : (
            <p className="text-[clamp(7.5px,0.75vw,10px)] text-[#526477] leading-relaxed">
              Cabang fokus perbaikan dipilih berdasarkan <strong>kategori dengan nilai kuantitatif tertinggi (Pareto Prioritas Utama)</strong> pada setiap level analisis.
            </p>
          )}
        </div>

        <div className="col-span-4 rounded-xl border border-[#B8E2E8] bg-[#F0FAFB] p-2.5 flex flex-col justify-center text-right shadow-2xs">
          <span className="text-[7.5px] uppercase font-bold text-[#006F80]">Kontribusi Objek Fokus</span>
          <div className="text-[clamp(11px,1.1vw,15px)] font-black text-[#008FA8]">
            {finalValue.toLocaleString('id-ID')} <span className="text-[9px] font-semibold">{paretoUnit}</span>
          </div>
          <span className="text-[7.5px] text-[#64748B]">
            {pctOfInitial.toFixed(1)}% dari total masalah awal Level 1
          </span>
        </div>
      </div>
    </div>
  );
};

/**
 * Slide 5: Kesimpulan Masalah (Executive Summary Style)
 */
export const Slide4Conclusion: React.FC<Step1SlidePreviewProps> = ({
  paretoRows,
  paretoUnit,
  paretoPeriod,
  paretoMaxLevel,
  draftConclusion,
  selectedParetoParents,
  getActiveSelectedForLevel
}) => {
  const l1Selected = getActiveSelectedForLevel(1);
  const chainCategories: string[] = [l1Selected].filter(Boolean);

  let finalValue = 0;
  const lvl1Rows = paretoRows.filter(r => (Number(r.level) || 1) === 1);
  const matchedL1 = lvl1Rows.find(r => r.category === l1Selected);
  if (matchedL1) finalValue = Number(matchedL1.value) || 0;

  for (let l = 2; l <= paretoMaxLevel; l++) {
    const parent = chainCategories[chainCategories.length - 1];
    if (!parent) break;
    const chosenChild = selectedParetoParents[l] || getActiveSelectedForLevel(l);
    if (chosenChild) {
      chainCategories.push(chosenChild);
      const childRow = paretoRows.find(r => Number(r.level) === l && r.category === chosenChild);
      if (childRow && Number(childRow.value)) {
        finalValue = Number(childRow.value);
      }
    }
  }

  const conclusionText = draftConclusion?.trim();

  return (
    <div className="flex h-full w-full flex-col justify-between gap-3 min-h-0">
      {/* Problem Statement Card */}
      <div className="flex-1 flex flex-col justify-center rounded-xl border-2 border-[#008FA8] bg-linear-to-br from-[#F0FAFB] via-white to-white p-4 shadow-sm relative overflow-hidden">
        <div className="absolute top-2 right-3 text-[42px] font-serif text-[#008FA8]/15 leading-none select-none">
          “
        </div>

        <div className="flex items-center gap-1.5 text-[clamp(8px,0.8vw,11px)] font-bold text-[#008FA8] uppercase tracking-wider mb-2">
          <Sparkles className="h-4 w-4" />
          <span>Rumusan Kesimpulan Masalah (Problem Statement)</span>
        </div>

        {conclusionText ? (
          <p className="text-[clamp(11px,1.25vw,16px)] font-bold leading-relaxed text-[#12263A]">
            {conclusionText}
          </p>
        ) : (
          <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white/70 p-3 text-center">
            <p className="text-[clamp(9px,0.9vw,12px)] font-semibold text-[#64748B]">
              Kesimpulan Masalah belum dirumuskan pada form Step 1
            </p>
            <p className="text-[clamp(7.5px,0.75vw,10px)] text-[#94A3B8] mt-0.5">
              Gunakan tombol &apos;Buat Kesimpulan dari Pareto&apos; pada bagian Kesimpulan untuk membuat kalimat otomatis.
            </p>
          </div>
        )}
      </div>

      {/* Metadata Fact Grid */}
      <div className="grid grid-cols-4 gap-2.5 shrink-0">
        <div className="rounded-xl border border-[#DCE5EC] bg-white p-2.5 shadow-2xs">
          <span className="block text-[7px] uppercase font-bold text-[#64748B]">Masalah Utama (L1)</span>
          <span className="truncate block text-[clamp(8.5px,0.85vw,11.5px)] font-black text-[#1E293B] mt-0.5">
            {l1Selected || 'Belum dipilih'}
          </span>
          <span className="block text-[7px] text-[#94A3B8]">Pareto Prioritas</span>
        </div>

        <div className="rounded-xl border border-[#DCE5EC] bg-white p-2.5 shadow-2xs">
          <span className="block text-[7px] uppercase font-bold text-[#64748B]">Rantai Breakdown</span>
          <span className="truncate block text-[clamp(8.5px,0.85vw,11.5px)] font-black text-[#008FA8] mt-0.5">
            {chainCategories.length > 1 ? chainCategories.join(' → ') : 'Tunggal (Level 1)'}
          </span>
          <span className="block text-[7px] text-[#94A3B8]">{chainCategories.length} tingkat analisis</span>
        </div>

        <div className="rounded-xl border border-[#DCE5EC] bg-white p-2.5 shadow-2xs">
          <span className="block text-[7px] uppercase font-bold text-[#64748B]">Besaran Masalah Akhir</span>
          <span className="block text-[clamp(8.5px,0.85vw,11.5px)] font-black text-rose-700 mt-0.5">
            {finalValue > 0 ? `${finalValue.toLocaleString('id-ID')} ${paretoUnit}` : '—'}
          </span>
          <span className="block text-[7px] text-[#94A3B8]">Target pengurangan</span>
        </div>

        <div className="rounded-xl border border-[#DCE5EC] bg-white p-2.5 shadow-2xs">
          <span className="block text-[7px] uppercase font-bold text-[#64748B]">Periode Pengukuran</span>
          <span className="truncate block text-[clamp(8.5px,0.85vw,11.5px)] font-black text-[#1E293B] mt-0.5">
            {paretoPeriod || 'Jan–Mar 2026'}
          </span>
          <span className="block text-[7px] text-emerald-600 font-semibold">✓ Data Terverifikasi</span>
        </div>
      </div>
    </div>
  );
};

/**
 * Renders custom blocks for user-added slides
 */
export const CustomBlocksSlide: React.FC<{
  blocks: SlideBlock[];
}> = ({ blocks }) => {
  if (blocks.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[#DCE5EC] p-6 text-center">
        <Layers className="h-7 w-7 text-[#94A3B8] mb-1.5" />
        <p className="text-[clamp(9px,0.9vw,12px)] font-bold text-[#64748B]">Slide Tambahan Masih Kosong</p>
        <p className="text-[clamp(7.5px,0.75vw,10px)] text-[#94A3B8]">
          Gunakan tombol di panel bawah untuk menambahkan blok Teks, Tabel, Gambar, atau Data.
        </p>
      </div>
    );
  }

  return (
    <div className="grid h-full w-full gap-2.5 overflow-hidden grid-cols-1 md:grid-cols-2">
      {blocks.map(block => (
        <div
          key={block.id}
          className="flex flex-col rounded-xl border border-[#DCE5EC] bg-white p-2.5 shadow-2xs overflow-hidden"
        >
          <div className="flex items-center gap-1.5 border-b border-[#EEF2F6] pb-1 mb-1.5 text-[clamp(7.5px,0.75vw,10px)] font-bold text-[#008FA8]">
            {block.kind === 'text' && <FileText className="h-3 w-3" />}
            {block.kind === 'table' && <TableIcon className="h-3 w-3" />}
            {block.kind === 'image' && <ImageIcon className="h-3 w-3" />}
            {block.kind === 'data' && <BarChart2 className="h-3 w-3" />}
            {block.kind === 'video' && <Video className="h-3 w-3" />}
            <span className="truncate">{block.title || 'Blok Konten'}</span>
          </div>

          <div className="flex-1 overflow-y-auto text-[clamp(8px,0.8vw,11px)] leading-relaxed text-[#334155]">
            {block.kind === 'image' && block.body?.startsWith('http') ? (
              <img
                src={block.body}
                alt={block.title}
                className="max-h-24 w-full rounded-lg object-contain bg-[#F8FAFC]"
              />
            ) : block.kind === 'table' && block.body?.includes('|') ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[8px]">
                  <tbody>
                    {block.body.split('\n').filter(Boolean).map((row, rIdx) => (
                      <tr key={rIdx} className="border-b border-[#EEF2F6]">
                        {row.split('|').map((col, cIdx) => (
                          <td key={cIdx} className="p-1">
                            {col.trim()}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="whitespace-pre-wrap">{block.body || 'Konten belum diisi.'}</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
