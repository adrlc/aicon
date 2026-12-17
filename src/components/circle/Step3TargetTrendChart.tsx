import React, { useMemo, useState } from 'react';
import { AlertTriangle, TrendingDown, TrendingUp, CheckCircle2, Info, Target as TargetIcon } from 'lucide-react';

export interface BaselinePeriodItem {
  periodKey: string;
  periodLabel: string;
  value: string;
}

export interface Step3TargetTrendChartProps {
  metric: string;
  unit: string;
  direction: 'Semakin rendah semakin baik' | 'Semakin tinggi semakin baik' | string;
  periods: BaselinePeriodItem[];
  targetValue: string;
  targetPeriod?: string;
  targetPeriodLabel?: string;
  timeScale?: string;
  isCompact?: boolean;
  className?: string;
}

interface ColumnSlot {
  key: string;
  label: string;
  shortLabel: string;
  hasBaseline: boolean;
  baselineNum: number | null;
  isTarget: boolean;
  targetNum: number | null;
  isGap: boolean;
}

const monthNamesIndo = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const monthNamesShort = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
];

// Helpers for formatting period labels and short labels
const formatSlotLabels = (
  key: string,
  rawLabel: string,
  timeScale: string,
  hasMultipleYears: boolean
): { label: string; shortLabel: string } => {
  const labelStr = (rawLabel || key).trim();

  // Minggu
  if (timeScale === 'Minggu' || key.includes('W') || labelStr.toLowerCase().includes('minggu')) {
    let year = 2026;
    let week = 1;

    const yearMatch = labelStr.match(/\b(20\d\d)\b/) || key.match(/\b(20\d\d)\b/);
    if (yearMatch) year = parseInt(yearMatch[1], 10);

    const weekKeyMatch = key.match(/\b20\d{2}[-/]W(\d{1,2})\b/i) || key.match(/\bW(\d{1,2})\b/i);
    const weekLabelMatch = labelStr.match(/Minggu\s*(\d{1,2})/i) || labelStr.match(/\bW(\d{1,2})\b/i);
    const weekMatch = weekKeyMatch || weekLabelMatch;
    if (weekMatch) week = parseInt(weekMatch[1], 10);

    const weekPadded = String(week).padStart(2, '0');
    const fullLabel = `Minggu ${weekPadded} (${year})`;
    const yrShort = String(year).slice(-2);
    const shortLabel = hasMultipleYears ? `W${weekPadded} '${yrShort}` : `W${weekPadded}`;

    return { label: fullLabel, shortLabel };
  }

  // Bulan
  if (timeScale === 'Bulan' || (key.includes('-') && key.length <= 7)) {
    let year = 2026;
    let month = 1;

    const yearMatch = labelStr.match(/\b(20\d\d)\b/) || key.match(/\b(20\d\d)\b/);
    if (yearMatch) year = parseInt(yearMatch[1], 10);

    if (key.includes('-')) {
      const parts = key.split('-');
      if (parts.length >= 2) {
        const m = parseInt(parts[1], 10);
        if (!isNaN(m) && m >= 1 && m <= 12) month = m;
      }
    } else {
      monthNamesIndo.forEach((mn, idx) => {
        if (labelStr.toLowerCase().includes(mn.toLowerCase())) month = idx + 1;
      });
    }

    const monthFull = monthNamesIndo[month - 1] || 'Januari';
    const monthShort = monthNamesShort[month - 1] || 'Jan';
    const yrShort = String(year).slice(-2);

    const fullLabel = `${monthFull} ${year}`;
    const shortLabel = hasMultipleYears ? `${monthShort} '${yrShort}` : monthShort;

    return { label: fullLabel, shortLabel };
  }

  // Hari
  if (timeScale === 'Hari' || (key.includes('-') && key.length >= 8)) {
    let year = 2026;
    let month = 1;
    let day = 1;

    const yearMatch = labelStr.match(/\b(20\d\d)\b/) || key.match(/\b(20\d\d)\b/);
    if (yearMatch) year = parseInt(yearMatch[1], 10);

    if (key.includes('-')) {
      const parts = key.split('-').map(Number);
      if (parts.length === 3) {
        year = parts[0];
        month = parts[1];
        day = parts[2];
      }
    }

    const monthFull = monthNamesIndo[month - 1] || 'Januari';
    const dayPadded = String(day).padStart(2, '0');
    const monthPadded = String(month).padStart(2, '0');
    const yrShort = String(year).slice(-2);

    const fullLabel = `${dayPadded} ${monthFull} ${year}`;
    const shortLabel = hasMultipleYears ? `${dayPadded}/${monthPadded} '${yrShort}` : `${dayPadded}/${monthPadded}`;

    return { label: fullLabel, shortLabel };
  }

  // Tahun
  if (timeScale === 'Tahun' || /^\d{4}$/.test(key)) {
    const yearMatch = labelStr.match(/\b(20\d\d)\b/) || key.match(/\b(20\d\d)\b/);
    const year = yearMatch ? yearMatch[1] : key;
    return {
      label: `Tahun ${year}`,
      shortLabel: `${year}`
    };
  }

  // Default fallback
  return {
    label: labelStr,
    shortLabel: labelStr.length > 10 ? `${labelStr.slice(0, 8)}..` : labelStr
  };
};

