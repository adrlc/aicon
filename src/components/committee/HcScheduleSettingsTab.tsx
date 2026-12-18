// src/components/committee/HcScheduleSettingsTab.tsx
// Exclusive Read & Write settings workspace for Committee HC (Pusat):
// 1. Dynamic SLA Thresholds (Late Days default 30, Early Warning Days default 21) with live impact preview
// 2. Global QCC Main Event Schedule (5 Convention Milestones)
// 3. Step 1 – Step 8 Start & Target Deadline Schedule

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  RotateCcw,
  Save,
  ShieldCheck,
  Sliders
} from 'lucide-react';
import type { GasReviewerCircleItem } from '../../services/gasApi';
import {
  DEFAULT_HC_QCC_SETTINGS,
  type HcQccSettings,
  type MainEventMilestone,
  type StepScheduleRule
} from '../../types/hcSettings';
import {
  saveHcQccSettings,
  type SettingsPersistenceTarget
} from '../../services/hcSettingsService';
import { evaluateCircleHealth, formatIsoDateId } from './circleHealthUtils';

interface HcScheduleSettingsTabProps {
  settings: HcQccSettings;
  circles: GasReviewerCircleItem[];
  actorName: string;
  persistenceSource: SettingsPersistenceTarget;
  onSettingsSaved: (next: HcQccSettings, message: string) => void;
}

function summarizeHealth(circles: GasReviewerCircleItem[], sla: HcQccSettings['sla']) {
  let selesai = 0;
  let onTrack = 0;
  let perluPerhatian = 0;
  let terlambat = 0;
  circles.forEach(c => {
    const res = evaluateCircleHealth(c, sla);
    if (res.status === 'SELESAI') selesai += 1;
    else if (res.status === 'ON_TRACK') onTrack += 1;
    else if (res.status === 'PERLU_PERHATIAN') perluPerhatian += 1;
    else terlambat += 1;
  });
  return { selesai, onTrack, perluPerhatian, terlambat, total: circles.length };
}

