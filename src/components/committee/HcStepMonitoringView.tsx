// src/components/committee/HcStepMonitoringView.tsx
// Perspective 2 for Committee HC (Pusat): Monitoring Per Step (0/8 Belum Mulai, Step 1–8, Selesai).
// Displays interactive distribution cards with HC target deadlines; clicking any Step filters the circle list below.

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Copy,
  Download,
  Eye,
  FilterX,
  Layers
} from 'lucide-react';
import type { GasReviewerCircleItem } from '../../services/gasApi';
import type { HcQccSettings } from '../../types/hcSettings';
import {
  STEP_TITLES,
  type StepBucketKey,
  evaluateCircleHealth,
  exportCirclesToCsv,
  formatIsoDateId,
  getCirclePicUnit,
  getCircleStepBucket
} from './circleHealthUtils';

interface HcStepMonitoringViewProps {
  circles: GasReviewerCircleItem[];
  settings: HcQccSettings;
  copiedPid: string | null;
  onOpenCircleDetail: (pid: string) => void;
  onCopyWaReminder: (circle: GasReviewerCircleItem, e?: React.MouseEvent) => void;
  onJumpToAllCirclesWithStep?: (bucket: StepBucketKey) => void;
  onNotice?: (message: string) => void;
}

interface StepDistributionItem {
  key: StepBucketKey;
  shortLabel: string;
  title: string;
  deadlineDate?: string;
  count: number;
  pct: number;
  onTrack: number;
  perluPerhatian: number;
  terlambat: number;
  selesai: number;
}

const ORDERED_BUCKETS: { key: StepBucketKey; shortLabel: string; title: string }[] = [
  { key: '0', shortLabel: '0/8', title: 'Belum Mulai Upload' },
  { key: '1', shortLabel: 'Step 1', title: STEP_TITLES[1] },
  { key: '2', shortLabel: 'Step 2', title: STEP_TITLES[2] },
  { key: '3', shortLabel: 'Step 3', title: STEP_TITLES[3] },
  { key: '4', shortLabel: 'Step 4', title: STEP_TITLES[4] },
  { key: '5', shortLabel: 'Step 5', title: STEP_TITLES[5] },
  { key: '6', shortLabel: 'Step 6', title: STEP_TITLES[6] },
  { key: '7', shortLabel: 'Step 7', title: STEP_TITLES[7] },
  { key: '8', shortLabel: 'Step 8', title: STEP_TITLES[8] },
  { key: 'SELESAI', shortLabel: 'Selesai', title: '8/8 Step & Lulus Review' }
];