// Determines which slots show X-axis labels to prevent label overlap
const getVisibleLabelIndices = (slots: ColumnSlot[], isCompact: boolean, plotWidth: number): Set<number> => {
  const n = slots.length;
  const visible = new Set<number>();
  if (n === 0) return visible;

  // Estimate the rendered width of labels and choose an interval from the actual
  // plot width, rather than relying only on the number of periods.
  const fontSize = isCompact ? 8 : 9;
  const slotWidth = plotWidth / n;
  const maxLabelWidth = Math.max(...slots.map(slot => Math.max(1, slot.shortLabel.length) * fontSize * 0.56));
  const step = Math.max(1, Math.ceil((maxLabelWidth + 8) / Math.max(1, slotWidth)));

  // Keep first, last, and target periods visible. Add evenly spaced labels only
  // where they do not collide with these priority labels.
  const priority = new Set<number>([0, n - 1]);
  slots.forEach((slot, index) => {
    if (slot.isTarget) priority.add(index);
  });
  priority.forEach(index => visible.add(index));

  const minDistance = Math.max(1, Math.ceil((maxLabelWidth + 8) / Math.max(1, slotWidth)));
  for (let index = 0; index < n; index += step) {
    const tooClose = [...visible].some(existing => Math.abs(existing - index) < minDistance);
    if (!tooClose) visible.add(index);
  }

  return visible;
};

