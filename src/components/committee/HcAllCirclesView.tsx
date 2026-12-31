// src/components/committee/HcAllCirclesView.tsx
// Perspective 3 for Committee HC (Pusat): Data All Circle lintas seluruh Unit Usaha.
// Includes filters for Unit Usaha (PIC Unit), Status, Step Saat Ini, Bulan, Search (Nama Circle / Tema / Ketua),
// pagination, Read-Only detail navigation, WA reminder copy, and CSV export.

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FilterX,
  Search
} from 'lucide-react';
import type { GasReviewerCircleItem } from '../../services/gasApi';
import type { HcQccSettings } from '../../types/hcSettings';
import { UbeSelect } from '../common/UbeSelect';
import {
  type CircleHealthStatus,
  MONTH_OPTIONS_ID,
  STEP_TITLES,
  type StepBucketKey,
  evaluateCircleBottleneck,
  evaluateCircleHealth,
  exportCirclesToCsv,
  formatIsoDateId,
  getCirclePicUnit,
  getCircleRelevantDate,
  getCircleSearchTheme,
  getCircleStepBucket
} from './circleHealthUtils';

interface HcAllCirclesViewProps {
  circles: GasReviewerCircleItem[];
  availablePicUnits: string[];
  selectedUnitFilter?: string;
  onUnitFilterChange?: (unit: string) => void;
  settings: HcQccSettings;
  copiedPid: string | null;
  initialStepFilter?: StepBucketKey | 'ALL';
  onClearInitialStepFilter?: () => void;
  onOpenCircleDetail: (pid: string) => void;
  onCopyWaReminder: (circle: GasReviewerCircleItem, e?: React.MouseEvent) => void;
  onNotice?: (message: string) => void;
  /** Scoped flag strictly for Central Committee – Human Capital Dev Preview Workspace */
  isHcDevPreview?: boolean;
}

const PAGE_SIZE = 10;

// Explicit categorical ranking for Status Kesehatan (Status kedua)
// Ascending: TERLAMBAT (0) -> ON_TRACK (1) -> SELESAI (2)
// Descending: SELESAI (0) -> ON_TRACK (1) -> TERLAMBAT (2)
// Unknown/empty fallback: 99 (never drops row; consistently placed last)
const HC_HEALTH_STATUS_ORDER_ASC: Record<string, number> = {
  TERLAMBAT: 0,
  ON_TRACK: 1,
  SELESAI: 2
};
const HC_HEALTH_STATUS_ORDER_DESC: Record<string, number> = {
  SELESAI: 0,
  ON_TRACK: 1,
  TERLAMBAT: 2
};

function getHcHealthStatusSortRank(status: string | undefined | null, dir: 'asc' | 'desc'): number {
  const key = String(status || '').trim();
  const map = dir === 'asc' ? HC_HEALTH_STATUS_ORDER_ASC : HC_HEALTH_STATUS_ORDER_DESC;
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : 99;
}

function getHcProgressSortKey(
  progressPct: number | undefined | null,
  highestStep: number | undefined | null,
  status: string | undefined | null
): { isMissing: boolean; primary: number; secondary: number } {
  const pct = typeof progressPct === 'number' && Number.isFinite(progressPct) ? progressPct : null;
  const step = typeof highestStep === 'number' && Number.isFinite(highestStep) ? highestStep : null;
  if (pct === null && step === null) {
    return { isMissing: true, primary: 0, secondary: 0 };
  }
  const normalizedPct = pct !== null ? pct : 0;
  const normalizedStep = status === 'SELESAI' ? 9 : step !== null ? step : 0;
  return { isMissing: false, primary: normalizedPct, secondary: normalizedStep };
}