export const HcScheduleSettingsTab: React.FC<HcScheduleSettingsTabProps> = ({
  settings,
  circles,
  actorName,
  persistenceSource,
  onSettingsSaved
}) => {
  const [draft, setDraft] = useState<HcQccSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning'; text: string } | null>(
    null
  );

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const isDirty = useMemo(() => {
    return (
      JSON.stringify({
        sla: draft.sla,
        mainEvents: draft.mainEvents,
        stepSchedules: draft.stepSchedules
      }) !==
      JSON.stringify({
        sla: settings.sla,
        mainEvents: settings.mainEvents,
        stepSchedules: settings.stepSchedules
      })
    );
  }, [draft, settings]);

  const currentStats = useMemo(
    () => summarizeHealth(circles, settings.sla),
    [circles, settings.sla]
  );

  const previewStats = useMemo(() => {
    const safeLate = Number.isFinite(draft.sla.lateDaysThreshold)
      ? Math.max(2, draft.sla.lateDaysThreshold)
      : settings.sla.lateDaysThreshold;
    const safeWarn = Number.isFinite(draft.sla.warningDaysThreshold)
      ? Math.min(safeLate - 1, Math.max(1, draft.sla.warningDaysThreshold))
      : settings.sla.warningDaysThreshold;
    return summarizeHealth(circles, {
      lateDaysThreshold: safeLate,
      warningDaysThreshold: safeWarn
    });
  }, [circles, draft.sla, settings.sla]);

  const validateDraft = (candidate: HcQccSettings): string | null => {
    const late = Number(candidate.sla.lateDaysThreshold);
    const warn = Number(candidate.sla.warningDaysThreshold);

    if (!Number.isInteger(late) || late < 2 || late > 365) {
      return 'Batas Hari Terlambat harus berupa bilangan bulat antara 2 hingga 365 hari.';
    }
    if (!Number.isInteger(warn) || warn < 1 || warn > 364) {
      return 'Batas Hari Perlu Perhatian harus berupa bilangan bulat antara 1 hingga 364 hari.';
    }
    if (warn >= late) {
      return `Batas Hari Perlu Perhatian (${warn} hari) harus lebih kecil dari Batas Hari Terlambat (${late} hari).`;
    }

    for (const ev of candidate.mainEvents) {
      if (ev.startDate && ev.endDate && ev.endDate < ev.startDate) {
        return `Tanggal selesai tahap "${ev.label}" tidak boleh lebih awal dari tanggal mulainya.`;
      }
    }

    for (const step of candidate.stepSchedules) {
      if (step.startDate && step.deadlineDate && step.deadlineDate < step.startDate) {
        return `Target deadline Step ${step.step} (${step.title}) tidak boleh lebih awal dari tanggal mulainya.`;
      }
    }

    return null;
  };

  const handleSlaNumberChange = (field: 'lateDaysThreshold' | 'warningDaysThreshold', raw: string) => {
    const parsed = raw === '' ? 0 : Number.parseInt(raw, 10);
    setDraft(prev => ({
      ...prev,
      sla: {
        ...prev.sla,
        [field]: Number.isNaN(parsed) ? 0 : parsed
      }
    }));
    setValidationError(null);
    setFeedback(null);
  };

  const handleMainEventChange = (
    key: MainEventMilestone['key'],
    field: 'startDate' | 'endDate' | 'note',
    value: string
  ) => {
    setDraft(prev => ({
      ...prev,
      mainEvents: prev.mainEvents.map(m => (m.key === key ? { ...m, [field]: value } : m))
    }));
    setValidationError(null);
    setFeedback(null);
  };

  const handleStepScheduleChange = (
    stepNum: StepScheduleRule['step'],
    field: 'startDate' | 'deadlineDate',
    value: string
  ) => {
    setDraft(prev => ({
      ...prev,
      stepSchedules: prev.stepSchedules.map(s =>
        s.step === stepNum ? { ...s, [field]: value } : s
      )
    }));
    setValidationError(null);
    setFeedback(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateDraft(draft);
    if (err) {
      setValidationError(err);
      return;
    }

    setSaving(true);
    setValidationError(null);
    setFeedback(null);

    const res = await saveHcQccSettings(draft, actorName);
    setSaving(false);

    const targetLabel =
      res.persistedTo === 'supabase'
        ? 'Supabase'
        : res.persistedTo === 'gas'
        ? 'Google Sheets Backend'
        : 'Penyimpanan Lokal Browser';

    const msg = res.warning
      ? res.warning
      : `Pengaturan Jadwal & SLA berhasil disimpan (${targetLabel}) dan langsung berlaku ke seluruh dashboard Komite.`;

    setFeedback({
      type: res.warning ? 'warning' : 'success',
      text: msg
    });
    onSettingsSaved(res.settings, msg);
  };

  const handleResetToDefault = async () => {
    setSaving(true);
    setConfirmReset(false);
    setValidationError(null);
    const res = await saveHcQccSettings(DEFAULT_HC_QCC_SETTINGS, actorName);
    setSaving(false);
    setDraft(res.settings);
    const msg =
      'Pengaturan Jadwal & SLA telah dikembalikan ke nilai default (Terlambat > 30 hari, Perlu Perhatian ≥ 21 hari).';
    setFeedback({ type: 'success', text: msg });
    onSettingsSaved(res.settings, msg);
  };

  const persistenceLabel =
    persistenceSource === 'supabase'
      ? 'Sinkronisasi Supabase'
      : persistenceSource === 'gas'
      ? 'Sinkronisasi Google Sheets'
      : 'Mode Lokal / Simulasi';

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Header Summary Bar */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#4B1C75]" />
            <h2 className="text-base sm:text-lg font-extrabold text-[#241B2B]">
              Pengaturan Jadwal &amp; Ketentuan SLA Global QCC
            </h2>
          </div>
          <p className="text-xs sm:text-[13px] text-[#756B7D] leading-relaxed">
            Seluruh perubahan yang disimpan Committee HC langsung diterapkan pada kalkulasi status
            kesehatan Circle lintas unit serta ditampilkan secara Read-Only di dashboard Committee
            Unit Usaha.
          </p>
          <div className="text-[11.5px] text-[#756B7D] flex flex-wrap items-center gap-2 pt-0.5 tabular-nums">
            <span>Penyimpanan: {persistenceLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Terakhir diperbarui: {formatIsoDateId(settings.updatedAt)}</span>
            <span aria-hidden="true">·</span>
            <span>Oleh: {settings.updatedBy}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {confirmReset ? (
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-3 py-2 text-xs">
              <span className="font-semibold text-[#BE123C]">Reset ke default?</span>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleResetToDefault()}
                className="rounded-lg bg-[#DC4C5A] hover:bg-[#BE123C] text-white px-2.5 py-1 font-bold transition-colors"
              >
                Ya, Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg border border-[#E8E1EF] bg-white text-[#241B2B] px-2.5 py-1 font-semibold hover:bg-[#F8F5FC]"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E8E1EF] bg-[#F8F5FC] hover:bg-[#F1EAF8] px-3.5 py-2.5 text-xs font-bold text-[#4B1C75] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Default</span>
            </button>
          )}

          <button
            type="submit"
            disabled={saving || !isDirty}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
              saving || !isDirty
                ? 'bg-[#DDC9EB] text-[#756B7D] cursor-not-allowed'
                : 'bg-[#8B3FC7] hover:bg-[#762EAA] text-white'
            }`}
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </section>

      {validationError && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-4 py-3 text-xs font-semibold text-[#BE123C] flex items-center gap-2.5"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'border-[#BBF7D0] bg-[#E8F8F0] text-[#15803D]'
              : 'border-[#FDE68A] bg-[#FEF5E7] text-[#B45309]'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Section 1: SLA Threshold Rules + Live Impact Preview */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-[#E8E1EF] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
              <Sliders className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                1. Ketentuan SLA Keterlambatan &amp; Peringatan Dini
              </h3>
              <p className="text-xs text-[#756B7D]">
                Atur ambang jumlah hari sejak tanggal pendaftaran circle tanpa upload risalah (0/8).
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Threshold Inputs */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="hc-late-days"
                className="block text-xs font-bold text-[#241B2B]"
              >
                Batas Hari Terlambat (Default: 30 hari)
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  id="hc-late-days"
                  type="number"
                  min={2}
                  max={365}
                  value={draft.sla.lateDaysThreshold || ''}
                  onChange={e => handleSlaNumberChange('lateDaysThreshold', e.target.value)}
                  className="w-32 h-11 rounded-xl border border-[#E8E1EF] bg-white px-3.5 text-sm font-bold text-[#241B2B] tabular-nums focus:border-[#8B3FC7] focus:outline-hidden"
                />
                <span className="text-xs font-semibold text-[#756B7D]">hari sejak pendaftaran</span>
              </div>
              <p className="text-[11.5px] text-[#756B7D] leading-relaxed">
                Circle otomatis berstatus <strong className="text-[#BE123C]">Terlambat</strong>{' '}
                apabila{' '}
                <code className="font-mono text-[11px] bg-[#F8F5FC] px-1.5 py-0.5 rounded">
                  (hari_ini - tanggal_daftar) &gt; {draft.sla.lateDaysThreshold || 30}
                </code>{' '}
                dan belum mengunggah risalah (progres 0/8).
              </p>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#E8E1EF]">
              <label
                htmlFor="hc-warning-days"
                className="block text-xs font-bold text-[#241B2B]"
              >
                Batas Hari Perlu Perhatian / Peringatan Dini (Default: 21 hari)
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  id="hc-warning-days"
                  type="number"
                  min={1}
                  max={364}
                  value={draft.sla.warningDaysThreshold || ''}
                  onChange={e => handleSlaNumberChange('warningDaysThreshold', e.target.value)}
                  className="w-32 h-11 rounded-xl border border-[#E8E1EF] bg-white px-3.5 text-sm font-bold text-[#241B2B] tabular-nums focus:border-[#8B3FC7] focus:outline-hidden"
                />
                <span className="text-xs font-semibold text-[#756B7D]">hari sejak pendaftaran</span>
              </div>
              <p className="text-[11.5px] text-[#756B7D] leading-relaxed">
                Circle berstatus <strong className="text-[#B45309]">Perlu Perhatian</strong> jika
                memiliki revisi aktif dari Reviewer/Komite, ATAU usia pendaftaran{' '}
                <code className="font-mono text-[11px] bg-[#F8F5FC] px-1.5 py-0.5 rounded">
                  &ge; {draft.sla.warningDaysThreshold || 21} hari
                </code>{' '}
                dan belum mengunggah risalah.
              </p>
            </div>
          </div>

          {/* Live Impact Preview */}
          <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FC] p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-[#241B2B]">
                Pratinjau Dampak ke {circles.length} Circle Aktif
              </div>
              <span className="text-[11px] font-semibold text-[#756B7D]">
                {isDirty ? 'Simulasi Draft' : 'Aturan Aktif'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[
                {
                  label: 'Selesai',
                  now: currentStats.selesai,
                  next: previewStats.selesai,
                  color: 'text-[#15803D]'
                },
                {
                  label: 'On Track',
                  now: currentStats.onTrack,
                  next: previewStats.onTrack,
                  color: 'text-[#4B1C75]'
                },
                {
                  label: 'Perlu Perhatian',
                  now: currentStats.perluPerhatian,
                  next: previewStats.perluPerhatian,
                  color: 'text-[#B45309]'
                },
                {
                  label: 'Terlambat',
                  now: currentStats.terlambat,
                  next: previewStats.terlambat,
                  color: 'text-[#BE123C]'
                }
              ].map(item => {
                const delta = item.next - item.now;
                return (
                  <div
                    key={item.label}
                    className="rounded-xl border border-[#E8E1EF] bg-white p-3 space-y-1"
                  >
                    <div className="text-[11px] font-semibold text-[#756B7D] truncate">
                      {item.label}
                    </div>
                    <div className={`text-xl font-extrabold tabular-nums ${item.color}`}>
                      {item.next}
                    </div>
                    <div className="text-[10.5px] font-medium text-[#756B7D] tabular-nums">
                      {delta === 0
                        ? 'Tidak berubah'
                        : delta > 0
                        ? `+${delta} dari saat ini`
                        : `${delta} dari saat ini`}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="text-[11.5px] text-[#756B7D] leading-relaxed pt-1 border-t border-[#E8E1EF]">
              Prioritas evaluasi berurutan (tanpa hitung ganda):{' '}
              <strong className="text-[#241B2B]">1. Selesai (8/8)</strong> →{' '}
              <strong className="text-[#BE123C]">2. Terlambat</strong> →{' '}
              <strong className="text-[#B45309]">3. Perlu Perhatian</strong> →{' '}
              <strong className="text-[#4B1C75]">4. On Track</strong>.
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Global QCC Main Event Schedule */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-[#E8E1EF] pb-4">
          <div className="h-9 w-9 rounded-xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
            <Calendar className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-[15px] font-extrabold text-[#241B2B]">
              2. Jadwal Event Utama Konvensi AICON {draft.conventionYear}
            </h3>
            <p className="text-xs text-[#756B7D]">
              Tanggal pelaksanaan 5 tahapan utama program QCC yang tampil pada Timeline Program.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                <th className="py-3 pl-4 pr-2 w-12">Tahap</th>
                <th className="py-3 px-3 min-w-[180px]">Agenda Utama</th>
                <th className="py-3 px-3 min-w-[160px]">Tanggal Mulai</th>
                <th className="py-3 px-3 min-w-[160px]">Tanggal Selesai</th>
                <th className="py-3 pl-3 pr-4 min-w-[220px]">Catatan Ringkas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E1EF] text-xs">
              {draft.mainEvents.map(ev => (
                <tr key={ev.key} className="hover:bg-[#F8F5FC]/60">
                  <td className="py-3 pl-4 pr-2 font-extrabold text-[#4B1C75] tabular-nums">
                    {ev.index}
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-[#241B2B]">{ev.label}</div>
                    <div className="text-[11px] text-[#756B7D]">{ev.subtitle}</div>
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="date"
                      value={ev.startDate}
                      onChange={e => handleMainEventChange(ev.key, 'startDate', e.target.value)}
                      aria-label={`Tanggal mulai ${ev.label}`}
                      className="h-10 w-full rounded-xl border border-[#E8E1EF] bg-white px-3 text-xs font-semibold text-[#241B2B] tabular-nums focus:border-[#8B3FC7] focus:outline-hidden"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="date"
                      value={ev.endDate}
                      onChange={e => handleMainEventChange(ev.key, 'endDate', e.target.value)}
                      aria-label={`Tanggal selesai ${ev.label}`}
                      className="h-10 w-full rounded-xl border border-[#E8E1EF] bg-white px-3 text-xs font-semibold text-[#241B2B] tabular-nums focus:border-[#8B3FC7] focus:outline-hidden"
                    />
                  </td>
                  <td className="py-3 pl-3 pr-4">
                    <input
                      type="text"
                      value={ev.note || ''}
                      onChange={e => handleMainEventChange(ev.key, 'note', e.target.value)}
                      placeholder="Keterangan singkat tahap..."
                      className="h-10 w-full rounded-xl border border-[#E8E1EF] bg-white px-3 text-xs text-[#241B2B] placeholder:text-[#756B7D] focus:border-[#8B3FC7] focus:outline-hidden"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Step 1 - Step 8 Global Deadlines */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-[#E8E1EF] pb-4">
          <div className="h-9 w-9 rounded-xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
            <Clock className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-[15px] font-extrabold text-[#241B2B]">
              3. Jadwal &amp; Target Deadline Global Risalah (Step 1 – Step 8)
            </h3>
            <p className="text-xs text-[#756B7D]">
              Acuan target mulai dan batas pengumpulan tiap tahap PDCA yang ditampilkan pada
              Monitoring Per Step.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                <th className="py-3 pl-4 pr-2 w-24">Step</th>
                <th className="py-3 px-3 min-w-[220px]">Tahap Risalah PDCA</th>
                <th className="py-3 px-3 min-w-[170px]">Tanggal Mulai</th>
                <th className="py-3 pl-3 pr-4 min-w-[170px]">Target Deadline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E1EF] text-xs">
              {draft.stepSchedules.map(step => (
                <tr key={step.step} className="hover:bg-[#F8F5FC]/60">
                  <td className="py-3 pl-4 pr-2 font-extrabold text-[#4B1C75] tabular-nums">
                    Step {step.step}
                  </td>
                  <td className="py-3 px-3 font-semibold text-[#241B2B]">{step.title}</td>
                  <td className="py-3 px-3">
                    <input
                      type="date"
                      value={step.startDate}
                      onChange={e =>
                        handleStepScheduleChange(step.step, 'startDate', e.target.value)
                      }
                      aria-label={`Tanggal mulai Step ${step.step}`}
                      className="h-10 w-full rounded-xl border border-[#E8E1EF] bg-white px-3 text-xs font-semibold text-[#241B2B] tabular-nums focus:border-[#8B3FC7] focus:outline-hidden"
                    />
                  </td>
                  <td className="py-3 pl-3 pr-4">
                    <input
                      type="date"
                      value={step.deadlineDate}
                      onChange={e =>
                        handleStepScheduleChange(step.step, 'deadlineDate', e.target.value)
                      }
                      aria-label={`Target deadline Step ${step.step}`}
                      className="h-10 w-full rounded-xl border border-[#E8E1EF] bg-white px-3 text-xs font-semibold text-[#241B2B] tabular-nums focus:border-[#8B3FC7] focus:outline-hidden"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </form>
  );
};
