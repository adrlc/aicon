// src/components/common/DashboardFilterCard.tsx
// Reusable Filter Dashboard card shared identically across Committee HC,
// Committee Unit Usaha, and Facilitator / Reviewer workspaces.
// Uniform palette: deep purple (#4A1D7E), Ube purple (#5B3E82), white, and neutral slate.

import React from 'react';
import { Filter, Lock } from 'lucide-react';
import { UbeSelect } from './UbeSelect';

export type DashboardPeriodeFilterValue = 'ALL' | 'Periode 1' | 'Periode 2';

export interface DashboardFilterCardProps {
  program: 'QCC' | 'QCP';
  onProgramChange?: (program: 'QCC' | 'QCP') => void;
  isQcpLocked?: boolean;
  programSwitcherDataTour?: string;
  selectedPeriode: DashboardPeriodeFilterValue;
  onPeriodeChange: (periode: DashboardPeriodeFilterValue) => void;
  selectedUnit: string;
  onUnitChange: (unit: string) => void;
  unitOptions: string[];
  unitPlaceholder?: string;
  isUnitLocked?: boolean;
  hasActiveFilter: boolean;
  onResetFilter: () => void;
}

export const DashboardFilterCard: React.FC<DashboardFilterCardProps> = ({
  program,
  onProgramChange,
  isQcpLocked = true,
  programSwitcherDataTour,
  selectedPeriode,
  onPeriodeChange,
  selectedUnit,
  onUnitChange,
  unitOptions,
  unitPlaceholder = 'Semua Unit (PIC)',
  isUnitLocked = false,
  hasActiveFilter,
  onResetFilter
}) => {
  const lockedUnitLabel = selectedUnit && selectedUnit !== 'ALL' ? selectedUnit : unitOptions[0] || unitPlaceholder;

  return (
    <section
      aria-label="Filter Dashboard"
      className="bg-white rounded-2xl border border-purple-100/90 shadow-sm p-3.5 sm:p-4 space-y-2.5"
    >
      {/* Row 1: Filter Header + Dynamic Status Badge + Reset Filter (Mobile top-right) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Filter className="h-3.5 w-3.5 text-[#5B3E82] shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold text-slate-700 truncate">
            Filter Dashboard:
          </span>
          {hasActiveFilter ? (
            <span className="inline-flex items-center rounded-full bg-[#F3EFF8] border border-[#D6C9E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#4A1D7E] shrink-0">
              Aktif
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-slate-50 border border-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 shrink-0">
              Default
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={!hasActiveFilter}
          onClick={onResetFilter}
          className="md:hidden rounded-full border border-purple-100 bg-white px-3.5 py-1.5 text-xs font-semibold transition-colors shrink-0 enabled:text-[#4A1D7E] enabled:hover:bg-[#F3EFF8] enabled:cursor-pointer disabled:text-purple-300 disabled:cursor-not-allowed"
        >
          Reset Filter
        </button>
      </div>

      {/* Row 2 & 3 on Mobile (< md) | Compact Horizontal Row on Desktop (md+) */}
      <div className="flex flex-col md:flex-row md:flex-wrap md:items-center md:justify-between gap-2.5 md:gap-3">
        <div className="flex flex-col md:flex-row md:flex-wrap md:items-center gap-2.5 w-full md:w-auto">
          {/* Segmented Program Switcher: QCC | 🔒 QCP */}
          <div
            role="tablist"
            aria-label="Pilih Program QCC atau QCP"
            data-tour={programSwitcherDataTour}
            className="grid h-10 md:h-9 w-full md:w-auto grid-cols-2 items-center rounded-full bg-[#F3EFF8] p-1 shrink-0"
          >
            {(['QCC', 'QCP'] as const).map(prog => {
              const isLocked = prog === 'QCP' && isQcpLocked;
              const isSelected = !isLocked && program === prog;
              return (
                <button
                  key={prog}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  disabled={isLocked}
                  aria-disabled={isLocked}
                  title={
                    isLocked
                      ? 'Program QCP sementara dikunci oleh manajemen'
                      : undefined
                  }
                  onClick={() => {
                    if (isLocked) return;
                    onProgramChange?.(prog);
                  }}
                  className={`flex h-full items-center justify-center gap-1 rounded-full px-4 text-xs tracking-tight transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3E82]/40 whitespace-nowrap ${
                    isLocked
                      ? 'bg-transparent text-slate-400 font-semibold cursor-not-allowed select-none'
                      : isSelected
                        ? 'bg-[#4A1D7E] text-white font-bold shadow-sm cursor-pointer'
                        : 'bg-transparent text-[#4A1D7E] font-semibold hover:text-[#3b1666] cursor-pointer'
                  }`}
                >
                  {isLocked && <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />}
                  <span>{prog}</span>
                </button>
              );
            })}
          </div>

          {/* 2 Equal-Width Dropdowns on Mobile | Inline on Desktop */}
          <div className="grid grid-cols-2 gap-2.5 md:flex md:items-center md:gap-2.5 w-full md:w-auto">
            <UbeSelect
              value={selectedPeriode}
              onChange={val => onPeriodeChange(val as DashboardPeriodeFilterValue)}
              ariaLabel={`Filter Periode ${program}`}
              className="w-full md:w-40 min-w-0"
              buttonClassName="!h-9 !rounded-full !text-xs !font-medium !border-slate-200 !bg-white !text-slate-800 hover:!bg-slate-50 !px-3.5 focus:!border-[#5B3E82]"
              options={[
                { value: 'ALL', label: 'Semua Periode' },
                { value: 'Periode 1', label: 'Periode 1' },
                { value: 'Periode 2', label: 'Periode 2' }
              ]}
            />

            {isUnitLocked ? (
              <div
                aria-label="Unit Kerja Terkunci"
                title={`Akses terkunci pada unit ${lockedUnitLabel}`}
                className="h-9 w-full md:w-auto md:min-w-[168px] md:max-w-[220px] rounded-full border border-slate-200 bg-slate-50 px-3.5 text-xs font-medium text-slate-600 flex items-center justify-between gap-2 cursor-not-allowed select-none min-w-0"
              >
                <span className="truncate">{lockedUnitLabel}</span>
                <Lock className="h-3 w-3 text-slate-400 shrink-0" aria-hidden="true" />
              </div>
            ) : (
              <UbeSelect
                value={selectedUnit}
                onChange={onUnitChange}
                ariaLabel="Filter Unit"
                alignMenu="right"
                className="w-full md:w-52 min-w-0"
                buttonClassName="!h-9 !rounded-full !text-xs !font-medium !border-slate-200 !bg-white !text-slate-800 hover:!bg-slate-50 !px-3.5 focus:!border-[#5B3E82]"
                options={[
                  { value: 'ALL', label: unitPlaceholder },
                  ...unitOptions.map(u => ({ value: u, label: u }))
                ]}
              />
            )}
          </div>
        </div>

        {/* Desktop Right Side Action: Reset Filter */}
        <button
          type="button"
          disabled={!hasActiveFilter}
          onClick={onResetFilter}
          className="hidden md:inline-flex items-center justify-center rounded-full border border-purple-100 bg-white px-3.5 py-1.5 text-xs font-semibold transition-colors shrink-0 enabled:text-[#4A1D7E] enabled:hover:bg-[#F3EFF8] enabled:cursor-pointer disabled:text-purple-300 disabled:cursor-not-allowed"
        >
          Reset Filter
        </button>
      </div>
    </section>
  );
};