export const HcAllCirclesView: React.FC<HcAllCirclesViewProps> = ({
  circles,
  availablePicUnits,
  selectedUnitFilter,
  onUnitFilterChange,
  settings,
  copiedPid,
  initialStepFilter = 'ALL',
  onClearInitialStepFilter,
  onOpenCircleDetail,
  onCopyWaReminder,
  onNotice,
  isHcDevPreview = false
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [localUnitFilter, setLocalUnitFilter] = useState<string>(selectedUnitFilter ?? 'ALL');
  const unitFilter = selectedUnitFilter !== undefined ? selectedUnitFilter : localUnitFilter;
  const setUnitFilter = (next: string) => {
    setLocalUnitFilter(next);
    onUnitFilterChange?.(next);
  };
  const [statusFilter, setStatusFilter] = useState<'ALL' | CircleHealthStatus>('ALL');
  const [stepFilter, setStepFilter] = useState<'ALL' | StepBucketKey>(initialStepFilter);
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [currentPage, setCurrentPage] = useState(1);

  // Independent sorting states strictly for HC Dev Preview Monitoring Circle table
  const [progressSortDir, setProgressSortDir] = useState<'asc' | 'desc' | null>(null);
  const [healthSortDir, setHealthSortDir] = useState<'asc' | 'desc' | null>(null);
  const [primarySortCol, setPrimarySortCol] = useState<'progress' | 'health' | null>(null);

  useEffect(() => {
    setStepFilter(initialStepFilter);
  }, [initialStepFilter]);

  const hasActiveFilter =
    searchQuery.trim() !== '' ||
    unitFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    stepFilter !== 'ALL' ||
    monthFilter !== 'ALL';

  const filteredCircles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return circles.filter(item => {
      const p = item.participation;
      const unit = getCirclePicUnit(item);

      if (unitFilter !== 'ALL' && unit.toUpperCase() !== unitFilter.toUpperCase()) {
        return false;
      }

      const health = evaluateCircleHealth(item, settings);
      if (statusFilter !== 'ALL' && health.status !== statusFilter) {
        return false;
      }

      if (stepFilter !== 'ALL' && getCircleStepBucket(item, settings) !== stepFilter) {
        return false;
      }

      if (monthFilter !== 'ALL') {
        const regDate = getCircleRelevantDate(item, 'registration');
        if (!regDate || String(regDate.getMonth()) !== monthFilter) {
          return false;
        }
      }

      if (!q) return true;

      const theme = getCircleSearchTheme(item).toLowerCase();
      const leaderName = String(item.leaderEmployee?.namaLengkap || '').toLowerCase();
      const facName = String(item.facilitatorEmployee?.namaLengkap || '').toLowerCase();

      return (
        String(p.circleNameSnapshot || '').toLowerCase().includes(q) ||
        String(p.circleId || '').toLowerCase().includes(q) ||
        String(p.departemen || '').toLowerCase().includes(q) ||
        unit.toLowerCase().includes(q) ||
        theme.includes(q) ||
        leaderName.includes(q) ||
        facName.includes(q)
      );
    });
  }, [circles, searchQuery, unitFilter, statusFilter, stepFilter, monthFilter, settings]);

  const sortedCircles = useMemo(() => {
    if (!isHcDevPreview || (!progressSortDir && !healthSortDir)) {
      return filteredCircles;
    }

    const compareByProgress = (
      aHealth: ReturnType<typeof evaluateCircleHealth>,
      bHealth: ReturnType<typeof evaluateCircleHealth>,
      dir: 'asc' | 'desc'
    ): number => {
      const ka = getHcProgressSortKey(aHealth.progressPct, aHealth.highestStep, aHealth.status);
      const kb = getHcProgressSortKey(bHealth.progressPct, bHealth.highestStep, bHealth.status);
      // Fallback: rows with missing/invalid progress are never dropped and stay consistently at the end
      if (ka.isMissing !== kb.isMissing) return ka.isMissing ? 1 : -1;
      if (ka.isMissing && kb.isMissing) return 0;
      const mult = dir === 'asc' ? 1 : -1;
      if (ka.primary !== kb.primary) return (ka.primary - kb.primary) * mult;
      if (ka.secondary !== kb.secondary) return (ka.secondary - kb.secondary) * mult;
      return 0;
    };

    const compareByHealth = (
      aHealth: ReturnType<typeof evaluateCircleHealth>,
      bHealth: ReturnType<typeof evaluateCircleHealth>,
      dir: 'asc' | 'desc'
    ): number => {
      return (
        getHcHealthStatusSortRank(aHealth.status, dir) -
        getHcHealthStatusSortRank(bHealth.status, dir)
      );
    };

    return filteredCircles
      .map((item, originalIndex) => ({
        item,
        originalIndex,
        health: evaluateCircleHealth(item, settings)
      }))
      .sort((a, b) => {
        const order: ('progress' | 'health')[] =
          primarySortCol === 'health' ? ['health', 'progress'] : ['progress', 'health'];

        for (const col of order) {
          if (col === 'progress' && progressSortDir) {
            const diff = compareByProgress(a.health, b.health, progressSortDir);
            if (diff !== 0) return diff;
          }
          if (col === 'health' && healthSortDir) {
            const diff = compareByHealth(a.health, b.health, healthSortDir);
            if (diff !== 0) return diff;
          }
        }
        return a.originalIndex - b.originalIndex;
      })
      .map(entry => entry.item);
  }, [filteredCircles, isHcDevPreview, progressSortDir, healthSortDir, primarySortCol, settings]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    unitFilter,
    statusFilter,
    stepFilter,
    monthFilter,
    progressSortDir,
    healthSortDir,
    primarySortCol
  ]);

  const totalPages = Math.max(1, Math.ceil(sortedCircles.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedCircles = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return sortedCircles.slice(start, start + PAGE_SIZE);
  }, [sortedCircles, safePage]);

  const filteredStats = useMemo(() => {
    let selesai = 0;
    let onTrack = 0;
    let terlambat = 0;
    filteredCircles.forEach(c => {
      const h = evaluateCircleHealth(c, settings);
      if (h.status === 'SELESAI') selesai += 1;
      else if (h.status === 'ON_TRACK') onTrack += 1;
      else terlambat += 1;
    });
    return { total: filteredCircles.length, selesai, onTrack, terlambat };
  }, [filteredCircles, settings]);

  const resetAllFilters = () => {
    setSearchQuery('');
    setUnitFilter('ALL');
    setStatusFilter('ALL');
    setStepFilter('ALL');
    setMonthFilter('ALL');
    onClearInitialStepFilter?.();
  };

  const handleExportCsv = () => {
    const scope = unitFilter !== 'ALL' ? `all-circle-${unitFilter}` : 'all-circle-semua-unit';
    exportCirclesToCsv(filteredCircles, settings, scope);
    onNotice?.(
      `Berhasil mengekspor ${filteredCircles.length} data All Circle ke file CSV.`
    );
  };

  return (
    <div className="space-y-4">
      {/* Unified Filter Bar */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-[minmax(220px,1.4fr)_repeat(4,minmax(140px,1fr))] gap-2.5">
          {/* Search: Nama Circle / Tema / Ketua */}
          <div className="relative md:col-span-2 xl:col-span-1">
            <Search className="h-4 w-4 text-[#756B7D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Cari Nama Circle, Tema, Ketua, ID..."
              className="w-full h-11 rounded-xl border border-[#E8E1EF] bg-white pl-10 pr-3.5 text-xs sm:text-[13px] text-[#241B2B] placeholder:text-[#756B7D] focus:border-[#8B3FC7] focus:outline-hidden"
            />
          </div>

          {/* Unit Usaha (PIC Unit) */}
          <UbeSelect
            value={unitFilter}
            onChange={setUnitFilter}
            ariaLabel="Filter Unit Usaha"
            className="w-full"
            options={[
              { value: 'ALL', label: 'Semua Unit Usaha' },
              ...availablePicUnits.map(u => ({ value: u, label: u }))
            ]}
          />

          {/* Status Kesehatan */}
          <UbeSelect
            value={statusFilter}
            onChange={v => setStatusFilter(v as 'ALL' | CircleHealthStatus)}
            ariaLabel="Filter Status Kesehatan"
            className="w-full"
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'SELESAI', label: 'Selesai (8/8 Approved)' },
              { value: 'ON_TRACK', label: 'On Track' },
              { value: 'TERLAMBAT', label: 'Terlambat' }
            ]}
          />

          {/* Step Saat Ini */}
          <UbeSelect
            value={stepFilter}
            onChange={v => setStepFilter(v as 'ALL' | StepBucketKey)}
            ariaLabel="Filter Step Saat Ini"
            className="w-full"
            options={[
              { value: 'ALL', label: 'Semua Step' },
              { value: '0', label: 'Belum Mulai (0/8)' },
              { value: '1', label: 'Step 1 – Menentukan Tema' },
              { value: '2', label: 'Step 2 – Analisa Kondisi' },
              { value: '3', label: 'Step 3 – Menetapkan Target' },
              { value: '4', label: 'Step 4 – Analisa Sebab Akibat' },
              { value: '5', label: 'Step 5 – Rencana Penanggulangan' },
              { value: '6', label: 'Step 6 – Penanggulangan' },
              { value: '7', label: 'Step 7 – Evaluasi Hasil' },
              { value: '8', label: 'Step 8 – Standarisasi' },
              { value: 'ABSTRAK', label: 'Abstrak – Final & Abstrak' }
            ]}
          />

          {/* Bulan Daftar */}
          <UbeSelect
            value={monthFilter}
            onChange={setMonthFilter}
            ariaLabel="Filter Bulan Pendaftaran"
            className="w-full"
            options={[
              { value: 'ALL', label: 'Semua Bulan' },
              ...MONTH_OPTIONS_ID.map(m => ({ value: String(m.value), label: m.label }))
            ]}
          />
        </div>

        {/* Filter Summary & Export Row */}
        <div className="pt-2.5 border-t border-[#E8E1EF] flex flex-wrap items-center justify-between gap-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#756B7D] tabular-nums">
            <span>
              Total tampil: <strong className="text-[#241B2B]">{filteredStats.total}</strong> dari{' '}
              {circles.length} Circle
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#15803D] font-semibold">{filteredStats.selesai} Selesai</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#4B1C75] font-semibold">{filteredStats.onTrack} On Track</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#BE123C] font-semibold">
              {filteredStats.terlambat} Terlambat
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-[#F8F5FC] hover:bg-[#F1EAF8] px-3 py-1.5 text-xs font-bold text-[#4B1C75] transition-colors"
              >
                <FilterX className="h-3.5 w-3.5" />
                <span>Reset Filter</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredCircles.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4B1C75] hover:bg-[#3D155F] disabled:opacity-50 px-3.5 py-1.5 text-xs font-bold text-white transition-colors whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Ekspor CSV ({filteredCircles.length})</span>
            </button>
          </div>
        </div>
      </section>

      {/* Complete Data Table */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white overflow-hidden">
        {filteredCircles.length === 0 ? (
          <div className="p-10 text-center space-y-2.5">
            <Search className="h-7 w-7 text-[#4B1C75] mx-auto" />
            <div className="text-sm font-bold text-[#241B2B]">
              Tidak ada Circle yang cocok dengan filter
            </div>
            <p className="text-xs text-[#756B7D]">
              Ubah kata kunci pencarian atau reset filter untuk melihat seluruh data Circle.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="rounded-xl bg-[#F1EAF8] hover:bg-[#DDC9EB] text-[#4B1C75] px-4 py-2 text-xs font-bold"
            >
              Reset Semua Filter
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                    <th className="py-3 pl-5 pr-2 w-10">No.</th>
                    <th
                      className={`py-3 px-3 ${
                        isHcDevPreview ? 'min-w-[220px]' : 'min-w-[200px]'
                      }`}
                    >
                      Circle &amp; Tema
                    </th>
                    <th
                      className={`py-3 px-3 ${
                        isHcDevPreview ? 'min-w-[148px]' : 'min-w-[140px]'
                      }`}
                    >
                      Unit Usaha (PIC)
                    </th>
                    <th
                      className={`py-3 px-3 ${
                        isHcDevPreview ? 'min-w-[152px]' : 'min-w-[140px]'
                      }`}
                    >
                      Ketua / Fasilitator
                    </th>
                    {!isHcDevPreview && (
                      <th className="py-3 px-3 min-w-[120px]">Tgl Daftar</th>
                    )}
                    {isHcDevPreview ? (
                      <th
                        className="py-3 px-3 min-w-[164px] whitespace-nowrap"
                        aria-sort={
                          progressSortDir === 'asc'
                            ? 'ascending'
                            : progressSortDir === 'desc'
                            ? 'descending'
                            : 'none'
                        }
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPrimarySortCol('progress');
                            setProgressSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
                          }}
                          aria-label={`Urutkan kolom Status Progres Step (${
                            progressSortDir === 'asc'
                              ? 'Ascending: progres terendah ke tertinggi'
                              : progressSortDir === 'desc'
                              ? 'Descending: progres tertinggi ke terendah'
                              : 'Belum diurutkan'
                          })`}
                          title={
                            progressSortDir === 'asc'
                              ? 'Urutan Progres: Ascending (0% → 100%). Klik untuk Descending.'
                              : progressSortDir === 'desc'
                              ? 'Urutan Progres: Descending (100% → 0%). Klik untuk Ascending.'
                              : 'Klik untuk mengurutkan berdasarkan Progres Step (Ascending / Descending)'
                          }
                          className="inline-flex items-center gap-1 font-bold text-[#4B1C75] hover:text-[#32114E] transition-colors cursor-pointer select-none"
                        >
                          <span>Status</span>
                          {progressSortDir === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5 text-[#4B1C75]" aria-hidden="true" />
                          ) : progressSortDir === 'desc' ? (
                            <ArrowDown className="h-3.5 w-3.5 text-[#4B1C75]" aria-hidden="true" />
                          ) : (
                            <ArrowUpDown
                              className="h-3.5 w-3.5 text-[#4B1C75]/55"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </th>
                    ) : (
                      <th className="py-3 px-3 min-w-[140px]">Step &amp; Progres</th>
                    )}
                    {isHcDevPreview ? (
                      <th
                        className="py-3 px-3 min-w-[120px] whitespace-nowrap"
                        aria-sort={
                          healthSortDir === 'asc'
                            ? 'ascending'
                            : healthSortDir === 'desc'
                            ? 'descending'
                            : 'none'
                        }
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPrimarySortCol('health');
                            setHealthSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
                          }}
                          aria-label={`Urutkan kolom Status Kesehatan (${
                            healthSortDir === 'asc'
                              ? 'Ascending: Terlambat ke Selesai'
                              : healthSortDir === 'desc'
                              ? 'Descending: Selesai ke Terlambat'
                              : 'Belum diurutkan'
                          })`}
                          title={
                            healthSortDir === 'asc'
                              ? 'Urutan Status: Ascending (Terlambat → On Track → Selesai). Klik untuk Descending.'
                              : healthSortDir === 'desc'
                              ? 'Urutan Status: Descending (Selesai → On Track → Terlambat). Klik untuk Ascending.'
                              : 'Klik untuk mengurutkan berdasarkan Status Kesehatan (Ascending / Descending)'
                          }
                          className="inline-flex items-center gap-1 font-bold text-[#4B1C75] hover:text-[#32114E] transition-colors cursor-pointer select-none"
                        >
                          <span>Status</span>
                          {healthSortDir === 'asc' ? (
                            <ArrowUp className="h-3.5 w-3.5 text-[#4B1C75]" aria-hidden="true" />
                          ) : healthSortDir === 'desc' ? (
                            <ArrowDown className="h-3.5 w-3.5 text-[#4B1C75]" aria-hidden="true" />
                          ) : (
                            <ArrowUpDown
                              className="h-3.5 w-3.5 text-[#4B1C75]/55"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </th>
                    ) : (
                      <th className="py-3 px-3 min-w-[130px]">Status Kesehatan</th>
                    )}
                    <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E1EF] text-xs">
                  {paginatedCircles.map((item, idx) => {
                    const rowNo = (safePage - 1) * PAGE_SIZE + idx + 1;
                    const h = evaluateCircleHealth(item, settings);
                    const bn = isHcDevPreview ? null : evaluateCircleBottleneck(item, settings);
                    const theme = getCircleSearchTheme(item);
                    const unit = getCirclePicUnit(item);
                    const isCopied = copiedPid === item.participation.participationId;
                    const stepText =
                      h.status === 'SELESAI'
                        ? 'Selesai (8/8)'
                        : h.stepsDone === 0
                        ? 'Belum Mulai (0/8)'
                        : `Step ${h.highestStep} · ${STEP_TITLES[h.highestStep] || ''}`;

                    return (
                      <tr
                        key={item.participation.participationId}
                        onClick={() => onOpenCircleDetail(item.participation.participationId)}
                        className="hover:bg-[#F8F5FC] cursor-pointer transition-colors group"
                      >
                        <td className="py-3 pl-5 pr-2 font-semibold text-[#756B7D] tabular-nums">
                          {rowNo}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-[#241B2B] group-hover:text-[#32114E]">
                            {item.participation.circleNameSnapshot}
                          </div>
                          <div className="text-[10.5px] font-mono text-[#756B7D]">
                            {item.participation.circleId} · {item.participation.classification || 'QCC'}
                          </div>
                          {theme && (
                            <div
                              className={`text-[11px] text-[#756B7D] mt-0.5 line-clamp-1 ${
                                isHcDevPreview ? 'max-w-[300px]' : 'max-w-[260px]'
                              }`}
                            >
                              {theme}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-[#241B2B]">{unit || '-'}</div>
                          <div className="text-[11px] text-[#756B7D]">
                            {item.participation.departemen || '-'}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-[#241B2B]">
                            {item.leaderEmployee?.namaLengkap ||
                              item.participation.leaderEmployeeId ||
                              '-'}
                          </div>
                          <div className="text-[11px] text-[#756B7D]">
                            Fas:{' '}
                            {item.facilitatorEmployee?.namaLengkap ||
                              item.participation.facilitatorEmployeeId ||
                              '-'}
                          </div>
                        </td>
                        {!isHcDevPreview && (
                          <td className="py-3 px-3 tabular-nums">
                            <div className="font-semibold text-[#241B2B]">
                              {formatIsoDateId(item.participation.createdAt)}
                            </div>
                            <div className="text-[11px] text-[#756B7D]">
                              {h.daysSinceRegister} hari lalu
                            </div>
                          </td>
                        )}
                        <td className="py-3 px-3">
                          <div
                            className={`font-semibold text-[#241B2B] truncate ${
                              isHcDevPreview ? 'max-w-[190px]' : 'max-w-[170px]'
                            }`}
                          >
                            {stepText}
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <div className="flex-1 h-2 rounded-full bg-[#E8E1EF] overflow-hidden max-w-[96px]">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${h.progressPct > 0 ? Math.max(8, h.progressPct) : 0}%`,
                                  backgroundColor:
                                    h.status === 'SELESAI'
                                      ? '#16A36A'
                                      : h.status === 'ON_TRACK'
                                      ? '#8B3FC7'
                                      : '#DC4C5A'
                                }}
                              />
                            </div>
                            <span className="text-[11px] font-bold text-[#241B2B] tabular-nums">
                              {h.progressPct}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${h.badgeCls}`}
                          >
                            {h.label}
                          </span>
                          {!isHcDevPreview && bn && (
                            <div className="text-[10.5px] text-[#756B7D] mt-0.5 truncate max-w-[160px]">
                              {bn.label}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={e => onCopyWaReminder(item, e)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                                isCopied
                                  ? 'border-[#BBF7D0] bg-[#E8F8F0] text-[#15803D]'
                                  : 'border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] text-[#4B1C75]'
                              }`}
                            >
                              {isCopied ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  <span>Tersalin</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>Salin WA</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                onOpenCircleDetail(item.participation.participationId);
                              }}
                              title="Lihat detail Risalah 8-Step (Read-Only)"
                              className="h-7 w-7 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F1EAF8] text-[#4B1C75] inline-flex items-center justify-center"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {totalPages > 1 && (
              <div className="px-5 py-3.5 border-t border-[#E8E1EF] bg-[#F8F5FC]/60 flex items-center justify-between gap-3 text-xs">
                <span className="text-[#756B7D] tabular-nums">
                  Halaman <strong className="text-[#241B2B]">{safePage}</strong> dari{' '}
                  <strong className="text-[#241B2B]">{totalPages}</strong> ({filteredCircles.length}{' '}
                  Circle)
                </span>
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    className="h-8 px-2.5 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F1EAF8] disabled:opacity-40 text-[#4B1C75] inline-flex items-center gap-1 font-semibold"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Sebelumnya</span>
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    className="h-8 px-2.5 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F1EAF8] disabled:opacity-40 text-[#4B1C75] inline-flex items-center gap-1 font-semibold"
                  >
                    <span>Berikutnya</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};
