// src/components/committee/MonitoringFacilitatorSection.tsx
// Read-only Monitoring Facilitator section strictly for the Business Unit Committee Dashboard.
// Placed between Monitoring Circle and Progres per Circle.

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import type { GasReviewerCircleItem } from '../../services/gasApi';
import type { HcQccSettings } from '../../types/hcSettings';
import { formatProgressPct } from '../../utils/risalahDocumentVersioning';
import { evaluateCircleHealth } from './circleHealthUtils';
import {
  type FacilitatorMonitoringSummary,
  buildFacilitatorMonitoringSummaries
} from '../../utils/facilitatorMonitoring';

const DASHBOARD_FACILITATOR_LIMIT = 10;

// Explicit category ranking for Monitoring Facilitator Status sorting
// Ascending (default attention priority): TERLAMBAT -> ON_TRACK -> SELESAI
// Descending (reversed): SELESAI -> ON_TRACK -> TERLAMBAT
// Unknown/unmapped statuses are never dropped and are placed consistently last (rank 99).
const FACILITATOR_STATUS_ORDER_ASC: Record<string, number> = {
  TERLAMBAT: 0,
  ON_TRACK: 1,
  SELESAI: 2
};
const FACILITATOR_STATUS_ORDER_DESC: Record<string, number> = {
  SELESAI: 0,
  ON_TRACK: 1,
  TERLAMBAT: 2
};

function getFacilitatorStatusSortRank(status: string, dir: 'asc' | 'desc'): number {
  const rankMap = dir === 'asc' ? FACILITATOR_STATUS_ORDER_ASC : FACILITATOR_STATUS_ORDER_DESC;
  return Object.prototype.hasOwnProperty.call(rankMap, status) ? rankMap[status] : 99;
}

interface MonitoringFacilitatorSectionProps {
  scopedCircles: GasReviewerCircleItem[];
  hcSettings: HcQccSettings;
  unitLabel: string;
  copiedPid: string | null;
  onCopyWaReminder: (circle: GasReviewerCircleItem, e?: React.MouseEvent) => void;
  onOpenCircleDetail: (participationId: string) => void;
  /** Scoped flag strictly for Business Unit Committee Dev Preview Workspace */
  isBuDevPreview?: boolean;
}

