// src/components/committee/HcMonthlyMonitoringView.tsx
// Perspective 1 for Committee HC (Pusat): Monitoring Per Bulan (Jan–Des).
// Supports filtering by registration month or activity month, displays monthly trend summary
// (registered count, uploaded risalah count, health distribution), and lists matching circles.

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  Eye,
  FileUp,
  Users
} from 'lucide-react';
import type { GasReviewerCircleItem } from '../../services/gasApi';
import type { HcQccSettings } from '../../types/hcSettings';
import { UbeSelect } from '../common/UbeSelect';
import {
  MONTH_OPTIONS_ID,
  evaluateCircleHealth,
  exportCirclesToCsv,
  formatIsoDateId,
  getCirclePicUnit,
  getCircleRelevantDate
} from './circleHealthUtils';

interface HcMonthlyMonitoringViewProps {
  circles: GasReviewerCircleItem[];
  settings: HcQccSettings;
  copiedPid: string | null;
  onOpenCircleDetail: (pid: string) => void;
  onCopyWaReminder: (circle: GasReviewerCircleItem, e?: React.MouseEvent) => void;
  onNotice?: (message: string) => void;
}

type MonthFilterMode = 'registration' | 'activity';

interface MonthlyBucketRow {
  monthIndex: number;
  short: string;
  label: string;
  total: number;
  uploadedCount: number;
  selesai: number;
  onTrack: number;
  perluPerhatian: number;
  terlambat: number;
}