export const Step3TargetTrendChart: React.FC<Step3TargetTrendChartProps> = ({
  metric,
  unit,
  direction,
  periods,
  targetValue,
  targetPeriod,
  targetPeriodLabel,
  timeScale = 'Bulan',
  isCompact = false,
  className = ''
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Target numeric
  const targetNum = useMemo(() => {
    const trimmed = (targetValue ?? '').trim();
    return trimmed !== '' && Number.isFinite(Number(trimmed)) ? Number(trimmed) : null;
  }, [targetValue]);

  // Baseline items with parsed numbers
  const baselineParsed = useMemo(() => {
    return periods.map(p => {
      const trimmed = (p.value ?? '').trim();
      const isFilled = trimmed !== '' && Number.isFinite(Number(trimmed));
      const numVal = isFilled ? Number(trimmed) : null;
      return {
        ...p,
        isFilled,
        numVal
      };
    });
  }, [periods]);

  const filledCount = baselineParsed.filter(p => p.isFilled).length;
  const totalBaselinePeriods = baselineParsed.length;
  const isBaselineComplete = totalBaselinePeriods > 0 && filledCount === totalBaselinePeriods;

  // Baseline statistics (average from filled actuals)
  const avgBaseline = useMemo(() => {
    const valid = baselineParsed.filter(p => p.isFilled && p.numVal !== null).map(p => p.numVal as number);
    if (valid.length === 0) return null;
    return valid.reduce((a, b) => a + b, 0) / valid.length;
  }, [baselineParsed]);

  // Build combined chronological timeline for Column Chart (Histori + Gap + Target)
  const timelineSlots: ColumnSlot[] = useMemo(() => {
    let rawSlots: ColumnSlot[] = [];

    if (baselineParsed.length === 0) {
      if (targetPeriod && targetNum !== null) {
        rawSlots = [{
          key: targetPeriod,
          label: targetPeriodLabel || targetPeriod,
          shortLabel: targetPeriodLabel || targetPeriod,
          hasBaseline: false,
          baselineNum: null,
          isTarget: true,
          targetNum,
          isGap: false
        }];
      } else {
        return [];
      }
    } else {
      const cleanTargetKey = (targetPeriod ?? '').trim();
      const hasTargetKey = Boolean(cleanTargetKey);

      rawSlots = baselineParsed.map(p => {
        const isTargetHere = hasTargetKey && (
          p.periodKey === cleanTargetKey ||
          (cleanTargetKey.startsWith('W') && p.periodKey.endsWith(cleanTargetKey))
        );

        return {
          key: p.periodKey,
          label: p.periodLabel,
          shortLabel: p.periodLabel,
          hasBaseline: p.isFilled && p.numVal !== null,
          baselineNum: p.numVal,
          isTarget: isTargetHere && targetNum !== null,
          targetNum: isTargetHere ? targetNum : null,
          isGap: false
        };
      });

      const targetAlreadyInSlots = rawSlots.some(s => s.isTarget);
      if (!targetAlreadyInSlots && hasTargetKey && targetNum !== null) {
        const lastBaselineKey = baselineParsed[baselineParsed.length - 1].periodKey;

        if (timeScale === 'Bulan' && lastBaselineKey.includes('-') && cleanTargetKey.includes('-')) {
          const [lastY, lastM] = lastBaselineKey.split('-').map(Number);
          const [tY, tM] = cleanTargetKey.split('-').map(Number);
          const lastVal = lastY * 12 + lastM;
          const targetValNum = tY * 12 + tM;

          if (targetValNum > lastVal) {
            let curY = lastY;
            let curM = lastM + 1;
            if (curM > 12) { curM = 1; curY++; }
            let guard = 0;
            while ((curY < tY || (curY === tY && curM <= tM)) && guard < 24) {
              guard++;
              const key = `${curY}-${String(curM).padStart(2, '0')}`;
              const isTargetHere = curY === tY && curM === tM;
              const label = `${monthNamesIndo[curM - 1]} ${curY}`;

              rawSlots.push({
                key,
                label,
                shortLabel: label,
                hasBaseline: false,
                baselineNum: null,
                isTarget: isTargetHere,
                targetNum: isTargetHere ? targetNum : null,
                isGap: !isTargetHere
              });

              curM++;
              if (curM > 12) { curM = 1; curY++; }
            }
          }
        } else if (timeScale === 'Minggu') {
          const parseWeekKey = (k: string) => {
            if (k.includes('-W')) {
              const [y, w] = k.split('-W').map(Number);
              return { y, w };
            }
            return { y: 2026, w: parseInt(k.replace(/\D/g, ''), 10) || 1 };
          };

          const lastW = parseWeekKey(lastBaselineKey);
          const targetW = parseWeekKey(cleanTargetKey);
          const lastScore = lastW.y * 100 + lastW.w;
          const targetScore = targetW.y * 100 + targetW.w;

          if (targetScore > lastScore) {
            let curY = lastW.y;
            let curW = lastW.w + 1;
            if (curW > 52) { curW = 1; curY++; }
            let guard = 0;
            while ((curY < targetW.y || (curY === targetW.y && curW <= targetW.w)) && guard < 52) {
              guard++;
              const isTargetHere = curY === targetW.y && curW === targetW.w;
              const key = `${curY}-W${String(curW).padStart(2, '0')}`;
              const label = `Minggu ${String(curW).padStart(2, '0')} (${curY})`;

              rawSlots.push({
                key,
                label,
                shortLabel: label,
                hasBaseline: false,
                baselineNum: null,
                isTarget: isTargetHere,
                targetNum: isTargetHere ? targetNum : null,
                isGap: !isTargetHere
              });

              curW++;
              if (curW > 52) { curW = 1; curY++; }
            }
          }
        } else if (timeScale === 'Hari' && lastBaselineKey.includes('-') && cleanTargetKey.includes('-')) {
          const dLast = new Date(lastBaselineKey);
          const dTarget = new Date(cleanTargetKey);

          if (!isNaN(dLast.getTime()) && !isNaN(dTarget.getTime()) && dTarget.getTime() > dLast.getTime()) {
            const cur = new Date(dLast.getTime() + 86400000);
            let guard = 0;
            while (cur.getTime() <= dTarget.getTime() && guard < 45) {
              guard++;
              const y = cur.getFullYear();
              const m = cur.getMonth() + 1;
              const d = cur.getDate();
              const key = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
              const isTargetHere = key === cleanTargetKey;
              const label = `${String(d).padStart(2, '0')} ${monthNamesIndo[m - 1]} ${y}`;

              rawSlots.push({
                key,
                label,
                shortLabel: label,
                hasBaseline: false,
                baselineNum: null,
                isTarget: isTargetHere,
                targetNum: isTargetHere ? targetNum : null,
                isGap: !isTargetHere
              });

              cur.setDate(cur.getDate() + 1);
            }
          }
        } else if (timeScale === 'Tahun') {
          const lastY = parseInt(lastBaselineKey, 10);
          const tY = parseInt(cleanTargetKey, 10);
          if (!isNaN(lastY) && !isNaN(tY) && tY > lastY) {
            let curY = lastY + 1;
            let guard = 0;
            while (curY <= tY && guard < 10) {
              guard++;
              const isTargetHere = curY === tY;
              const key = `${curY}`;
              const label = `Tahun ${curY}`;

              rawSlots.push({
                key,
                label,
                shortLabel: label,
                hasBaseline: false,
                baselineNum: null,
                isTarget: isTargetHere,
                targetNum: isTargetHere ? targetNum : null,
                isGap: !isTargetHere
              });

              curY++;
            }
          }
        } else {
          // Fallback
          rawSlots.push({
            key: cleanTargetKey,
            label: targetPeriodLabel || cleanTargetKey,
            shortLabel: targetPeriodLabel || cleanTargetKey,
            hasBaseline: false,
            baselineNum: null,
            isTarget: true,
            targetNum,
            isGap: false
          });
        }
      }
    }

    // Detect if multi-year
    const yearsSet = new Set<number>();
    rawSlots.forEach(s => {
      const match = s.label.match(/\b(20\d\d)\b/) || s.key.match(/\b(20\d\d)\b/);
      if (match) {
        yearsSet.add(parseInt(match[1], 10));
      }
    });
    const hasMultipleYears = yearsSet.size > 1;

    // Apply formatting to every slot
    return rawSlots.map(s => {
      const { label, shortLabel } = formatSlotLabels(s.key, s.label, timeScale, hasMultipleYears);
      return {
        ...s,
        label,
        shortLabel
      };
    });
  }, [baselineParsed, targetPeriod, targetPeriodLabel, targetNum, timeScale]);

  // Dimensions & Coordinates
  const W = isCompact ? 600 : 700;
  const H = isCompact ? 290 : 340;
  const padLeft = isCompact ? 58 : 74;
  const padRight = isCompact ? 32 : 44;
  const padTop = isCompact ? 36 : 42;
  const padBottom = isCompact ? 50 : 60;

  const plotW = W - padLeft - padRight;
  const plotH = H - padTop - padBottom;

  // Targeted Change Percentage against Baseline Average
  const targetChangeInfo = useMemo(() => {
    if (avgBaseline === null || avgBaseline === 0 || targetNum === null) return null;
    const diff = targetNum - avgBaseline;
    const rawPct = (diff / avgBaseline) * 100;
    const absPct = Math.abs(rawPct);
    const isDecreasing = direction === 'Semakin rendah semakin baik';

    const formattedPct = absPct.toLocaleString('id-ID', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    });

    if (Math.abs(rawPct) < 0.05) {
      return {
        pctText: '0,0%',
        arrow: '',
        typeText: 'Perubahan 0,0% terhadap rata-rata histori',
        isGood: true
      };
    } else if (diff < 0) {
      return {
        pctText: `↓ ${formattedPct}%`,
        arrow: '↓',
        typeText: 'Penurunan yang ditargetkan terhadap rata-rata histori',
        isGood: isDecreasing
      };
    } else {
      return {
        pctText: `↑ ${formattedPct}%`,
        arrow: '↑',
        typeText: 'Kenaikan yang ditargetkan terhadap rata-rata histori',
        isGood: !isDecreasing
      };
    }
  }, [avgBaseline, targetNum, direction]);

  // Max value calculation for Y axis
  const { yMax, yTicks } = useMemo(() => {
    const values: number[] = [];
    timelineSlots.forEach(s => {
      if (s.hasBaseline && s.baselineNum !== null) values.push(s.baselineNum);
      if (s.isTarget && s.targetNum !== null) values.push(s.targetNum);
    });
    if (avgBaseline !== null) values.push(avgBaseline);

    if (values.length === 0) {
      return { yMax: 100, yTicks: [0, 25, 50, 75, 100] };
    }

    const max = Math.max(...values);
    // Provide 28% headspace for value badges on top of columns
    const computedMax = Math.max(10, Math.ceil(max * 1.28));

    const tickCount = 4;
    const step = computedMax / tickCount;
    const ticks: number[] = [];
    for (let i = 0; i <= tickCount; i++) {
      ticks.push(Number((i * step).toFixed(1)));
    }

    return {
      yMax: computedMax,
      yTicks: ticks
    };
  }, [timelineSlots, avgBaseline]);

  const getY = (val: number): number => {
    if (yMax <= 0) return padTop + plotH;
    const ratio = Math.max(0, Math.min(1, val / yMax));
    return padTop + plotH - ratio * plotH;
  };

  const isDecreasing = direction === 'Semakin rendah semakin baik';
  const totalSlots = timelineSlots.length;

  const visibleLabelSet = useMemo(() => {
    return getVisibleLabelIndices(timelineSlots, isCompact, plotW);
  }, [timelineSlots, isCompact, plotW]);

  const activeHoverSlot = hoveredIdx !== null ? timelineSlots[hoveredIdx] : null;

  return (
    <div className={`flex flex-col rounded-2xl border border-[#E8E1EF] bg-white p-3.5 sm:p-5 shadow-xs ${className}`}>
      {/* Chart Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F8F5FD] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h4 className="text-xs sm:text-sm font-bold text-[#241B2B]">
              Grafik Kolom Baseline & Target Sasaran
            </h4>
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
              isDecreasing ? 'bg-teal-50 text-teal-700 border border-teal-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}>
              {isDecreasing ? <TrendingDown className="h-3 w-3" /> : <TrendingUp className="h-3 w-3" />}
              <span>{direction || 'Semakin rendah semakin baik'}</span>
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#756B7D]">
            Indikator: <strong className="text-[#4B1C75]">{metric || 'Indikator belum diisi'}</strong>
            {unit && <span className="ml-1 text-[#756B7D]">({unit})</span>}
          </p>
        </div>

        {/* Status Badge */}
        <div className="flex items-center gap-2">
          {totalBaselinePeriods === 0 ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
              Rentang baseline belum diatur
            </span>
          ) : isBaselineComplete ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
              <CheckCircle2 className="h-3 w-3" />
              <span>Data Baseline Lengkap ({filledCount}/{totalBaselinePeriods})</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
              <AlertTriangle className="h-3 w-3" />
              <span>Baseline Terisi ({filledCount}/{totalBaselinePeriods})</span>
            </span>
          )}
        </div>
      </div>

      {/* Target Change Percentage Banner */}
      {targetChangeInfo && (
        <div className={`mt-2.5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border p-2.5 sm:px-3.5 sm:py-2 text-xs ${
          targetChangeInfo.isGood
            ? 'border-emerald-200 bg-emerald-50/90 text-emerald-950'
            : 'border-amber-200 bg-amber-50/90 text-amber-950'
        }`}>
          <div className="flex items-center gap-2">
            <span className="text-sm sm:text-base font-black tracking-tight text-[#241B2B] flex items-center gap-1">
              {targetChangeInfo.pctText}
            </span>
            <span className="text-[11px] sm:text-xs font-semibold text-[#241B2B]">
              {targetChangeInfo.typeText}
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-[11px] font-medium text-[#756B7D] shrink-0">
            <span>Rata-rata Histori: <strong className="text-[#4B1C75]">{avgBaseline?.toFixed(1)} {unit}</strong></span>
            <span>→</span>
            <span>Target: <strong className="text-[#B91C1C]">{targetNum?.toLocaleString('id-ID')} {unit}</strong></span>
          </div>
        </div>
      )}

      {/* SVG Canvas Container */}
      <div className="relative mt-3 w-full select-none overflow-hidden">
        {totalSlots === 0 ? (
          <div className="flex h-56 flex-col items-center justify-center rounded-xl bg-[#F8F5FD] text-center p-6 text-xs text-[#756B7D]">
            <Info className="h-6 w-6 text-[#E8E1EF] mb-2" />
            <p className="font-semibold text-[#756B7D]">Belum ada deret waktu pengamatan</p>
            <p className="mt-1 text-[11px]">Tentukan rentang waktu baseline atau tentukan periode target untuk melihat visualisasi kolom.</p>
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto"
            style={{ maxHeight: isCompact ? '290px' : '350px' }}
          >
            {/* Sumbu Y Dynamic Title */}
            <text
              x={isCompact ? 14 : 18}
              y={padTop + plotH / 2}
              transform={`rotate(-90, ${isCompact ? 14 : 18}, ${padTop + plotH / 2})`}
              textAnchor="middle"
              fontSize={isCompact ? '8.5' : '10'}
              fontWeight="700"
              fill="#756B7D"
            >
              {metric || 'Nilai'}{unit ? ` (${unit})` : ''}
            </text>

            {/* Sumbu X Title */}
            <text
              x={padLeft + plotW / 2}
              y={padTop + plotH + (isCompact ? 35 : 43)}
              textAnchor="middle"
              fontSize={isCompact ? '8.5' : '10'}
              fontWeight="700"
              fill="#756B7D"
            >
              Periode Pengamatan
            </text>

            {/* Horizontal Grid & Y Ticks */}
            {yTicks.map((tick, i) => {
              const y = getY(tick);
              return (
                <g key={`ytick-${i}`}>
                  <line
                    x1={padLeft}
                    x2={W - padRight}
                    y1={y}
                    y2={y}
                    stroke="#F8F5FD"
                    strokeWidth="1"
                    strokeDasharray={i === 0 ? undefined : '3 3'}
                  />
                  <text
                    x={padLeft - 8}
                    y={y + 3.5}
                    textAnchor="end"
                    fontSize={isCompact ? '8.5' : '9.5'}
                    fill="#756B7D"
                    fontWeight="500"
                  >
                    {tick.toLocaleString('id-ID')}
                  </text>
                </g>
              );
            })}

            {/* Baseline Average Horizontal Line */}
            {avgBaseline !== null && (
              <g key="avg-baseline-line-group">
                <line
                  x1={padLeft}
                  x2={W - padRight}
                  y1={getY(avgBaseline)}
                  y2={getY(avgBaseline)}
                  stroke="#756B7D"
                  strokeWidth="1.5"
                  strokeDasharray="5 4"
                />
                <rect
                  x={W - padRight - (isCompact ? 122 : 148)}
                  y={Math.max(padTop - 2, getY(avgBaseline) - 16)}
                  width={isCompact ? 118 : 144}
                  height="14"
                  rx="3"
                  fill="#F8F5FD"
                  stroke="#756B7D"
                  strokeWidth="0.8"
                />
                <text
                  x={W - padRight - (isCompact ? 63 : 72)}
                  y={Math.max(padTop + 8, getY(avgBaseline) - 5)}
                  textAnchor="middle"
                  fontSize={isCompact ? '7.5' : '8.5'}
                  fontWeight="700"
                  fill="#241B2B"
                >
                  Rata-rata: {avgBaseline.toFixed(1)} {unit}
                </text>
              </g>
            )}

            {/* Bottom X-Axis Line */}
            <line
              x1={padLeft}
              x2={W - padRight}
              y1={padTop + plotH}
              y2={padTop + plotH}
              stroke="#E8E1EF"
              strokeWidth="1.5"
            />

            {/* Columns and Labels */}
            {timelineSlots.map((slot, idx) => {
              const slotW = plotW / totalSlots;
              const slotCenter = padLeft + idx * slotW + slotW / 2;
              const colW = Math.max(10, Math.min(slotW * 0.58, isCompact ? 34 : 48));
              const baseY = padTop + plotH;
              const isHovered = hoveredIdx === idx;

              // Check if slot has both baseline & target simultaneously
              const hasBoth = slot.hasBaseline && slot.baselineNum !== null && slot.isTarget && slot.targetNum !== null;

              return (
                <g
                  key={`col-slot-${slot.key}-${idx}`}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                >
                  {/* Invisible Hit Area for smooth hover */}
                  <rect
                    x={padLeft + idx * slotW}
                    y={padTop}
                    width={slotW}
                    height={plotH}
                    fill="transparent"
                  />

                  {/* Slot Hover Highlight Area */}
                  {isHovered && (
                    <rect
                      x={padLeft + idx * slotW + 2}
                      y={padTop}
                      width={slotW - 4}
                      height={plotH}
                      fill="#F8F5FD"
                      fillOpacity="0.6"
                      rx="4"
                    />
                  )}

                  {/* CASE 1: BOTH BASELINE & TARGET (Side-by-side) */}
                  {hasBoth && (
                    <>
                      {/* Left: Baseline (Tosca) */}
                      {(() => {
                        const halfW = (colW - 3) / 2;
                        const h = Math.max(2, baseY - getY(slot.baselineNum as number));
                        const y = baseY - h;
                        const x = slotCenter - halfW - 1.5;
                        return (
                          <g>
                            <rect
                              x={x}
                              y={y}
                              width={halfW}
                              height={h}
                              fill="#8B3FC7"
                              rx="3"
                              className="transition-all"
                            />
                            <text
                              x={x + halfW / 2}
                              y={Math.max(padTop + 10, y - 5)}
                              textAnchor="middle"
                              fontSize={isCompact ? '7.5' : '8.5'}
                              fontWeight="700"
                              fill="#4B1C75"
                            >
                              {slot.baselineNum?.toLocaleString('id-ID')}
                            </text>
                          </g>
                        );
                      })()}

                      {/* Right: Target (Red) */}
                      {(() => {
                        const halfW = (colW - 3) / 2;
                        const h = Math.max(2, baseY - getY(slot.targetNum as number));
                        const y = baseY - h;
                        const x = slotCenter + 1.5;
                        return (
                          <g>
                            <rect
                              x={x}
                              y={y}
                              width={halfW}
                              height={h}
                              fill="#EF4444"
                              rx="3"
                              className="transition-all"
                            />
                            <text
                              x={x + halfW / 2}
                              y={Math.max(padTop + 10, y - 5)}
                              textAnchor="middle"
                              fontSize={isCompact ? '7.5' : '8.5'}
                              fontWeight="800"
                              fill="#DC2626"
                            >
                              {slot.targetNum?.toLocaleString('id-ID')}
                            </text>
                          </g>
                        );
                      })()}
                    </>
                  )}

                  {/* CASE 2: ONLY BASELINE (Tosca Column) */}
                  {!hasBoth && slot.hasBaseline && slot.baselineNum !== null && (
                    <g>
                      {(() => {
                        const h = Math.max(3, baseY - getY(slot.baselineNum));
                        const y = baseY - h;
                        const x = slotCenter - colW / 2;
                        return (
                          <>
                            <rect
                              x={x}
                              y={y}
                              width={colW}
                              height={h}
                              fill={isHovered ? '#4B1C75' : '#8B3FC7'}
                              rx="4"
                              className="transition-all"
                            />
                            {/* Value label on top of column */}
                            <text
                              x={slotCenter}
                              y={Math.max(padTop + 10, y - 6)}
                              textAnchor="middle"
                              fontSize={isCompact ? '8' : '9.5'}
                              fontWeight="700"
                              fill="#241B2B"
                            >
                              {slot.baselineNum.toLocaleString('id-ID')}
                            </text>
                          </>
                        );
                      })()}
                    </g>
                  )}

                  {/* CASE 3: ONLY TARGET (Red Column) */}
                  {!hasBoth && slot.isTarget && slot.targetNum !== null && (
                    <g>
                      {(() => {
                        const h = Math.max(3, baseY - getY(slot.targetNum));
                        const y = baseY - h;
                        const x = slotCenter - colW / 2;
                        return (
                          <>
                            <rect
                              x={x}
                              y={y}
                              width={colW}
                              height={h}
                              fill={isHovered ? '#DC2626' : '#EF4444'}
                              rx="4"
                              className="transition-all"
                            />
                            {/* Target label badge on top of column */}
                            <rect
                              x={slotCenter - 22}
                              y={Math.max(padTop - 2, y - 22)}
                              width="44"
                              height="12"
                              rx="2.5"
                              fill="#FEF2F2"
                              stroke="#FCA5A5"
                              strokeWidth="0.8"
                            />
                            <text
                              x={slotCenter}
                              y={Math.max(padTop + 7, y - 13)}
                              textAnchor="middle"
                              fontSize="7.5"
                              fontWeight="800"
                              fill="#DC2626"
                            >
                              TARGET
                            </text>
                            <text
                              x={slotCenter}
                              y={Math.max(padTop + 18, y - 4)}
                              textAnchor="middle"
                              fontSize={isCompact ? '8.5' : '10'}
                              fontWeight="800"
                              fill="#991B1B"
                            >
                              {slot.targetNum.toLocaleString('id-ID')}
                            </text>
                          </>
                        );
                      })()}
                    </g>
                  )}

                  {/* CASE 4: GAP PERIOD (No data) */}
                  {slot.isGap && (
                    <g>
                      {/* Subtle dash on baseline indicating empty timeline slot */}
                      <circle
                        cx={slotCenter}
                        cy={baseY}
                        r="2"
                        fill="#E8E1EF"
                      />
                    </g>
                  )}

                  {/* X Axis Period Label */}
                  {(visibleLabelSet.has(idx) || isHovered) && (
                    <text
                      x={slotCenter}
                      y={baseY + (isCompact ? 16 : 20)}
                      textAnchor="middle"
                      fontSize={
                        isCompact
                          ? (totalSlots > 12 ? '6.5' : '8')
                          : (totalSlots > 12 ? '7.5' : '9')
                      }
                      fontWeight={slot.isTarget ? '800' : isHovered ? '700' : '600'}
                      fill={slot.isTarget ? '#DC2626' : isHovered ? '#8B3FC7' : '#756B7D'}
                    >
                      {slot.shortLabel}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}

        {/* Hover Tooltip Card */}
        {activeHoverSlot && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] px-3.5 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#241B2B]">{activeHoverSlot.label}:</span>
              {activeHoverSlot.hasBaseline && activeHoverSlot.baselineNum !== null && (
                <span className="font-extrabold text-[#4B1C75] inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#8B3FC7]" />
                  Histori: {activeHoverSlot.baselineNum.toLocaleString('id-ID')} {unit}
                </span>
              )}
              {activeHoverSlot.isTarget && activeHoverSlot.targetNum !== null && (
                <span className="font-extrabold text-[#DC2626] inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
                  Target Sasaran: {activeHoverSlot.targetNum.toLocaleString('id-ID')} {unit}
                </span>
              )}
              {activeHoverSlot.isGap && (
                <span className="text-[#756B7D] italic font-medium">
                  Periode antara baseline dan target (belum ada data)
                </span>
              )}
              {!activeHoverSlot.hasBaseline && !activeHoverSlot.isTarget && !activeHoverSlot.isGap && (
                <span className="text-amber-700 italic font-medium">
                  Data baseline belum diinput
                </span>
              )}
            </div>

            {/* Context Comparison */}
            {activeHoverSlot.hasBaseline && activeHoverSlot.baselineNum !== null && avgBaseline !== null && (
              <div className="text-[11px] text-[#756B7D]">
                vs Rata-rata Baseline:{' '}
                <strong className={activeHoverSlot.baselineNum <= avgBaseline ? 'text-emerald-700' : 'text-amber-700'}>
                  {(activeHoverSlot.baselineNum - avgBaseline) >= 0 ? '+' : ''}
                  {(activeHoverSlot.baselineNum - avgBaseline).toFixed(1)} {unit}
                </strong>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Legend & Summary Footer */}
      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F8F5FD] pt-3 text-[11px]">
        {/* Explicit Visual Legend */}
        <div className="flex flex-wrap items-center gap-4 text-[#756B7D]">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <span className="h-3 w-3 rounded-xs bg-[#8B3FC7]" />
            <span>Data Histori</span>
          </span>

          <span className="inline-flex items-center gap-1.5 font-bold">
            <span className="h-3 w-3 rounded-xs bg-[#EF4444]" />
            <span>Target Sasaran</span>
          </span>

          <span className="inline-flex items-center gap-1.5 font-bold">
            <span className="h-0 w-4 border-t-2 border-dashed border-[#756B7D]" />
            <span>Rata-rata Histori {avgBaseline !== null ? `(${avgBaseline.toFixed(1)} ${unit})` : ''}</span>
          </span>
        </div>

        {/* Target Milestone Indicator */}
        {targetNum !== null && targetPeriod && (
          <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B91C1C] bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-full">
            <TargetIcon className="h-3 w-3 text-red-600" />
            <span>Target {targetNum.toLocaleString('id-ID')} {unit} pada {targetPeriodLabel || targetPeriod}</span>
          </div>
        )}
      </div>
    </div>
  );
};