export const MonitoringFacilitatorSection: React.FC<MonitoringFacilitatorSectionProps> = ({
  scopedCircles,
  hcSettings,
  unitLabel,
  copiedPid,
  onCopyWaReminder,
  onOpenCircleDetail,
  isBuDevPreview = false
}) => {
  const [selectedFacilitatorKey, setSelectedFacilitatorKey] = useState<string | null>(null);
  const [showAllModal, setShowAllModal] = useState(false);
  const [statusSortDir, setStatusSortDir] = useState<'asc' | 'desc'>('asc');

  // Pure read-only aggregation sorted strictly Terlambat -> On Track -> Selesai
  // preserving relative order from existing data for equal statuses.
  const allSummaries = useMemo(
    () => buildFacilitatorMonitoringSummaries(scopedCircles, hcSettings),
    [scopedCircles, hcSettings]
  );

  // Apply independent Status sorting across the ENTIRE Facilitator dataset before slicing top 10
  const sortedAllSummaries = useMemo(() => {
    if (!isBuDevPreview) return allSummaries;
    return allSummaries
      .map((item, originalIndex) => ({ item, originalIndex }))
      .sort((a, b) => {
        const diff =
          getFacilitatorStatusSortRank(a.item.status, statusSortDir) -
          getFacilitatorStatusSortRank(b.item.status, statusSortDir);
        if (diff !== 0) return diff;
        return a.originalIndex - b.originalIndex;
      })
      .map(entry => entry.item);
  }, [allSummaries, isBuDevPreview, statusSortDir]);

  // Dashboard shows max 10 Facilitators from the fully sorted dataset
  const dashboardSummaries = useMemo(
    () => sortedAllSummaries.slice(0, DASHBOARD_FACILITATOR_LIMIT),
    [sortedAllSummaries]
  );

  // Resolve live selected Facilitator so period/data updates stay in sync
  const selectedFacilitator = useMemo(
    () =>
      selectedFacilitatorKey
        ? allSummaries.find(s => s.facilitatorKey === selectedFacilitatorKey) || null
        : null,
    [allSummaries, selectedFacilitatorKey]
  );

  useEffect(() => {
    if (!selectedFacilitatorKey && !showAllModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedFacilitatorKey) {
          setSelectedFacilitatorKey(null);
        } else if (showAllModal) {
          setShowAllModal(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedFacilitatorKey, showAllModal]);

  const renderFacilitatorTable = (rows: FacilitatorMonitoringSummary[]) => (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
            <th className="py-3 pl-6 pr-2 w-12">No.</th>
            <th className="py-3 px-3 min-w-[168px]">Nama Facilitator</th>
            <th className="py-3 px-3 min-w-[128px]">Departemen</th>
            <th className="py-3 px-3 text-center whitespace-nowrap">Total Circle</th>
            <th className="py-3 px-3 min-w-[184px]">Progres Circle</th>
            {isBuDevPreview ? (
              <th
                className="py-3 px-3 whitespace-nowrap"
                aria-sort={statusSortDir === 'asc' ? 'ascending' : 'descending'}
              >
                <button
                  type="button"
                  onClick={() => setStatusSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'))}
                  aria-label={`Urutkan kolom Status Monitoring Facilitator (${
                    statusSortDir === 'asc'
                      ? 'Ascending: Terlambat ke Selesai'
                      : 'Descending: Selesai ke Terlambat'
                  })`}
                  title={
                    statusSortDir === 'asc'
                      ? 'Urutan Status: Ascending (Terlambat → On Track → Selesai). Klik untuk Descending.'
                      : 'Urutan Status: Descending (Selesai → On Track → Terlambat). Klik untuk Ascending.'
                  }
                  className="inline-flex items-center gap-1 font-bold text-[#4B1C75] hover:text-[#32114E] transition-colors cursor-pointer select-none"
                >
                  <span>Status</span>
                  {statusSortDir === 'asc' ? (
                    <ArrowUp className="h-3.5 w-3.5 text-[#4B1C75]" aria-hidden="true" />
                  ) : (
                    <ArrowDown className="h-3.5 w-3.5 text-[#4B1C75]" aria-hidden="true" />
                  )}
                </button>
              </th>
            ) : (
              <th className="py-3 px-3 whitespace-nowrap">Status Pendampingan</th>
            )}
            <th
              className={`py-3 text-right whitespace-nowrap ${
                isBuDevPreview ? 'pl-3 pr-6' : 'px-3'
              }`}
            >
              Tindak Lanjut
            </th>
            {!isBuDevPreview && (
              <th className="py-3 pl-2 pr-6 text-right whitespace-nowrap" aria-label="Lihat Detail" />
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E8E1EF] text-xs">
          {rows.map((item, idx) => {
            const primaryCircle = item.circles[0] || null;
            const isCopied = Boolean(
              primaryCircle && copiedPid === primaryCircle.participation.participationId
            );

            return (
              <tr
                key={item.facilitatorKey}
                onClick={() => setSelectedFacilitatorKey(item.facilitatorKey)}
                tabIndex={isBuDevPreview ? 0 : undefined}
                title={
                  isBuDevPreview
                    ? `Klik baris untuk melihat detail ${item.facilitatorName}`
                    : undefined
                }
                onKeyDown={
                  isBuDevPreview
                    ? e => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedFacilitatorKey(item.facilitatorKey);
                        }
                      }
                    : undefined
                }
                className="hover:bg-[#F8F5FC] cursor-pointer transition-colors group focus:outline-none focus-visible:bg-[#F8F5FC]"
              >
                <td className="py-4 pl-6 pr-2 font-semibold text-[#756B7D] tabular-nums">
                  {idx + 1}
                </td>

                <td className="py-4 px-3">
                  <div className="font-bold text-[#241B2B] group-hover:text-[#32114E]">
                    {item.facilitatorName}
                  </div>
                  {item.employeeId && (
                    <div className="text-[10px] font-mono text-[#756B7D]">
                      {item.employeeId}
                    </div>
                  )}
                </td>

                <td className="py-4 px-3 text-[#756B7D] font-medium">
                  {item.departmentLabel}
                </td>

                <td className="py-4 px-3 text-center">
                  <span className="inline-flex items-center justify-center rounded-lg border border-[#E8E1EF] bg-[#F8F5FD] px-2.5 py-1 text-[11px] font-bold text-[#241B2B] tabular-nums whitespace-nowrap">
                    {item.totalCircles} Circle
                  </span>
                </td>

                <td className="py-4 px-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                      <span className="font-bold text-[#241B2B]">
                        {item.completedCount}/{item.totalCircles} Circle
                      </span>
                      <span className="font-bold text-[#16A36A]">
                        {formatProgressPct(item.completionPct)}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-[#E8E1EF] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#16A36A] transition-all duration-500"
                        style={{
                          width: `${
                            item.completionPct > 0 ? Math.max(6, item.completionPct) : 0
                          }%`
                        }}
                      />
                    </div>
                  </div>
                </td>

                <td className="py-4 px-3">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${item.statusBadgeCls}`}
                  >
                    {item.status === 'SELESAI' && <Check className="h-3 w-3" />}
                    {item.status === 'ON_TRACK' && <CheckCircle2 className="h-3 w-3" />}
                    {item.status === 'TERLAMBAT' && <AlertTriangle className="h-3 w-3" />}
                    <span>{item.statusLabel}</span>
                  </span>
                </td>

                <td className={`py-4 text-right ${isBuDevPreview ? 'pl-3 pr-6' : 'px-3'}`}>
                  {primaryCircle ? (
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        onCopyWaReminder(primaryCircle, e);
                      }}
                      title={`Salin pesan pengingat WhatsApp untuk Fasilitator ${item.facilitatorName}`}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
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
                  ) : (
                    <span className="text-[11px] text-[#756B7D]">-</span>
                  )}
                </td>

                {!isBuDevPreview && (
                  <td className="py-4 pl-2 pr-6 text-right">
                    <button
                      type="button"
                      onClick={e => {
                        e.stopPropagation();
                        setSelectedFacilitatorKey(item.facilitatorKey);
                      }}
                      title={`Lihat daftar seluruh Circle binaan ${item.facilitatorName}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F1EAF8] hover:border-[#DDC9EB] px-2.5 py-1 text-[11px] font-bold text-[#4B1C75] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Lihat Detail</span>
                    </button>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <section
        aria-label={`Monitoring Facilitator – ${unitLabel}`}
        className="rounded-2xl border border-[#E8E1EF] bg-white shadow-2xs overflow-hidden"
      >
        {/* Header — consistent with Monitoring Circle (Lihat Semua + ArrowRight on right) */}
        <div className="px-6 py-4 flex items-center justify-between gap-4 border-b border-[#E8E1EF]">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserCheck className="h-5 w-5 text-[#4B1C75] shrink-0" />
            <h3 className="text-[15px] font-extrabold text-[#241B2B] truncate">
              Monitoring Facilitator – {unitLabel}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowAllModal(true)}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#4B1C75] hover:text-[#32114E] transition-colors shrink-0 cursor-pointer"
          >
            <span>Lihat Semua</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Table Body / Empty State (Max 10 Facilitators on Dashboard) */}
        {dashboardSummaries.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <UserCheck className="h-8 w-8 text-[#4B1C75] mx-auto" />
            <div className="text-sm font-bold text-[#241B2B]">
              Belum Ada Facilitator Terdaftar untuk {unitLabel}
            </div>
            <p className="text-xs text-[#756B7D]">
              Ringkasan pendampingan Facilitator akan tampil otomatis sesuai penugasan Circle aktif.
            </p>
          </div>
        ) : (
          renderFacilitatorTable(dashboardSummaries)
        )}
      </section>

      {/* Full List View Modal when clicking "Lihat Semua" */}
      {showAllModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="all-facilitators-modal-title"
          className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[#1F122B]/55 backdrop-blur-[2px]"
          onClick={() => setShowAllModal(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-5xl max-h-[86vh] rounded-2xl border border-[#E8E1EF] bg-white shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#E8E1EF] bg-[#F8F5FD] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-xl bg-[#4B1C75] text-white flex items-center justify-center shrink-0">
                  <UserCheck className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <h4
                    id="all-facilitators-modal-title"
                    className="text-base font-extrabold text-[#241B2B] truncate"
                  >
                    Daftar Lengkap Monitoring Facilitator – {unitLabel}
                  </h4>
                  <p className="text-xs text-[#756B7D]">
                    {isBuDevPreview && statusSortDir === 'desc'
                      ? 'Menampilkan seluruh Facilitator unit berdasarkan urutan status: Selesai → On Track → Terlambat'
                      : 'Menampilkan seluruh Facilitator unit berdasarkan prioritas status: Terlambat → On Track → Selesai'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup daftar Monitoring Facilitator"
                onClick={() => setShowAllModal(false)}
                className="h-8 w-8 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F1EAF8] text-[#4B1C75] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {sortedAllSummaries.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <UserCheck className="h-8 w-8 text-[#4B1C75] mx-auto" />
                  <div className="text-sm font-bold text-[#241B2B]">
                    Belum Ada Facilitator Terdaftar untuk {unitLabel}
                  </div>
                </div>
              ) : (
                renderFacilitatorTable(sortedAllSummaries)
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#E8E1EF] bg-[#FCFAFE] flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowAllModal(false)}
                className="rounded-xl bg-[#4B1C75] hover:bg-[#32114E] text-white px-5 py-2 text-xs font-bold transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detail Daftar Seluruh Circle Binaan Facilitator (existing detail function preserved) */}
      {selectedFacilitator && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="facilitator-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F122B]/55 backdrop-blur-[2px]"
          onClick={() => setSelectedFacilitatorKey(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[85vh] rounded-2xl border border-[#E8E1EF] bg-white shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-[#E8E1EF] bg-[#F8F5FD] flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="h-10 w-10 rounded-xl bg-[#4B1C75] text-white flex items-center justify-center shrink-0">
                  <UserCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h4
                    id="facilitator-detail-title"
                    className="text-base font-extrabold text-[#241B2B] truncate"
                  >
                    {selectedFacilitator.facilitatorName}
                  </h4>
                  <p className="text-xs text-[#756B7D] mt-0.5 truncate">
                    {selectedFacilitator.departmentLabel} · {unitLabel}
                    {selectedFacilitator.employeeId ? ` · ${selectedFacilitator.employeeId}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup detail Facilitator"
                onClick={() => setSelectedFacilitatorKey(null)}
                className="h-8 w-8 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F1EAF8] text-[#4B1C75] inline-flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Summary KPI Strip */}
            <div className="px-6 py-4 border-b border-[#E8E1EF] grid grid-cols-1 sm:grid-cols-3 gap-4 bg-white">
              <div className="rounded-xl border border-[#E8E1EF] bg-[#FCFAFE] p-3">
                <div className="text-[11px] font-medium text-[#756B7D]">Total Circle</div>
                <div className="mt-1 text-base font-extrabold text-[#241B2B] tabular-nums">
                  {selectedFacilitator.totalCircles} Circle
                </div>
              </div>
              <div className="rounded-xl border border-[#E8E1EF] bg-[#FCFAFE] p-3">
                <div className="text-[11px] font-medium text-[#756B7D]">Progres Circle</div>
                <div className="mt-1 text-base font-extrabold text-[#16A36A] tabular-nums">
                  {selectedFacilitator.completedCount}/{selectedFacilitator.totalCircles} Circle{' '}
                  <span className="text-xs font-bold">
                    ({formatProgressPct(selectedFacilitator.completionPct)})
                  </span>
                </div>
              </div>
              <div className="rounded-xl border border-[#E8E1EF] bg-[#FCFAFE] p-3">
                <div className="text-[11px] font-medium text-[#756B7D]">Status Pendampingan</div>
                <div className="mt-1">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${selectedFacilitator.statusBadgeCls}`}
                  >
                    {selectedFacilitator.status === 'SELESAI' && <Check className="h-3 w-3" />}
                    {selectedFacilitator.status === 'ON_TRACK' && (
                      <CheckCircle2 className="h-3 w-3" />
                    )}
                    {selectedFacilitator.status === 'TERLAMBAT' && (
                      <AlertTriangle className="h-3 w-3" />
                    )}
                    <span>{selectedFacilitator.statusLabel}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Mentored Circles List */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#241B2B]">
                  <Users className="h-4 w-4 text-[#4B1C75]" />
                  <span>Daftar Seluruh Circle Binaan ({selectedFacilitator.circles.length})</span>
                </div>
                <span className="text-[11px] text-[#756B7D]">
                  Urutan prioritas: Terlambat → On Track → Selesai
                </span>
              </div>

              <div className="rounded-xl border border-[#E8E1EF] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                      <th className="py-2.5 pl-4 pr-2 w-10">No.</th>
                      <th className="py-2.5 px-3">Nama Circle</th>
                      <th className="py-2.5 px-3">Departemen</th>
                      <th className="py-2.5 px-3 min-w-[140px]">Progres 8-Step</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 pl-3 pr-4 text-right">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E1EF] text-xs">
                    {selectedFacilitator.circles.map((circle, cIdx) => {
                      const h = evaluateCircleHealth(circle, hcSettings);
                      const leaderName =
                        circle.leaderEmployee?.namaLengkap ||
                        circle.leaderEmployee?.namaPanggilan ||
                        circle.participation.leaderEmployeeId ||
                        '-';
                      return (
                        <tr
                          key={circle.participation.participationId}
                          onClick={() => {
                            setSelectedFacilitatorKey(null);
                            setShowAllModal(false);
                            onOpenCircleDetail(circle.participation.participationId);
                          }}
                          className="hover:bg-[#F8F5FC] cursor-pointer transition-colors group"
                        >
                          <td className="py-3 pl-4 pr-2 font-semibold text-[#756B7D] tabular-nums">
                            {cIdx + 1}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-bold text-[#241B2B] group-hover:text-[#32114E]">
                              {circle.participation.circleNameSnapshot}
                            </div>
                            <div className="text-[10.5px] text-[#756B7D]">
                              Leader: {leaderName} · {circle.members.length} Anggota
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[#756B7D] font-medium">
                            {circle.participation.departemen || '-'}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 rounded-full bg-[#E8E1EF] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-[#8B3FC7]"
                                  style={{
                                    width: `${
                                      h.progressPct > 0 ? Math.max(6, h.progressPct) : 0
                                    }%`
                                  }}
                                />
                              </div>
                              <span className="text-[11px] font-bold text-[#241B2B] tabular-nums whitespace-nowrap">
                                {formatProgressPct(h.progressPct)}{' '}
                                <span className="font-medium text-[#756B7D]">
                                  ({h.stepsDone}/8)
                                </span>
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${h.badgeCls}`}
                            >
                              {h.status === 'SELESAI' && <Check className="h-3 w-3" />}
                              {h.status === 'ON_TRACK' && <CheckCircle2 className="h-3 w-3" />}
                              {h.status === 'TERLAMBAT' && <AlertTriangle className="h-3 w-3" />}
                              <span>{h.label}</span>
                            </span>
                          </td>
                          <td className="py-3 pl-3 pr-4 text-right">
                            <button
                              type="button"
                              onClick={e => {
                                e.stopPropagation();
                                setSelectedFacilitatorKey(null);
                                setShowAllModal(false);
                                onOpenCircleDetail(circle.participation.participationId);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] px-2.5 py-1 text-[11px] font-bold text-[#4B1C75] whitespace-nowrap cursor-pointer"
                            >
                              <span>Buka</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-[#E8E1EF] bg-[#FCFAFE] flex items-center justify-end">
              <button
                type="button"
                onClick={() => setSelectedFacilitatorKey(null)}
                className="rounded-xl bg-[#4B1C75] hover:bg-[#32114E] text-white px-5 py-2 text-xs font-bold transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default MonitoringFacilitatorSection;