export const HcMonthlyMonitoringView: React.FC<HcMonthlyMonitoringViewProps> = ({
  circles,
  settings,
  copiedPid,
  onOpenCircleDetail,
  onCopyWaReminder,
  onNotice
}) => {
  const [dateMode, setDateMode] = useState<MonthFilterMode>('registration');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL'); // 'ALL' or '0'..'11'
  const [selectedYear, setSelectedYear] = useState<string>('ALL');

  const availableYears = useMemo(() => {
    const set = new Set<number>();
    circles.forEach(c => {
      const d = getCircleRelevantDate(c, dateMode);
      if (d) set.add(d.getFullYear());
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [circles, dateMode]);

  const yearScopedCircles = useMemo(() => {
    if (selectedYear === 'ALL') return circles;
    const yr = Number(selectedYear);
    return circles.filter(c => {
      const d = getCircleRelevantDate(c, dateMode);
      return d ? d.getFullYear() === yr : false;
    });
  }, [circles, dateMode, selectedYear]);

  // 12-month trend summary
  const monthlyTrend = useMemo<MonthlyBucketRow[]>(() => {
    const rows: MonthlyBucketRow[] = MONTH_OPTIONS_ID.map(m => ({
      monthIndex: m.value,
      short: m.short,
      label: m.label,
      total: 0,
      uploadedCount: 0,
      selesai: 0,
      onTrack: 0,
      perluPerhatian: 0,
      terlambat: 0
    }));

    yearScopedCircles.forEach(c => {
      const d = getCircleRelevantDate(c, dateMode);
      if (!d) return;
      const bucket = rows[d.getMonth()];
      if (!bucket) return;

      const health = evaluateCircleHealth(c, settings.sla);
      bucket.total += 1;
      if (health.stepsDone > 0) bucket.uploadedCount += 1;

      if (health.status === 'SELESAI') bucket.selesai += 1;
      else if (health.status === 'ON_TRACK') bucket.onTrack += 1;
      else if (health.status === 'PERLU_PERHATIAN') bucket.perluPerhatian += 1;
      else bucket.terlambat += 1;
    });

    return rows;
  }, [yearScopedCircles, dateMode, settings.sla]);

  const maxMonthTotal = useMemo(
    () => Math.max(1, ...monthlyTrend.map(m => m.total)),
    [monthlyTrend]
  );

  const filteredCircles = useMemo(() => {
    if (selectedMonth === 'ALL') return yearScopedCircles;
    const mIdx = Number(selectedMonth);
    return yearScopedCircles.filter(c => {
      const d = getCircleRelevantDate(c, dateMode);
      return d ? d.getMonth() === mIdx : false;
    });
  }, [yearScopedCircles, dateMode, selectedMonth]);

  const summary = useMemo(() => {
    let uploaded = 0;
    let selesai = 0;
    let onTrack = 0;
    let perluPerhatian = 0;
    let terlambat = 0;

    filteredCircles.forEach(c => {
      const h = evaluateCircleHealth(c, settings.sla);
      if (h.stepsDone > 0) uploaded += 1;
      if (h.status === 'SELESAI') selesai += 1;
      else if (h.status === 'ON_TRACK') onTrack += 1;
      else if (h.status === 'PERLU_PERHATIAN') perluPerhatian += 1;
      else terlambat += 1;
    });

    return {
      total: filteredCircles.length,
      uploaded,
      selesai,
      onTrack,
      perluPerhatian,
      terlambat
    };
  }, [filteredCircles, settings.sla]);

  const activeMonthLabel =
    selectedMonth === 'ALL'
      ? 'Semua Bulan (Jan – Des)'
      : MONTH_OPTIONS_ID.find(m => String(m.value) === selectedMonth)?.label || 'Bulan Terpilih';

  const handleExport = () => {
    const scope = `per-bulan-${dateMode}-${
      selectedMonth === 'ALL' ? 'all' : activeMonthLabel.toLowerCase()
    }`;
    exportCirclesToCsv(filteredCircles, settings.sla, scope);
    onNotice?.(
      `Berhasil mengekspor ${filteredCircles.length} data Circle (${activeMonthLabel}) ke CSV.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Control Toolbar */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Basis Bulan Monitoring"
            className="inline-flex items-center p-1 rounded-xl bg-[#F8F5FC] border border-[#E8E1EF]"
          >
            <button
              type="button"
              onClick={() => setDateMode('registration')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                dateMode === 'registration'
                  ? 'bg-[#4B1C75] text-white'
                  : 'text-[#756B7D] hover:text-[#241B2B]'
              }`}
            >
              Bulan Pendaftaran
            </button>
            <button
              type="button"
              onClick={() => setDateMode('activity')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                dateMode === 'activity'
                  ? 'bg-[#4B1C75] text-white'
                  : 'text-[#756B7D] hover:text-[#241B2B]'
              }`}
            >
              Bulan Aktivitas Terakhir
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {availableYears.length > 1 && (
            <UbeSelect
              value={selectedYear}
              onChange={setSelectedYear}
              ariaLabel="Filter Tahun"
              className="w-36"
              options={[
                { value: 'ALL', label: 'Semua Tahun' },
                ...availableYears.map(y => ({ value: String(y), label: `Tahun ${y}` }))
              ]}
            />
          )}

          <UbeSelect
            value={selectedMonth}
            onChange={setSelectedMonth}
            ariaLabel="Filter Bulan"
            className="w-48"
            options={[
              { value: 'ALL', label: 'Semua Bulan (Jan–Des)' },
              ...MONTH_OPTIONS_ID.map(m => ({ value: String(m.value), label: m.label }))
            ]}
          />

          <button
            type="button"
            onClick={handleExport}
            disabled={filteredCircles.length === 0}
            className="h-11 inline-flex items-center gap-1.5 rounded-xl border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] disabled:opacity-50 px-3.5 text-xs font-bold text-[#4B1C75] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor CSV</span>
          </button>
        </div>
      </section>

      {/* Dynamic Health Summary Cards for Selected Period */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
        <div className="rounded-2xl border border-[#E8E1EF] bg-white p-3.5 flex flex-col justify-between gap-1.5">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" />
            </div>
            <span className="text-2xl font-extrabold text-[#241B2B] leading-none tabular-nums">
              {summary.total}
            </span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#241B2B]">Terdaftar</div>
            <div className="text-[10.5px] text-[#756B7D] truncate">{activeMonthLabel}</div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E1EF] bg-white p-3.5 flex flex-col justify-between gap-1.5">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#EEF6FF] text-[#2599AD] flex items-center justify-center shrink-0">
              <FileUp className="h-4 w-4" />
            </div>
            <span className="text-2xl font-extrabold text-[#2599AD] leading-none tabular-nums">
              {summary.uploaded}
            </span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#241B2B]">Upload Risalah</div>
            <div className="text-[10.5px] text-[#756B7D] tabular-nums">
              {summary.total > 0 ? Math.round((summary.uploaded / summary.total) * 100) : 0}% dari
              total
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E1EF] bg-white p-3.5 flex flex-col justify-between gap-1.5">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#E8F8F0] text-[#16A36A] flex items-center justify-center shrink-0">
              <Award className="h-4 w-4" />
            </div>
            <span className="text-2xl font-extrabold text-[#16A36A] leading-none tabular-nums">
              {summary.selesai}
            </span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#241B2B]">Selesai</div>
            <div className="text-[10.5px] text-[#756B7D]">8/8 Step &amp; Lulus</div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E1EF] bg-white p-3.5 flex flex-col justify-between gap-1.5">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#F1EAF8] text-[#8B3FC7] flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <span className="text-2xl font-extrabold text-[#8B3FC7] leading-none tabular-nums">
              {summary.onTrack}
            </span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#241B2B]">On Track</div>
            <div className="text-[10.5px] text-[#756B7D]">
              Berprogres / &lt; {settings.sla.warningDaysThreshold} hr
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E1EF] bg-white p-3.5 flex flex-col justify-between gap-1.5">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#FEF5E7] text-[#D9820B] flex items-center justify-center shrink-0">
              <Clock className="h-4 w-4" />
            </div>
            <span className="text-2xl font-extrabold text-[#D9820B] leading-none tabular-nums">
              {summary.perluPerhatian}
            </span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#241B2B]">Perlu Perhatian</div>
            <div className="text-[10.5px] text-[#756B7D]">
              Revisi / &ge; {settings.sla.warningDaysThreshold} hr
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8E1EF] bg-white p-3.5 flex flex-col justify-between gap-1.5">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#FDECEF] text-[#DC4C5A] flex items-center justify-center shrink-0">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <span className="text-2xl font-extrabold text-[#DC4C5A] leading-none tabular-nums">
              {summary.terlambat}
            </span>
          </div>
          <div>
            <div className="text-[11px] font-bold text-[#241B2B]">Terlambat</div>
            <div className="text-[10.5px] text-[#756B7D]">
              &gt; {settings.sla.lateDaysThreshold} hr (0/8)
            </div>
          </div>
        </div>
      </section>

      {/* 12-Month Trend Matrix (Interactive Row Click to Filter Month) */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8E1EF] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Calendar className="h-5 w-5 text-[#4B1C75]" />
            <div>
              <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                Tren &amp; Kesehatan Circle Per Bulan (
                {dateMode === 'registration' ? 'Bulan Pendaftaran' : 'Bulan Aktivitas'})
              </h3>
              <p className="text-xs text-[#756B7D]">
                Klik baris bulan untuk memfilter daftar Circle di bawah.
              </p>
            </div>
          </div>
          {selectedMonth !== 'ALL' && (
            <button
              type="button"
              onClick={() => setSelectedMonth('ALL')}
              className="rounded-lg border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] px-3 py-1.5 text-xs font-bold text-[#4B1C75]"
            >
              Tampilkan Semua Bulan
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                <th className="py-3 pl-5 pr-3 w-32">Bulan</th>
                <th className="py-3 px-3 text-right w-24">Terdaftar</th>
                <th className="py-3 px-3 text-right w-28">Upload Risalah</th>
                <th className="py-3 px-3 min-w-[180px]">Distribusi Tren</th>
                <th className="py-3 px-3 text-right w-20 text-[#15803D]">Selesai</th>
                <th className="py-3 px-3 text-right w-20 text-[#4B1C75]">On Track</th>
                <th className="py-3 px-3 text-right w-24 text-[#B45309]">Perhatian</th>
                <th className="py-3 pl-3 pr-5 text-right w-24 text-[#BE123C]">Terlambat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E1EF] text-xs">
              {monthlyTrend.map(row => {
                const isSelected = selectedMonth === String(row.monthIndex);
                const totalWidth = row.total > 0 ? Math.max(8, (row.total / maxMonthTotal) * 100) : 0;
                const selesaiPct = row.total > 0 ? (row.selesai / row.total) * 100 : 0;
                const onTrackPct = row.total > 0 ? (row.onTrack / row.total) * 100 : 0;
                const warnPct = row.total > 0 ? (row.perluPerhatian / row.total) * 100 : 0;
                const latePct = row.total > 0 ? (row.terlambat / row.total) * 100 : 0;

                return (
                  <tr
                    key={row.monthIndex}
                    onClick={() =>
                      setSelectedMonth(prev =>
                        prev === String(row.monthIndex) ? 'ALL' : String(row.monthIndex)
                      )
                    }
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#F1EAF8]/80'
                        : row.total === 0
                        ? 'text-[#756B7D]/70 hover:bg-[#F8F5FC]/60'
                        : 'hover:bg-[#F8F5FC]'
                    }`}
                  >
                    <td className="py-2.5 pl-5 pr-3 font-bold text-[#241B2B]">
                      {row.label}
                      {isSelected && (
                        <span className="ml-1.5 text-[10px] font-bold text-[#4B1C75]">(Aktif)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-extrabold text-[#241B2B] tabular-nums">
                      {row.total}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[#2599AD] tabular-nums">
                      {row.uploadedCount}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="h-3 w-full rounded-full bg-[#F1EAF8] overflow-hidden">
                        {row.total > 0 && (
                          <div
                            className="h-full flex rounded-full overflow-hidden"
                            style={{ width: `${totalWidth}%` }}
                          >
                            {selesaiPct > 0 && (
                              <div style={{ width: `${selesaiPct}%` }} className="bg-[#16A36A]" />
                            )}
                            {onTrackPct > 0 && (
                              <div style={{ width: `${onTrackPct}%` }} className="bg-[#8B3FC7]" />
                            )}
                            {warnPct > 0 && (
                              <div style={{ width: `${warnPct}%` }} className="bg-[#D9820B]" />
                            )}
                            {latePct > 0 && (
                              <div style={{ width: `${latePct}%` }} className="bg-[#DC4C5A]" />
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-[#15803D] tabular-nums">
                      {row.selesai}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-[#4B1C75] tabular-nums">
                      {row.onTrack}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-[#B45309] tabular-nums">
                      {row.perluPerhatian}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-right font-bold text-[#BE123C] tabular-nums">
                      {row.terlambat}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Filtered Circle List for Selected Month */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8E1EF] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-extrabold text-[#241B2B]">
              Daftar Circle — {activeMonthLabel}
            </h3>
            <p className="text-xs text-[#756B7D] tabular-nums">
              Menampilkan {filteredCircles.length} Circle lintas Unit Usaha.
            </p>
          </div>
        </div>

        {filteredCircles.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Calendar className="h-7 w-7 text-[#4B1C75] mx-auto" />
            <div className="text-sm font-bold text-[#241B2B]">
              Tidak ada Circle pada {activeMonthLabel}
            </div>
            <p className="text-xs text-[#756B7D]">
              Pilih bulan lain pada tabel tren di atas atau tampilkan semua bulan.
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
                  <th className="py-3 px-3">
                    {dateMode === 'registration' ? 'Tgl Daftar' : 'Aktivitas Terakhir'}
                  </th>
                  <th className="py-3 px-3">Progres</th>
                  <th className="py-3 px-3">Status Kesehatan</th>
                  <th className="py-3 pl-3 pr-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E1EF] text-xs">
                {filteredCircles.map((item, idx) => {
                  const h = evaluateCircleHealth(item, settings.sla);
                  const d = getCircleRelevantDate(item, dateMode);
                  const isCopied = copiedPid === item.participation.participationId;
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
                      <td className="py-3 px-3 font-semibold text-[#241B2B]">
                        <div>{getCirclePicUnit(item) || '-'}</div>
                        <div className="text-[11px] font-normal text-[#756B7D]">
                          {item.participation.departemen || '-'}
                        </div>
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <div className="font-semibold text-[#241B2B]">
                          {formatIsoDateId(d?.toISOString())}
                        </div>
                        <div className="text-[11px] text-[#756B7D]">
                          Usia daftar {h.daysSinceRegister} hari
                        </div>
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <span className="font-bold text-[#241B2B]">{h.stepsDone}/8</span>{' '}
                        <span className="text-[#756B7D]">({h.progressPct}%)</span>
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold whitespace-nowrap ${h.badgeCls}`}
                        >
                          {h.label}
                        </span>
                        <div className="text-[10.5px] text-[#756B7D] mt-0.5 max-w-[220px] truncate">
                          {h.reason}
                        </div>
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