export const HcStepMonitoringView: React.FC<HcStepMonitoringViewProps> = ({
  circles,
  settings,
  copiedPid,
  onOpenCircleDetail,
  onCopyWaReminder,
  onJumpToAllCirclesWithStep,
  onNotice
}) => {
  const [selectedBucket, setSelectedBucket] = useState<StepBucketKey | 'ALL'>('ALL');

  const distribution = useMemo<StepDistributionItem[]>(() => {
    const map = new Map<StepBucketKey, StepDistributionItem>();

    ORDERED_BUCKETS.forEach(def => {
      const stepSchedule =
        def.key !== '0' && def.key !== 'SELESAI'
          ? settings.stepSchedules.find(s => String(s.step) === def.key)
          : undefined;
      map.set(def.key, {
        key: def.key,
        shortLabel: def.shortLabel,
        title: def.title,
        deadlineDate: stepSchedule?.deadlineDate,
        count: 0,
        pct: 0,
        onTrack: 0,
        perluPerhatian: 0,
        terlambat: 0,
        selesai: 0
      });
    });

    circles.forEach(c => {
      const bucketKey = getCircleStepBucket(c, settings.sla);
      const entry = map.get(bucketKey);
      if (!entry) return;
      const health = evaluateCircleHealth(c, settings.sla);
      entry.count += 1;
      if (health.status === 'SELESAI') entry.selesai += 1;
      else if (health.status === 'ON_TRACK') entry.onTrack += 1;
      else if (health.status === 'PERLU_PERHATIAN') entry.perluPerhatian += 1;
      else entry.terlambat += 1;
    });

    const total = circles.length;
    return ORDERED_BUCKETS.map(def => {
      const entry = map.get(def.key)!;
      return {
        ...entry,
        pct: total > 0 ? Math.round((entry.count / total) * 100) : 0
      };
    });
  }, [circles, settings.sla, settings.stepSchedules]);

  const filteredCircles = useMemo(() => {
    if (selectedBucket === 'ALL') return circles;
    return circles.filter(c => getCircleStepBucket(c, settings.sla) === selectedBucket);
  }, [circles, selectedBucket, settings.sla]);

  const selectedMeta =
    selectedBucket === 'ALL'
      ? null
      : distribution.find(d => d.key === selectedBucket) || null;

  const handleExport = () => {
    const label = selectedMeta ? `step-${selectedMeta.key.toLowerCase()}` : 'semua-step';
    exportCirclesToCsv(filteredCircles, settings.sla, label);
    onNotice?.(
      `Berhasil mengekspor ${filteredCircles.length} data Circle (${
        selectedMeta ? `${selectedMeta.shortLabel} – ${selectedMeta.title}` : 'Semua Step'
      }) ke CSV.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Interactive Step Distribution Grid (10 buckets: 0/8, Step 1..8, Selesai) */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Layers className="h-5 w-5 text-[#4B1C75]" />
            <div>
              <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                Distribusi Progres Circle Per Step (0/8 – Step 8 &amp; Selesai)
              </h3>
              <p className="text-xs text-[#756B7D]">
                Klik kartu Step untuk memfilter daftar Circle yang berada di tahap tersebut.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {selectedBucket !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedBucket('ALL')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E1EF] bg-[#F8F5FC] hover:bg-[#F1EAF8] px-3 py-2 text-xs font-bold text-[#4B1C75] transition-colors"
              >
                <FilterX className="h-3.5 w-3.5" />
                <span>Tampilkan Semua Step</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExport}
              disabled={filteredCircles.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] disabled:opacity-50 px-3 py-2 text-xs font-bold text-[#4B1C75] transition-colors"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Ekspor CSV</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {distribution.map(item => {
            const isActive = selectedBucket === item.key;
            const isZero = item.key === '0';
            const isDone = item.key === 'SELESAI';

            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setSelectedBucket(prev => (prev === item.key ? 'ALL' : item.key))
                }
                aria-pressed={isActive}
                className={`rounded-2xl border p-3.5 text-left transition-all flex flex-col justify-between gap-2.5 cursor-pointer ${
                  isActive
                    ? 'border-[#8B3FC7] bg-[#F1EAF8] ring-2 ring-[#DDC9EB]'
                    : 'border-[#E8E1EF] bg-white hover:border-[#C5A4DD] hover:bg-[#F8F5FC]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-extrabold ${
                      isDone
                        ? 'text-[#15803D]'
                        : isZero
                        ? 'text-[#BE123C]'
                        : 'text-[#4B1C75]'
                    }`}
                  >
                    {isDone && <Award className="h-3.5 w-3.5" />}
                    <span>{item.shortLabel}</span>
                  </span>
                  <span className="text-[11px] font-bold text-[#756B7D] tabular-nums">
                    {item.pct}%
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="text-2xl font-extrabold text-[#241B2B] leading-none tabular-nums">
                    {item.count}{' '}
                    <span className="text-xs font-semibold text-[#756B7D]">Circle</span>
                  </div>
                  <div className="text-[11px] font-medium text-[#756B7D] line-clamp-2 min-h-[2.2em]">
                    {item.title}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E8E1EF] space-y-1">
                  {item.deadlineDate ? (
                    <div className="text-[10.5px] text-[#756B7D] tabular-nums">
                      Target: <strong className="text-[#241B2B]">{formatIsoDateId(item.deadlineDate)}</strong>
                    </div>
                  ) : (
                    <div className="text-[10.5px] text-[#756B7D]">
                      {isZero
                        ? `SLA Terlambat > ${settings.sla.lateDaysThreshold} hr`
                        : 'Seluruh 8-Step lulus'}
                    </div>
                  )}

                  {item.count > 0 && (
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold tabular-nums">
                      {item.selesai > 0 && (
                        <span className="text-[#15803D]">{item.selesai} Selesai</span>
                      )}
                      {item.onTrack > 0 && (
                        <span className="text-[#4B1C75]">{item.onTrack} On Track</span>
                      )}
                      {item.perluPerhatian > 0 && (
                        <span className="text-[#B45309]">{item.perluPerhatian} Perhatian</span>
                      )}
                      {item.terlambat > 0 && (
                        <span className="text-[#BE123C]">{item.terlambat} Terlambat</span>
                      )}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filtered Circle Table for Selected Step */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8E1EF] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[15px] font-extrabold text-[#241B2B]">
              {selectedMeta
                ? `Daftar Circle pada ${selectedMeta.shortLabel} — ${selectedMeta.title}`
                : 'Daftar Seluruh Circle (Semua Tahap Step)'}
            </h3>
            <p className="text-xs text-[#756B7D] tabular-nums">
              Menampilkan {filteredCircles.length} Circle
              {selectedMeta?.deadlineDate
                ? ` · Target deadline HC: ${formatIsoDateId(selectedMeta.deadlineDate)}`
                : ''}
            </p>
          </div>

          {selectedMeta && onJumpToAllCirclesWithStep && (
            <button
              type="button"
              onClick={() => onJumpToAllCirclesWithStep(selectedMeta.key)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4B1C75] hover:text-[#32114E] transition-colors"
            >
              <span>Buka di Data All Circle</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {filteredCircles.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Layers className="h-7 w-7 text-[#4B1C75] mx-auto" />
            <div className="text-sm font-bold text-[#241B2B]">
              Belum ada Circle di tahap ini
            </div>
            <p className="text-xs text-[#756B7D]">
              Pilih kartu Step lain di atas untuk melihat distribusi Circle lainnya.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                  <th className="py-3 pl-5 pr-2 w-10">No.</th>
                  <th className="py-3 px-3">Nama Circle</th>
                  <th className="py-3 px-3">Unit Usaha</th>
                  <th className="py-3 px-3">Step Saat Ini</th>
                  <th className="py-3 px-3">Usia Daftar</th>
                  <th className="py-3 px-3">Status Kesehatan</th>
                  <th className="py-3 pl-3 pr-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E1EF] text-xs">
                {filteredCircles.map((item, idx) => {
                  const h = evaluateCircleHealth(item, settings.sla);
                  const isCopied = copiedPid === item.participation.participationId;
                  const currentStepText =
                    h.status === 'SELESAI'
                      ? 'Selesai (8/8)'
                      : h.stepsDone === 0
                      ? 'Belum Mulai (0/8)'
                      : `Step ${h.highestStep} · ${STEP_TITLES[h.highestStep] || ''}`;

                  return (
                    <tr
                      key={item.participation.participationId}
                      onClick={() => onOpenCircleDetail(item.participation.participationId)}
                      className="hover:bg-[#F8F5FC] cursor-pointer transition-colors"
                    >
                      <td className="py-3 pl-5 pr-2 font-semibold text-[#756B7D] tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-[#241B2B]">
                          {item.participation.circleNameSnapshot}
                        </div>
                        <div className="text-[11px] text-[#756B7D]">
                          {item.participation.circleId} · {item.leaderEmployee?.namaLengkap || '-'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#241B2B]">
                          {getCirclePicUnit(item) || '-'}
                        </div>
                        <div className="text-[11px] text-[#756B7D]">
                          {item.participation.departemen || '-'}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#241B2B]">{currentStepText}</div>
                        <div className="text-[11px] text-[#756B7D] tabular-nums">
                          {h.stepsDone}/8 ({h.progressPct}%)
                        </div>
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <div className="font-semibold text-[#241B2B]">
                          {h.daysSinceRegister} hari
                        </div>
                        <div className="text-[11px] text-[#756B7D]">
                          {formatIsoDateId(item.participation.createdAt)}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${h.badgeCls}`}
                        >
                          {h.label}
                        </span>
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
                            title="Lihat Detail Read-Only"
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
        )}
      </section>
    </div>
  );
};
