// src/components/committee/HcScheduleSettingsTab.tsx
// Exclusive Read & Write settings workspace for Committee HC (Pusat):
// 1. Jadwal Pendampingan 1 (Step 1–4 Approved) & Pendampingan 2 (Step 5–8 Approved) per Periode 1 & Periode 2
//    with live 3-status impact preview (Selesai / On Track / Terlambat)
// 2. Notifikasi WA Bulanan ke PIC Komite Unit Usaha (1-klik wa.me + trigger otomatis Tanggal 1, 08:00 WIB di GAS)
// 3. Global QCC Main Event Schedule (5 Convention Milestones)

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Loader2,
  MessageSquare,
  Phone,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Zap
} from 'lucide-react';
import {
  gasGetWaGatewayStatus,
  gasSaveWaGatewayConfig,
  gasSendWaDirect,
  isGasBackendConfigured,
  sendWaViaLocalProxy,
  type GasReviewerCircleItem,
  type GasWaGatewayStatus,
  type MetaWaMessageMode,
  type WaGatewayProvider
} from '../../services/gasApi';
import {
  DEFAULT_PENDAMPINGAN_SCHEDULES,
  TIMELINE_STATUS_STYLES,
  resolveStageTimeStatus,
  type HcQccSettings,
  type PeriodPendampinganSchedule,
  type UnitPicWaContact
} from '../../types/hcSettings';
import {
  saveHcPeriodSchedulePartial,
  saveHcUnitPicContactsPartial,
  saveHcWaSettingsPartial,
  type SettingsPersistenceTarget
} from '../../services/hcSettingsService';
import { useToast } from '../../context/ToastContext';
import {
  buildUnitWeeklyMetaTemplateParams,
  buildUnitWeeklyWaDigestText,
  buildWaMeUrl,
  evaluateCircleHealth,
  formatIsoDateId,
  getCirclePicUnit,
  normalizeWaPhoneId
} from './circleHealthUtils';

interface HcScheduleSettingsTabProps {
  settings: HcQccSettings;
  circles: GasReviewerCircleItem[];
  availablePicUnits?: string[];
  actorName: string;
  persistenceSource: SettingsPersistenceTarget;
  onSettingsSaved: (next: HcQccSettings, message: string) => void;
  onGatewayStatusChange?: (status: GasWaGatewayStatus | null) => void;
}

function summarizeHealth(circles: GasReviewerCircleItem[], settings: HcQccSettings) {
  let selesai = 0;
  let onTrack = 0;
  let terlambat = 0;
  circles.forEach(c => {
    const res = evaluateCircleHealth(c, settings);
    if (res.status === 'SELESAI') selesai += 1;
    else if (res.status === 'ON_TRACK') onTrack += 1;
    else terlambat += 1;
  });
  return { selesai, onTrack, terlambat, total: circles.length };
}

const SHORT_MONTHS_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
] as const;

function formatShortDayMonth(iso?: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso.trim())) return '-';
  const [, mStr, dStr] = iso.trim().split('-');
  const mIdx = Number(mStr) - 1;
  const day = Number(dStr);
  if (mIdx < 0 || mIdx > 11 || !Number.isFinite(day)) return iso;
  return `${day} ${SHORT_MONTHS_ID[mIdx]}`;
}

function formatShortRangeWithDays(startIso?: string | null, endIso?: string | null): string {
  if (!startIso || !/^\d{4}-\d{2}-\d{2}$/.test(startIso.trim())) return 'Belum diatur';
  const effectiveEnd =
    endIso && /^\d{4}-\d{2}-\d{2}$/.test(endIso.trim()) ? endIso.trim() : startIso.trim();
  const sDate = new Date(`${startIso.trim()}T00:00:00`);
  const eDate = new Date(`${effectiveEnd}T00:00:00`);
  const diffDays =
    Number.isNaN(sDate.getTime()) || Number.isNaN(eDate.getTime())
      ? 1
      : Math.max(1, Math.round((eDate.getTime() - sDate.getTime()) / (24 * 60 * 60 * 1000)));
  if (startIso.trim() === effectiveEnd) {
    return `${formatShortDayMonth(startIso)} • 1 hari`;
  }
  return `${formatShortDayMonth(startIso)} - ${formatShortDayMonth(effectiveEnd)} • ${diffDays} hari`;
}

export const HcScheduleSettingsTab: React.FC<HcScheduleSettingsTabProps> = ({
  settings,
  circles,
  availablePicUnits = [],
  actorName,
  persistenceSource,
  onSettingsSaved,
  onGatewayStatusChange
}) => {
  const { showToast } = useToast();
  const [activeSettingsTab, setActiveSettingsTab] = useState<'schedule' | 'wa'>('schedule');
  const [activePeriod, setActivePeriod] = useState<'periode1' | 'periode2'>('periode1');
  const [draft, setDraft] = useState<HcQccSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savingContacts, setSavingContacts] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const setValidationError = (msg: string | null) => {
    if (msg) showToast(msg, 'error');
  };
  const setFeedback = (fb: { type: 'success' | 'warning'; text: string } | null) => {
    if (fb) showToast(fb.text, fb.type);
  };
  const [previewUnit, setPreviewUnit] = useState<string | null>(null);
  const [copiedUnit, setCopiedUnit] = useState<string | null>(null);

  // WA Gateway configuration & direct-send states
  const [gwStatus, setGwStatus] = useState<GasWaGatewayStatus | null>(null);
  const [gwLoading, setGwLoading] = useState(false);
  const [gwSaving, setGwSaving] = useState(false);
  const [gwNotDeployed, setGwNotDeployed] = useState(false);
  const [gwProvider, setGwProvider] = useState<WaGatewayProvider>(
    settings.weeklyWa?.provider || 'fonnte'
  );
  const [gwUrl, setGwUrl] = useState(
    settings.weeklyWa?.endpointUrl || 'https://api.fonnte.com/send'
  );
  const [gwTokenInput, setGwTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [gwEnabledDraft, setGwEnabledDraft] = useState<boolean>(
    settings.weeklyWa?.enabled ?? true
  );
  // Meta WhatsApp Cloud API specific fields
  const [metaPhoneNumberId, setMetaPhoneNumberId] = useState('');
  const [metaApiVersion, setMetaApiVersion] = useState('v21.0');
  const [metaMessageMode, setMetaMessageMode] = useState<MetaWaMessageMode>('template');
  const [metaTemplateName, setMetaTemplateName] = useState('aicon_laporan_mingguan_qcc');
  const [metaTemplateLang, setMetaTemplateLang] = useState('id');
  const [showMetaGuide, setShowMetaGuide] = useState(false);
  const [copiedMetaTemplate, setCopiedMetaTemplate] = useState(false);

  const [sendingUnit, setSendingUnit] = useState<string | null>(null);
  const setWaActionFeedback = (
    fb: { type: 'success' | 'error' | 'warning'; text: string } | null
  ) => {
    if (fb) showToast(fb.text, fb.type);
  };

  useEffect(() => {
    setDraft(settings);
    setGwEnabledDraft(settings.weeklyWa?.enabled ?? true);
    if (settings.weeklyWa?.provider) {
      setGwProvider(settings.weeklyWa.provider);
    }
    if (settings.weeklyWa?.endpointUrl) {
      setGwUrl(settings.weeklyWa.endpointUrl);
    }
  }, [settings]);

  useEffect(() => {
    if (!isGasBackendConfigured()) return;
    let active = true;
    setGwLoading(true);
    void gasGetWaGatewayStatus()
      .then(res => {
        if (!active) return;
        if (res.ok && res.data) {
          setGwStatus(res.data);
          if (res.data.provider) setGwProvider(res.data.provider);
          if (res.data.url) {
            setGwUrl(res.data.url);
          }
          if (res.data.metaPhoneNumberId) setMetaPhoneNumberId(res.data.metaPhoneNumberId);
          if (res.data.metaApiVersion) setMetaApiVersion(res.data.metaApiVersion);
          if (res.data.metaMessageMode) setMetaMessageMode(res.data.metaMessageMode);
          if (res.data.metaTemplateName) setMetaTemplateName(res.data.metaTemplateName);
          if (res.data.metaTemplateLang) setMetaTemplateLang(res.data.metaTemplateLang);
          if (typeof res.data.isWaGatewayEnabled === 'boolean') {
            setGwEnabledDraft(res.data.isWaGatewayEnabled);
          }
          setGwNotDeployed(false);
          onGatewayStatusChange?.(res.data);
        } else if ((res.error || '').toLowerCase().includes('unknown action')) {
          setGwNotDeployed(true);
        }
      })
      .finally(() => {
        if (active) setGwLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onGatewayStatusChange]);

  const isWaGatewayActiveSaved = settings.weeklyWa?.enabled ?? true;
  const hasUnsavedWaToggle = gwEnabledDraft !== isWaGatewayActiveSaved;

  const canDirectSend = Boolean(
    isWaGatewayActiveSaved &&
      ((gwStatus?.configured && !gwNotDeployed && gwStatus.provider === gwProvider) ||
        (gwProvider === 'meta_cloud'
          ? gwTokenInput.trim() && metaPhoneNumberId.trim()
          : gwTokenInput.trim()))
  );

  const metaTemplateBodySample = useMemo(
    () =>
      [
        'Yth. {{1}},',
        'Laporan Bulanan QCC Unit Usaha {{2}} (per {{3}}):',
        '',
        'Ringkasan Progres: {{4}}',
        'Daftar Circle Terlambat: {{5}}',
        '',
        'Mohon koordinasi & tindak lanjut bersama tim Circle/Fasilitator terkait.',
        'Salam Inovasi,',
        'Committee HC — AICON {{6}}'
      ].join('\n'),
    []
  );

  // Combine distinct units from circles/props + saved PIC contacts
  const allUnits = useMemo(() => {
    const set = new Set<string>();
    availablePicUnits.forEach(u => {
      if (u && u.trim()) set.add(u.trim());
    });
    circles.forEach(c => {
      const u = getCirclePicUnit(c);
      if (u) set.add(u);
    });
    (draft.unitPicContacts || []).forEach(c => {
      if (c.unit && c.unit.trim()) set.add(c.unit.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [availablePicUnits, circles, draft.unitPicContacts]);

  const getContactForUnit = (unit: string): UnitPicWaContact => {
    const match = (draft.unitPicContacts || []).find(
      c => c.unit.trim().toUpperCase() === unit.trim().toUpperCase()
    );
    return match || { unit, picName: '', phone: '' };
  };

  const updateUnitContact = (unit: string, field: 'picName' | 'phone', value: string) => {
    setDraft(prev => {
      const list = [...(prev.unitPicContacts || [])];
      const idx = list.findIndex(c => c.unit.trim().toUpperCase() === unit.trim().toUpperCase());
      if (idx >= 0) {
        list[idx] = { ...list[idx], [field]: value };
      } else {
        list.push({
          unit,
          picName: field === 'picName' ? value : '',
          phone: field === 'phone' ? value : ''
        });
      }
      return { ...prev, unitPicContacts: list };
    });
    setFeedback(null);
  };

  const isActivePeriodDirty = useMemo(() => {
    return (
      JSON.stringify(draft.pendampinganSchedules[activePeriod]) !==
      JSON.stringify(settings.pendampinganSchedules[activePeriod])
    );
  }, [activePeriod, draft.pendampinganSchedules, settings.pendampinganSchedules]);

  const isContactsDirty = useMemo(() => {
    return (
      JSON.stringify(draft.unitPicContacts) !== JSON.stringify(settings.unitPicContacts)
    );
  }, [draft.unitPicContacts, settings.unitPicContacts]);

  const previewStats = useMemo(() => summarizeHealth(circles, draft), [circles, draft]);

  const circlesByUnit = useMemo(() => {
    const map = new Map<string, GasReviewerCircleItem[]>();
    circles.forEach(c => {
      const u = (getCirclePicUnit(c) || 'Lainnya').toUpperCase();
      if (!map.has(u)) map.set(u, []);
      map.get(u)!.push(c);
    });
    return map;
  }, [circles]);

  const updatePendampinganField = (
    periodKey: 'periode1' | 'periode2',
    phaseKey: 'registrasi' | 'risalah8Step' | 'pendampingan1' | 'pendampingan2' | 'penyisihan' | 'final',
    field: 'startDate' | 'endDate' | 'note',
    value: string
  ) => {
    setDraft(prev => ({
      ...prev,
      pendampinganSchedules: {
        ...prev.pendampinganSchedules,
        [periodKey]: {
          ...prev.pendampinganSchedules[periodKey],
          [phaseKey]: {
            ...prev.pendampinganSchedules[periodKey][phaseKey],
            [field]: value
          }
        }
      }
    }));
    setValidationError(null);
    setFeedback(null);
  };

  const updateAwardingField = (
    periodKey: 'periode1' | 'periode2',
    patch: Partial<PeriodPendampinganSchedule['penganugerahan']>
  ) => {
    setDraft(prev => {
      const current = prev.pendampinganSchedules[periodKey].penganugerahan;
      const next = { ...current, ...patch };
      // Allow 1-day event cleanly: if user sets startDate and endDate is empty or earlier, sync endDate
      if (patch.startDate && (!next.endDate || next.endDate < patch.startDate)) {
        next.endDate = patch.startDate;
      }
      return {
        ...prev,
        pendampinganSchedules: {
          ...prev.pendampinganSchedules,
          [periodKey]: {
            ...prev.pendampinganSchedules[periodKey],
            penganugerahan: next
          }
        }
      };
    });
    setValidationError(null);
    setFeedback(null);
  };

  const validatePeriodSchedule = (p: PeriodPendampinganSchedule): string | null => {
    if (p.registrasi?.startDate && p.registrasi?.endDate && p.registrasi.endDate < p.registrasi.startDate) {
      return `Tanggal selesai Sesi Registrasi (${p.periode}) tidak boleh lebih awal dari tanggal mulai.`;
    }
    if (p.risalah8Step?.startDate && p.risalah8Step?.endDate && p.risalah8Step.endDate < p.risalah8Step.startDate) {
      return `Tanggal selesai Risalah 8-Step (${p.periode}) tidak boleh lebih awal dari tanggal mulai.`;
    }
    if (!p.pendampingan1.startDate || !p.pendampingan1.endDate) {
      return `Tanggal mulai dan akhir Pendampingan 1 (${p.periode}) wajib diisi.`;
    }
    if (p.pendampingan1.endDate < p.pendampingan1.startDate) {
      return `Tanggal selesai Pendampingan 1 (${p.periode}) tidak boleh lebih awal dari tanggal mulai.`;
    }
    if (!p.pendampingan2.startDate || !p.pendampingan2.endDate) {
      return `Tanggal mulai dan akhir Pendampingan 2 (${p.periode}) wajib diisi.`;
    }
    if (p.pendampingan2.endDate < p.pendampingan2.startDate) {
      return `Tanggal selesai Pendampingan 2 (${p.periode}) tidak boleh lebih awal dari tanggal mulai.`;
    }
    if (!p.penyisihan?.startDate || !p.penyisihan?.endDate) {
      return `Tanggal mulai dan akhir Penyisihan (${p.periode}) wajib diisi.`;
    }
    if (p.penyisihan.endDate < p.penyisihan.startDate) {
      return `Tanggal selesai Penyisihan (${p.periode}) tidak boleh lebih awal dari tanggal mulai.`;
    }
    if (!p.final?.startDate || !p.final?.endDate) {
      return `Tanggal mulai dan akhir Presentasi Final (${p.periode}) wajib diisi.`;
    }
    if (p.final.endDate < p.final.startDate) {
      return `Tanggal selesai Presentasi Final (${p.periode}) tidak boleh lebih awal dari tanggal mulai.`;
    }
    if (p.penganugerahan?.mode === 'SCHEDULED') {
      if (!p.penganugerahan.startDate) {
        return `Tanggal mulai Penganugerahan (${p.periode}) wajib diisi pada mode "Tetapkan Tanggal", atau pilih mode TBA.`;
      }
      const effectiveEnd = p.penganugerahan.endDate || p.penganugerahan.startDate;
      if (effectiveEnd < p.penganugerahan.startDate) {
        return `Tanggal selesai Penganugerahan (${p.periode}) tidak boleh lebih awal dari tanggal mulai.`;
      }
    }
    return null;
  };

  const handleSaveActivePeriod = async () => {
    const periodSched = draft.pendampinganSchedules[activePeriod];
    const err = validatePeriodSchedule(periodSched);
    if (err) {
      setValidationError(err);
      return;
    }

    setSaving(true);
    setValidationError(null);
    setFeedback(null);

    const res = await saveHcPeriodSchedulePartial(activePeriod, periodSched, actorName);
    setSaving(false);

    const periodLabel = activePeriod === 'periode1' ? 'Periode 1' : 'Periode 2';
    const combinedNote = periodSched.penganugerahan?.isCombinedPeriods
      ? ' (Penganugerahan gabungan ikut tersinkron ke Periode 1 & 2).'
      : '.';

    if (res.warning) {
      setFeedback({ type: 'warning', text: res.warning });
      onSettingsSaved(res.settings, res.warning);
    } else {
      const msg = `Jadwal ${periodLabel} berhasil disimpan${combinedNote}`;
      setFeedback({ type: 'success', text: msg });
      onSettingsSaved(res.settings, msg);
    }
  };

  const handleResetActivePeriodToDefault = async () => {
    setConfirmReset(false);
    setSaving(true);
    setValidationError(null);
    setFeedback(null);

    const defaultPeriodSched = DEFAULT_PENDAMPINGAN_SCHEDULES[activePeriod];
    const res = await saveHcPeriodSchedulePartial(activePeriod, defaultPeriodSched, actorName);
    setDraft(prev => ({
      ...prev,
      pendampinganSchedules: res.settings.pendampinganSchedules
    }));
    setSaving(false);

    const periodLabel = activePeriod === 'periode1' ? 'Periode 1' : 'Periode 2';
    const msg = `Jadwal ${periodLabel} telah dikembalikan ke default AICON 2027 (pengaturan WA tidak berubah).`;
    setFeedback({ type: 'success', text: msg });
    onSettingsSaved(res.settings, msg);
  };

  const handleSaveUnitContacts = async () => {
    setSavingContacts(true);
    setWaActionFeedback(null);
    try {
      const res = await saveHcUnitPicContactsPartial(draft.unitPicContacts, actorName);
      onSettingsSaved(res.settings, 'Daftar kontak WA PIC Unit berhasil disimpan.');
      setWaActionFeedback({
        type: 'success',
        text: 'Daftar kontak WA PIC Unit berhasil disimpan.'
      });
    } finally {
      setSavingContacts(false);
    }
  };

  const handleSendUnitWa = (unit: string) => {
    const contact = getContactForUnit(unit);
    const unitCircles = circlesByUnit.get(unit.toUpperCase()) || [];
    const text = buildUnitWeeklyWaDigestText(
      unit,
      contact.picName || unit,
      unitCircles,
      draft
    );
    const url = buildWaMeUrl(contact.phone, text);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyDigestText = async (unit: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedUnit(unit);
      setTimeout(() => {
        setCopiedUnit(prev => (prev === unit ? null : prev));
      }, 2000);
    } catch {
      // ignore clipboard errors in restricted browsers
    }
  };

  const handleProviderChange = (next: WaGatewayProvider) => {
    setGwProvider(next);
    if (next === 'fonnte') {
      if (!gwUrl || gwUrl.includes('wablas') || gwUrl.includes('graph.facebook.com')) {
        setGwUrl('https://api.fonnte.com/send');
      }
    } else if (next === 'meta_cloud') {
      const cleanId = metaPhoneNumberId.replace(/[^\d]/g, '').trim();
      setGwUrl(cleanId ? `https://graph.facebook.com/${metaApiVersion}/${cleanId}/messages` : '');
    } else if (gwUrl === 'https://api.fonnte.com/send' || gwUrl.includes('graph.facebook.com')) {
      setGwUrl('');
    }
    setWaActionFeedback(null);
  };

  const handleCopyMetaTemplate = async () => {
    try {
      await navigator.clipboard.writeText(metaTemplateBodySample);
      setCopiedMetaTemplate(true);
      setTimeout(() => setCopiedMetaTemplate(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveGatewayConfig = async () => {
    const cleanPhoneId = metaPhoneNumberId.replace(/[^\d]/g, '').trim();
    const resolvedMetaUrl = cleanPhoneId
      ? `https://graph.facebook.com/${metaApiVersion || 'v21.0'}/${cleanPhoneId}/messages`
      : '';
    const trimmedUrl =
      gwProvider === 'meta_cloud'
        ? resolvedMetaUrl
        : gwUrl.trim() || (gwProvider === 'fonnte' ? 'https://api.fonnte.com/send' : '');

    if (gwProvider === 'meta_cloud' && !cleanPhoneId) {
      setWaActionFeedback({
        type: 'error',
        text: 'Phone Number ID dari Meta Developers wajib diisi untuk Meta WhatsApp Cloud API.'
      });
      return;
    }
    if (!trimmedUrl.startsWith('https://')) {
      setWaActionFeedback({
        type: 'error',
        text: 'Endpoint WA Gateway wajib diisi dan diawali https://.'
      });
      return;
    }

    setGwSaving(true);
    setWaActionFeedback(null);

    try {
      // Partial save strictly for WA Gateway config — never overwrites Periode 1/2 or Penganugerahan schedules
      const partialRes = await saveHcWaSettingsPartial(
        {
          enabled: gwEnabledDraft,
          schedule: 'monthly_day_1_0800',
          sendHourWib: 8,
          provider: gwProvider,
          endpointUrl: trimmedUrl
        },
        actorName
      );

      // Update local draft's weeklyWa slice without clobbering any unsaved schedule edits
      setDraft(prev => ({
        ...prev,
        weeklyWa: partialRes.settings.weeklyWa
      }));

      if (!isGasBackendConfigured()) {
        const msg = gwEnabledDraft
          ? gwTokenInput.trim()
            ? 'Pengaturan WA berhasil disimpan. WA Gateway Aktif untuk pengiriman otomatis bulanan.'
            : 'Pengaturan WA berhasil disimpan (Aktif — API Token belum diisi).'
          : 'Pengaturan WA berhasil disimpan. WA Gateway Nonaktif.';
        setWaActionFeedback({
          type: gwEnabledDraft && !gwTokenInput.trim() ? 'warning' : 'success',
          text: msg
        });
        onSettingsSaved(partialRes.settings, 'Pengaturan WA berhasil disimpan.');
        return;
      }

      const res = await gasSaveWaGatewayConfig({
        provider: gwProvider,
        url: trimmedUrl,
        ...(gwTokenInput.trim() ? { token: gwTokenInput.trim() } : {}),
        isWaGatewayEnabled: gwEnabledDraft,
        enableWeeklyTrigger: gwEnabledDraft,
        schedule: 'monthly_day_1_0800',
        sendHourWib: 8,
        ...(gwProvider === 'meta_cloud'
          ? {
              metaPhoneNumberId: cleanPhoneId,
              metaApiVersion: metaApiVersion || 'v21.0',
              metaMessageMode,
              metaTemplateName: metaTemplateName.trim() || 'aicon_laporan_mingguan_qcc',
              metaTemplateLang:
                metaTemplateLang.trim() ||
                (metaTemplateName.trim() === 'hello_world' ? 'en_US' : 'id')
            }
          : {}),
        actorName
      });

      if (!res.ok) {
        if ((res.error || '').toLowerCase().includes('unknown action')) {
          setGwNotDeployed(true);
          onSettingsSaved(partialRes.settings, 'Pengaturan WA berhasil disimpan.');
          setWaActionFeedback({
            type: 'warning',
            text: gwEnabledDraft
              ? 'Pengaturan WA berhasil disimpan di lokal. Deploy versi terbaru gas/Code.gs ke Apps Script agar jadwal otomatis bulanan (Tanggal 1, 08:00 WIB) aktif di server.'
              : 'Pengaturan WA berhasil disimpan. WA Gateway Nonaktif.'
          });
          return;
        }
        onSettingsSaved(partialRes.settings, 'Pengaturan WA berhasil disimpan secara lokal.');
        setWaActionFeedback({
          type: 'error',
          text: res.error || 'Gagal menyimpan konfigurasi WA Gateway ke server.'
        });
        return;
      }

      if (res.data) {
        const nextStatus: GasWaGatewayStatus = {
          ...res.data,
          isWaGatewayEnabled: gwEnabledDraft,
          schedule: 'monthly_day_1_0800'
        };
        setGwStatus(nextStatus);
        setGwNotDeployed(false);
        setGwTokenInput('');
        onGatewayStatusChange?.(nextStatus);
        onSettingsSaved(partialRes.settings, 'Pengaturan WA berhasil disimpan.');

        if (!gwEnabledDraft) {
          setWaActionFeedback({
            type: 'success',
            text: 'Pengaturan WA berhasil disimpan. WA Gateway kini Nonaktif dan pengiriman otomatis bulanan dihentikan.'
          });
        } else if (res.data.warning) {
          setWaActionFeedback({ type: 'warning', text: res.data.warning });
        } else {
          const provLabel =
            res.data.provider === 'meta_cloud'
              ? 'META CLOUD API'
              : res.data.provider.toUpperCase();
          setWaActionFeedback({
            type: res.data.configured ? 'success' : 'warning',
            text: res.data.configured
              ? `Pengaturan WA berhasil disimpan. WA Gateway ${provLabel} aktif untuk jadwal otomatis 1 bulan sekali (Tanggal 1, 08:00 WIB).`
              : 'Pengaturan WA berhasil disimpan (Aktif — API Token belum diisi).'
          });
        }
      }
    } finally {
      setGwSaving(false);
    }
  };

  const handleDirectSendUnitWa = async (unit: string) => {
    const contact = getContactForUnit(unit);
    const normalizedPhone = normalizeWaPhoneId(contact.phone);
    if (!normalizedPhone) {
      setWaActionFeedback({
        type: 'error',
        text: `Nomor WhatsApp PIC untuk unit ${unit} belum diisi.`
      });
      return;
    }

    const unitCircles = circlesByUnit.get(unit.toUpperCase()) || [];
    const text = buildUnitWeeklyWaDigestText(
      unit,
      contact.picName || unit,
      unitCircles,
      draft
    );
    const effectiveTplName = metaTemplateName.trim() || 'aicon_laporan_mingguan_qcc';
    const effectiveTplLang =
      metaTemplateLang.trim() || (effectiveTplName === 'hello_world' ? 'en_US' : 'id');
    const metaParams =
      effectiveTplName === 'hello_world'
        ? []
        : buildUnitWeeklyMetaTemplateParams(unit, contact.picName || unit, unitCircles, draft);

    setSendingUnit(unit);
    setWaActionFeedback(null);

    try {
      const useGas = Boolean(
        gwStatus?.configured &&
          !gwNotDeployed &&
          isGasBackendConfigured() &&
          gwStatus.provider === gwProvider &&
          !gwTokenInput.trim()
      );
      const cleanPhoneId = metaPhoneNumberId.replace(/[^\d]/g, '').trim();
      const res = useGas
        ? await gasSendWaDirect({
            phone: contact.phone,
            message: text,
            unit,
            picName: contact.picName || unit,
            actorName,
            ...(gwProvider === 'meta_cloud'
              ? {
                  metaMessageMode,
                  metaTemplateName: effectiveTplName,
                  metaTemplateLang: effectiveTplLang,
                  templateParams: metaParams
                }
              : {})
          })
        : gwTokenInput.trim()
        ? await sendWaViaLocalProxy({
            provider: gwProvider,
            url:
              gwProvider === 'meta_cloud'
                ? `https://graph.facebook.com/${metaApiVersion || 'v21.0'}/${cleanPhoneId}/messages`
                : gwUrl.trim() || (gwProvider === 'fonnte' ? 'https://api.fonnte.com/send' : ''),
            token: gwTokenInput.trim(),
            phone: contact.phone,
            message: text,
            ...(gwProvider === 'meta_cloud'
              ? {
                  metaPhoneNumberId: cleanPhoneId,
                  metaApiVersion: metaApiVersion || 'v21.0',
                  metaMessageMode,
                  metaTemplateName: effectiveTplName,
                  metaTemplateLang: effectiveTplLang,
                  templateParams: metaParams
                }
              : {})
          })
        : {
            ok: false,
            error:
              gwProvider === 'meta_cloud'
                ? 'Isi Phone Number ID & Access Token Meta (atau klik Simpan & Aktifkan terlebih dahulu).'
                : 'Masukkan API Token WA Gateway terlebih dahulu.'
          };

      if (res.ok) {
        const viaLabel = useGas ? 'Apps Script' : 'Proxy Lokal';
        const detailSuffix = res.data?.detail ? ` · ${res.data.detail}` : '';
        setWaActionFeedback({
          type: 'success',
          text: `Berhasil terkirim ke ${contact.picName || unit} (${normalizedPhone}) via ${viaLabel}${detailSuffix}.`
        });
      } else {
        setWaActionFeedback({
          type: 'error',
          text: `Gagal kirim ke ${contact.picName || unit} (${normalizedPhone}): ${res.error || 'Terjadi kesalahan.'}`
        });
      }
    } finally {
      setSendingUnit(null);
    }
  };

  const activeSched = draft.pendampinganSchedules[activePeriod];
  const activePeriodNumber = activePeriod === 'periode1' ? '1' : '2';
  const timelineNodes = useMemo(() => {
    const p = activeSched;
    const awardingPill =
      p.penganugerahan.mode === 'TBA'
        ? 'TBA • Di Lain Waktu'
        : formatShortRangeWithDays(
            p.penganugerahan.startDate,
            p.penganugerahan.endDate || p.penganugerahan.startDate
          );
    return [
      {
        num: '01',
        title: 'Registrasi & Risalah',
        pill: formatShortRangeWithDays(p.registrasi?.startDate, p.registrasi?.endDate),
        status: resolveStageTimeStatus(p.registrasi?.startDate, p.registrasi?.endDate)
      },
      {
        num: '02',
        title: 'Pendampingan 1',
        pill: formatShortRangeWithDays(p.pendampingan1?.startDate, p.pendampingan1?.endDate),
        status: resolveStageTimeStatus(p.pendampingan1?.startDate, p.pendampingan1?.endDate)
      },
      {
        num: '03',
        title: 'Pendampingan 2',
        pill: formatShortRangeWithDays(p.pendampingan2?.startDate, p.pendampingan2?.endDate),
        status: resolveStageTimeStatus(p.pendampingan2?.startDate, p.pendampingan2?.endDate)
      },
      {
        num: '04',
        title: 'Penyisihan',
        pill: formatShortRangeWithDays(p.penyisihan?.startDate, p.penyisihan?.endDate),
        status: resolveStageTimeStatus(p.penyisihan?.startDate, p.penyisihan?.endDate)
      },
      {
        num: '05',
        title: 'Presentasi Final',
        pill: formatShortRangeWithDays(p.final?.startDate, p.final?.endDate),
        status: resolveStageTimeStatus(p.final?.startDate, p.final?.endDate)
      },
      {
        num: '06',
        title: 'Konvensi & Penghargaan / Awarding',
        pill: awardingPill,
        status:
          p.penganugerahan.mode === 'TBA'
            ? ('UPCOMING' as const)
            : resolveStageTimeStatus(
                p.penganugerahan.startDate,
                p.penganugerahan.endDate || p.penganugerahan.startDate
              )
      }
    ];
  }, [activeSched]);

  return (
    <div className="space-y-4">
      {/* Top 2-Tab Navigation Bar */}
      <div
        role="tablist"
        aria-label="Tab Pengaturan Jadwal dan Notifikasi WA"
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeSettingsTab === 'schedule'}
          onClick={() => setActiveSettingsTab('schedule')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
            activeSettingsTab === 'schedule'
              ? 'bg-[#4A1D7E] text-white shadow-xs'
              : 'bg-slate-100 hover:bg-purple-50 text-slate-600 hover:text-[#4A1D7E]'
          }`}
        >
          <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Jadwal Timeline Program</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeSettingsTab === 'wa'}
          onClick={() => setActiveSettingsTab('wa')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer ${
            activeSettingsTab === 'wa'
              ? 'bg-[#4A1D7E] text-white shadow-xs'
              : 'bg-slate-100 hover:bg-purple-50 text-slate-600 hover:text-[#4A1D7E]'
          }`}
        >
          <Bell className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Notifikasi WA Bulanan</span>
        </button>
      </div>

      {/* ================= TAB 1: JADWAL TIMELINE PROGRAM ================= */}
      {activeSettingsTab === 'schedule' && (
        <section className="bg-white rounded-2xl border border-purple-100 shadow-sm overflow-hidden">
          <div className="p-4 sm:p-5 space-y-5">
            {/* A. Baris Kontrol Atas (Tanpa Tombol Simpan/Reset di Sini) */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                {/* Segmented Switcher Periode 1 | Periode 2 */}
                <div
                  role="tablist"
                  aria-label="Pilih Periode Jadwal"
                  className="inline-flex items-center p-1 rounded-full bg-purple-50 border border-purple-100"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activePeriod === 'periode1'}
                    onClick={() => {
                      setActivePeriod('periode1');
                      setConfirmReset(false);
                      setValidationError(null);
                      setFeedback(null);
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      activePeriod === 'periode1'
                        ? 'bg-[#4A1D7E] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#4A1D7E]'
                    }`}
                  >
                    Periode 1 (Jan - Jun)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activePeriod === 'periode2'}
                    onClick={() => {
                      setActivePeriod('periode2');
                      setConfirmReset(false);
                      setValidationError(null);
                      setFeedback(null);
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      activePeriod === 'periode2'
                        ? 'bg-[#4A1D7E] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#4A1D7E]'
                    }`}
                  >
                    Periode 2 (Jul - Des)
                  </button>
                </div>

                {/* Compact HC Info Box */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-1.5 text-[11px] leading-snug">
                  <div className="flex items-center gap-1.5 font-bold text-[#241B2B]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#4A1D7E] shrink-0" aria-hidden="true" />
                    <span>Eksklusif Committee HC (Pusat)</span>
                  </div>
                  <div className="text-[10.5px] text-slate-500 mt-0.5 tabular-nums">
                    Update Terakhir: {formatIsoDateId(settings.updatedAt)} • Sumber:{' '}
                    <span className="uppercase font-semibold text-slate-700">{persistenceSource}</span> • Total{' '}
                    {circles.length} Circle
                  </div>
                </div>
              </div>
            </div>

            {/* B. Strip Live Preview Timeline Horizontal 6 Tahap (Status-Based: Shade Abu & Ungu Ube) */}
            <div className="space-y-2">
              <div className="overflow-x-auto pb-1">
                <div className="min-w-[820px] flex items-center justify-between gap-2 py-1">
                  {timelineNodes.map((node, idx) => {
                    const st = TIMELINE_STATUS_STYLES[node.status];
                    return (
                      <React.Fragment key={node.num}>
                        <div className="flex flex-col items-start gap-1.5 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center justify-center h-5 min-w-[24px] px-1.5 rounded-full text-[10.5px] tabular-nums transition-colors ${st.circleCls}`}
                            >
                              {node.num}
                            </span>
                            <span className={`text-xs whitespace-nowrap ${st.titleCls}`}>
                              {node.title}
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10.5px] whitespace-nowrap tabular-nums transition-colors ${st.pillCls}`}
                          >
                            {node.pill}
                          </span>
                        </div>
                        {idx < timelineNodes.length - 1 && (
                          <ArrowRight
                            className="h-3.5 w-3.5 text-slate-300 shrink-0 mt-1"
                            aria-hidden="true"
                          />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* Compact Mini Impact Strip (Monochrome Neutral/Purple) */}
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 pt-1">
                <span className="font-semibold text-slate-500">
                  Simulasi Dampak ({previewStats.total} Circle):
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700 tabular-nums">
                  Selesai <strong className="text-[#4A1D7E]">{previewStats.selesai}</strong>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 border border-purple-100 px-2.5 py-0.5 font-semibold text-purple-700 tabular-nums">
                  On Track <strong>{previewStats.onTrack}</strong>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700 tabular-nums">
                  Terlambat <strong className="text-slate-900">{previewStats.terlambat}</strong>
                </span>
              </div>
            </div>

            {/* C. Grid Form 6 Card Kronologis (2 Kolom × 3 Baris di Desktop, 1 Kolom di Mobile) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* 01. Sesi Registrasi & Risalah 8-Step */}
              <div className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-[13px] font-extrabold text-[#241B2B]">
                    01. Sesi Registrasi &amp; Risalah 8-Step
                  </h4>
                  <span className="rounded-full bg-[#F1EEF6] text-[#5B3E82] border border-[#E4DAF0] px-2.5 py-0.5 text-[10.5px] font-medium">
                    Tahap Persiapan
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Mulai Registrasi</span>
                    <input
                      type="date"
                      value={activeSched.registrasi?.startDate || ''}
                      onChange={e =>
                        updatePendampinganField(activePeriod, 'registrasi', 'startDate', e.target.value)
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Akhir Registrasi</span>
                    <input
                      type="date"
                      value={activeSched.registrasi?.endDate || ''}
                      onChange={e =>
                        updatePendampinganField(activePeriod, 'registrasi', 'endDate', e.target.value)
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Mulai Risalah</span>
                    <input
                      type="date"
                      value={activeSched.risalah8Step?.startDate || ''}
                      onChange={e =>
                        updatePendampinganField(activePeriod, 'risalah8Step', 'startDate', e.target.value)
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Akhir Risalah</span>
                    <input
                      type="date"
                      value={activeSched.risalah8Step?.endDate || ''}
                      onChange={e =>
                        updatePendampinganField(activePeriod, 'risalah8Step', 'endDate', e.target.value)
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                </div>
              </div>

              {/* 02. Pendampingan 1 */}
              <div className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-[13px] font-extrabold text-[#241B2B]">
                    02. Pendampingan 1
                  </h4>
                  <span className="rounded-full bg-[#EBE4F3] text-[#4B2E72] border border-[#D6C9E8] px-2.5 py-0.5 text-[10.5px] font-semibold">
                    Wajib Step 1-4 Approved
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Tanggal Mulai</span>
                    <input
                      type="date"
                      value={activeSched.pendampingan1.startDate}
                      onChange={e =>
                        updatePendampinganField(activePeriod, 'pendampingan1', 'startDate', e.target.value)
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">
                      Batas Akhir (Tenggat Step 4)
                    </span>
                    <input
                      type="date"
                      value={activeSched.pendampingan1.endDate}
                      onChange={e =>
                        updatePendampinganField(activePeriod, 'pendampingan1', 'endDate', e.target.value)
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">
                  Circle harus disetujui Step 1-4 sebelum tenggat.
                </p>
              </div>

              {/* 03. Pendampingan 2 */}
              <div className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-[13px] font-extrabold text-[#241B2B]">
                    03. Pendampingan 2
                  </h4>
                  <span className="rounded-full bg-[#F1EEF6] text-[#5B3E82] border border-[#E4DAF0] px-2.5 py-0.5 text-[10.5px] font-medium">
                    Wajib Step 5-8 Approved
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Tanggal Mulai</span>
                    <input
                      type="date"
                      value={activeSched.pendampingan2.startDate}
                      onChange={e =>
                        updatePendampinganField(activePeriod, 'pendampingan2', 'startDate', e.target.value)
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">
                      Batas Akhir (Tenggat Step 8)
                    </span>
                    <input
                      type="date"
                      value={activeSched.pendampingan2.endDate}
                      onChange={e =>
                        updatePendampinganField(activePeriod, 'pendampingan2', 'endDate', e.target.value)
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">
                  Circle harus disetujui Step 5-8 sebelum tenggat.
                </p>
              </div>

              {/* 04. Penyisihan (Masa Penjurian) */}
              <div className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-[13px] font-extrabold text-[#241B2B]">
                    04. Penyisihan (Masa Penjurian)
                  </h4>
                  <span className="rounded-full bg-[#F1EEF6] text-[#5B3E82] border border-[#E4DAF0] px-2.5 py-0.5 text-[10.5px] font-medium">
                    Kunci Submit &amp; Approve
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Mulai Dikunci</span>
                    <input
                      type="date"
                      value={activeSched.penyisihan.startDate}
                      onChange={e =>
                        updatePendampinganField(activePeriod, 'penyisihan', 'startDate', e.target.value)
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Selesai Penyisihan</span>
                    <input
                      type="date"
                      value={activeSched.penyisihan.endDate}
                      onChange={e =>
                        updatePendampinganField(activePeriod, 'penyisihan', 'endDate', e.target.value)
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">
                  Circle dikunci dari submit/ganti Risalah selama penjurian.
                </p>
              </div>

              {/* 05. Presentasi Final */}
              <div className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-[13px] font-extrabold text-[#241B2B]">
                    05. Presentasi Final
                  </h4>
                  <span className="rounded-full bg-[#F1EEF6] text-[#5B3E82] border border-[#E4DAF0] px-2.5 py-0.5 text-[10.5px] font-medium">
                    Penjurian Final Makalah
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Tanggal Mulai</span>
                    <input
                      type="date"
                      value={activeSched.final.startDate}
                      onChange={e =>
                        updatePendampinganField(activePeriod, 'final', 'startDate', e.target.value)
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">Tanggal Selesai</span>
                    <input
                      type="date"
                      value={activeSched.final.endDate}
                      onChange={e =>
                        updatePendampinganField(activePeriod, 'final', 'endDate', e.target.value)
                      }
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                </div>
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600">Keterangan</span>
                  <textarea
                    rows={2}
                    value={activeSched.final.note || ''}
                    onChange={e =>
                      updatePendampinganField(activePeriod, 'final', 'note', e.target.value)
                    }
                    placeholder="Penjurian final makalah & presentasi QCC."
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#241B2B] leading-relaxed focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                  />
                </label>
              </div>

              {/* 06. Penganugerahan (Awarding) — Seragam Ungu + Putih + Abu Netral */}
              <div
                id="awarding-schedule-section"
                className="rounded-xl border border-slate-200/80 bg-white p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs sm:text-[13px] font-extrabold text-[#241B2B]">
                    06. Konvensi &amp; Penghargaan / Awarding
                  </h4>
                  <span className="rounded-full bg-[#F1EEF6] text-[#5B3E82] border border-[#E4DAF0] px-2.5 py-0.5 text-[10.5px] font-medium">
                    Piala, Sertifikat &amp; Hadiah
                  </span>
                </div>

                {/* Mode: 2 inline radio buttons */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-slate-600">Mode</span>
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#241B2B] cursor-pointer">
                      <input
                        type="radio"
                        name={`awarding-mode-${activePeriod}`}
                        checked={activeSched.penganugerahan.mode === 'SCHEDULED'}
                        onChange={() =>
                          updateAwardingField(activePeriod, {
                            mode: 'SCHEDULED',
                            startDate: activeSched.penganugerahan.startDate || '2027-09-10',
                            endDate:
                              activeSched.penganugerahan.endDate ||
                              activeSched.penganugerahan.startDate ||
                              '2027-09-10'
                          })
                        }
                        className="accent-[#4A1D7E] h-4 w-4 cursor-pointer"
                      />
                      <span>Tetapkan Tanggal</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#241B2B] cursor-pointer">
                      <input
                        type="radio"
                        name={`awarding-mode-${activePeriod}`}
                        checked={activeSched.penganugerahan.mode === 'TBA'}
                        onChange={() =>
                          updateAwardingField(activePeriod, {
                            mode: 'TBA'
                          })
                        }
                        className="accent-[#4A1D7E] h-4 w-4 cursor-pointer"
                      />
                      <span>Dilaksanakan di Lain Waktu (TBA)</span>
                    </label>
                  </div>
                </div>

                {activeSched.penganugerahan.mode === 'SCHEDULED' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-600">
                        Tanggal Mulai Awarding
                      </span>
                      <input
                        type="date"
                        value={activeSched.penganugerahan.startDate}
                        onChange={e =>
                          updateAwardingField(activePeriod, { startDate: e.target.value })
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-600">
                        Tanggal Selesai (boleh sama = 1 hari)
                      </span>
                      <input
                        type="date"
                        value={activeSched.penganugerahan.endDate}
                        onChange={e =>
                          updateAwardingField(activePeriod, { endDate: e.target.value })
                        }
                        className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                      />
                    </label>
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-purple-200 bg-purple-50/40 px-3 py-2 text-[11px] text-slate-600">
                    Mode <strong className="text-[#4A1D7E]">TBA / Di Lain Waktu</strong> aktif: tanggal tidak wajib diisi.
                  </div>
                )}

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#241B2B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activeSched.penganugerahan.isCombinedPeriods)}
                    onChange={e =>
                      updateAwardingField(activePeriod, { isCombinedPeriods: e.target.checked })
                    }
                    className="accent-[#4A1D7E] h-4 w-4 rounded cursor-pointer"
                  />
                  <span>Acara puncak gabungan Periode 1 &amp; Periode 2</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">
                      Waktu Acara (opsional)
                    </span>
                    <input
                      type="text"
                      value={activeSched.penganugerahan.timeLabel || ''}
                      onChange={e =>
                        updateAwardingField(activePeriod, { timeLabel: e.target.value })
                      }
                      placeholder="08.00 – 12.20 WIB"
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600">
                      Lokasi / Tempat (opsional)
                    </span>
                    <input
                      type="text"
                      value={activeSched.penganugerahan.location || ''}
                      onChange={e =>
                        updateAwardingField(activePeriod, { location: e.target.value })
                      }
                      placeholder="Puncak Konvensi AICON 2027"
                      className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#241B2B] focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600">
                    Catatan / Informasi Konvensi &amp; Penghargaan / Awarding
                  </span>
                  <textarea
                    rows={3}
                    value={activeSched.penganugerahan.note || ''}
                    onChange={e =>
                      updateAwardingField(activePeriod, { note: e.target.value })
                    }
                    placeholder="Penganugerahan gabungan Periode 1 & Periode 2 — piala, sertifikat, dan uang pembinaan."
                    className="w-full min-h-[84px] rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-[#241B2B] leading-relaxed focus:outline-none focus:border-[#6D28D9] focus:ring-2 focus:ring-purple-200/60"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* D. Static Footer Aksi Mandiri (Hanya 1 Kali di Bagian Bawah Card Tab Jadwal) */}
          <div className="border-t border-slate-100 bg-slate-50/60 px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="text-xs font-medium text-slate-600">
              {isActivePeriodDirty ? (
                <span className="text-[#4A1D7E] font-bold">
                  Ada perubahan jadwal Periode {activePeriodNumber} yang belum disimpan.
                </span>
              ) : (
                <span>
                  Semua pengaturan jadwal Periode {activePeriodNumber} sudah tersimpan.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {confirmReset ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="h-9 px-3.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResetActivePeriodToDefault()}
                    disabled={saving}
                    className="h-9 px-4 rounded-full bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    Konfirmasi Reset
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  disabled={saving}
                  className="h-9 px-4 rounded-full border border-slate-200 bg-white hover:bg-purple-50 hover:border-purple-200 text-xs font-semibold text-slate-700 hover:text-[#4A1D7E] inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Default</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleSaveActivePeriod()}
                disabled={saving}
                className="h-9 px-5 rounded-full bg-[#4A1D7E] hover:bg-[#3b1666] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>
                  {saving ? 'Menyimpan...' : `Simpan Jadwal Periode ${activePeriodNumber}`}
                </span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* ================= TAB 2: NOTIFIKASI WA BULANAN ================= */}
      {activeSettingsTab === 'wa' && (
      <section className="rounded-2xl border border-[#E8E1EF] bg-white p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex items-start gap-2.5">
          <Bell className="h-5 w-5 text-[#4B1C75] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-[15px] font-extrabold text-[#241B2B]">
              Notifikasi WA Bulanan ke PIC Komite Unit Usaha
            </h3>
            <p className="text-[11.5px] text-[#756B7D]">
              Dikirim setiap awal bulan (tanggal 1, pukul 08:00 WIB) ke penanggung jawab masing-masing unit.
            </p>
          </div>
        </div>

        {/* WA Gateway Integration Panel (No WhatsApp Web Login Required) */}
        <div className="rounded-2xl border border-[#DDC9EB] bg-gradient-to-br from-[#F8F5FD] to-white p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-[#4B1C75] text-white flex items-center justify-center shrink-0">
                <Zap className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs sm:text-[13px] font-extrabold text-[#32114E]">
                  Koneksi WA Gateway Otomatis (Tanpa Login WhatsApp Web)
                </div>
                <div className="text-[11px] text-[#756B7D]">
                  {gwProvider === 'meta_cloud'
                    ? 'Resmi dari Meta (anti-banned, tanpa scan QR). Gunakan Phone Number ID & Access Token dari developers.facebook.com.'
                    : 'Cukup scan QR 1x di dashboard provider, lalu tempel API Token di bawah agar pengiriman laporan otomatis bulanan berjalan.'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {gwLoading ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#DDC9EB] bg-white px-2.5 py-1 text-[10.5px] font-bold text-[#756B7D]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>Memeriksa status...</span>
                </span>
              ) : !isWaGatewayActiveSaved ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#FECDD3] bg-[#FDECEF] px-2.5 py-1 text-[10.5px] font-extrabold text-[#BE123C]">
                  <AlertCircle className="h-3 w-3" />
                  <span>WA Gateway Nonaktif</span>
                </span>
              ) : gwStatus?.configured && !gwNotDeployed ? (
                <>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#E8F8F0] px-2.5 py-1 text-[10.5px] font-extrabold text-[#15803D]">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>
                      WA Gateway Aktif (
                      {gwStatus.provider === 'meta_cloud'
                        ? 'META CLOUD'
                        : gwStatus.provider.toUpperCase()}
                      )
                    </span>
                  </span>
                  {gwStatus.triggerActive && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#DDC9EB] bg-[#F1EAF8] px-2.5 py-1 text-[10.5px] font-bold text-[#4B1C75]">
                      <Bell className="h-3 w-3" />
                      <span>Auto Tanggal 1, 08:00 WIB</span>
                    </span>
                  )}
                </>
              ) : gwTokenInput.trim() ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#DDC9EB] bg-[#F1EAF8] px-2.5 py-1 text-[10.5px] font-extrabold text-[#4B1C75]">
                  <Zap className="h-3 w-3" />
                  <span>Siap Uji Langsung (Proxy Lokal)</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FEF5E7] px-2.5 py-1 text-[10.5px] font-bold text-[#B45309]">
                  <AlertTriangle className="h-3 w-3" />
                  <span>Belum Terhubung — Fallback wa.me</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            <label className="block space-y-1.5">
              <span className="block text-[11px] font-bold text-[#4B1C75]">Provider Gateway</span>
              <div className="relative">
                <select
                  value={gwProvider}
                  onChange={e => handleProviderChange(e.target.value as WaGatewayProvider)}
                  className="w-full h-10 appearance-none rounded-xl border border-[#DDC9EB] bg-white pl-3 pr-8 text-xs font-semibold text-[#241B2B] leading-none focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20 cursor-pointer"
                >
                  <option value="meta_cloud">Meta WhatsApp Cloud API (Resmi — Anti Banned)</option>
                  <option value="fonnte">Fonnte (Gratis 1.000 pesan/bln)</option>
                  <option value="wablas">Wablas</option>
                  <option value="webhook">Custom Webhook</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5B5263]"
                  aria-hidden="true"
                />
              </div>
            </label>

            {gwProvider === 'meta_cloud' ? (
              <label className="block space-y-1.5">
                <span className="block text-[11px] font-bold text-[#4B1C75]">
                  Phone Number ID (Meta)
                </span>
                <input
                  type="text"
                  value={metaPhoneNumberId}
                  onChange={e => {
                    setMetaPhoneNumberId(e.target.value);
                    setWaActionFeedback(null);
                  }}
                  placeholder="Contoh: 523418901234567"
                  className="w-full h-10 rounded-xl border border-[#DDC9EB] bg-white px-3 text-xs font-mono text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </label>
            ) : (
              <label className="block space-y-1.5">
                <span className="block text-[11px] font-bold text-[#4B1C75]">Endpoint API</span>
                <input
                  type="url"
                  value={gwUrl}
                  onChange={e => {
                    setGwUrl(e.target.value);
                    setWaActionFeedback(null);
                  }}
                  placeholder="https://api.fonnte.com/send"
                  className="w-full h-10 rounded-xl border border-[#DDC9EB] bg-white px-3 text-xs font-mono text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </label>
            )}

            <label className="block space-y-1.5">
              <span className="block text-[11px] font-bold text-[#4B1C75]">
                {gwProvider === 'meta_cloud'
                  ? 'Access Token (Meta)'
                  : `API Token Device ${gwProvider === 'fonnte' ? '(Fonnte)' : ''}`}
              </span>
              <div className="relative">
                <input
                  type={showToken ? 'text' : 'password'}
                  value={gwTokenInput}
                  onChange={e => {
                    setGwTokenInput(e.target.value);
                    setWaActionFeedback(null);
                  }}
                  placeholder={
                    gwStatus?.hasToken && gwStatus.provider === gwProvider
                      ? `Tersimpan (${gwStatus.maskedToken}) — kosongkan jika tetap`
                      : gwProvider === 'meta_cloud'
                      ? 'EAAxxxx... (System User Permanent Token)'
                      : 'Tempel token dari menu Device'
                  }
                  autoComplete="off"
                  className="w-full h-10 rounded-xl border border-[#DDC9EB] bg-white pl-3 pr-9 text-xs font-mono text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowToken(prev => !prev)}
                  title={showToken ? 'Sembunyikan token' : 'Tampilkan token'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#756B7D] hover:text-[#4B1C75] cursor-pointer"
                >
                  {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <div className="block space-y-1.5">
              <span className="block text-[11px] font-bold text-[#4B1C75]">
                Jadwal Kirim Otomatis
              </span>
              <div
                role="textbox"
                aria-readonly="true"
                aria-label="Jadwal Kirim Otomatis"
                className="w-full h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 flex items-center cursor-default select-none truncate"
              >
                1 Bulan Sekali (Tanggal 1, 08:00 WIB)
              </div>
            </div>
          </div>

          {/* Meta Cloud API Template & Mode Settings */}
          {gwProvider === 'meta_cloud' && (
            <div className="rounded-xl border border-[#DDC9EB] bg-white p-3.5 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-[10.5px] font-bold text-[#4B1C75]">
                    Mode Pengiriman Meta
                  </span>
                  <select
                    value={metaMessageMode}
                    onChange={e => setMetaMessageMode(e.target.value as MetaWaMessageMode)}
                    className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-[#F8F5FD] px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#8B3FC7]"
                  >
                    <option value="template">Template Resmi (Wajib untuk otomatis bulanan)</option>
                    <option value="text">Teks Bebas (Hanya dalam jendela chat 24 jam)</option>
                  </select>
                </label>

                {metaMessageMode === 'template' && (
                  <>
                    <label className="block space-y-1">
                      <span className="text-[10.5px] font-bold text-[#4B1C75]">
                        Nama Template Meta
                      </span>
                      <input
                        type="text"
                        value={metaTemplateName}
                        onChange={e => setMetaTemplateName(e.target.value)}
                        placeholder="aicon_laporan_mingguan_qcc"
                        className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-mono text-[#241B2B] focus:outline-none focus:border-[#8B3FC7]"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[10.5px] font-bold text-[#4B1C75]">
                        Kode Bahasa Template
                      </span>
                      <input
                        type="text"
                        value={metaTemplateLang}
                        onChange={e => setMetaTemplateLang(e.target.value)}
                        placeholder="id"
                        className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-mono text-[#241B2B] focus:outline-none focus:border-[#8B3FC7]"
                      />
                    </label>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMetaMessageMode('template');
                      setMetaTemplateName('hello_world');
                      setMetaTemplateLang('en_US');
                      setWaActionFeedback(null);
                    }}
                    className="rounded-lg border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] px-2.5 py-1 text-[10.5px] font-bold text-[#4B1C75] cursor-pointer"
                  >
                    Preset: Test hello_world
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMetaMessageMode('template');
                      setMetaTemplateName('aicon_laporan_mingguan_qcc');
                      setMetaTemplateLang('id');
                      setWaActionFeedback(null);
                    }}
                    className="rounded-lg border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] px-2.5 py-1 text-[10.5px] font-bold text-[#4B1C75] cursor-pointer"
                  >
                    Preset: AICON Bulanan (id)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowMetaGuide(prev => !prev)}
                  className="text-[11px] font-bold text-[#8B3FC7] hover:text-[#4B1C75] underline cursor-pointer"
                >
                  {showMetaGuide
                    ? 'Sembunyikan Format Template Meta'
                    : 'Lihat Format Template Utility untuk Meta WhatsApp Manager'}
                </button>
              </div>

              <div className="text-[10.5px] text-[#756B7D] font-mono break-all">
                Endpoint otomatis:{' '}
                {metaPhoneNumberId.replace(/[^\d]/g, '').trim()
                  ? `https://graph.facebook.com/${metaApiVersion}/${metaPhoneNumberId.replace(/[^\d]/g, '').trim()}/messages`
                  : 'Isi Phone Number ID di atas'}
              </div>

              {showMetaGuide && (
                <div className="rounded-lg border border-[#E8E1EF] bg-[#F8F5FC] p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="font-bold text-[#32114E]">
                      Nama: <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-[#DDC9EB]">aicon_laporan_mingguan_qcc</code> · Kategori: <strong>Utility</strong> · Bahasa: <strong>Indonesian (id)</strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyMetaTemplate()}
                      className="inline-flex items-center gap-1 rounded-md border border-[#DDC9EB] bg-white hover:bg-[#F1EAF8] px-2.5 py-1 text-[10.5px] font-bold text-[#4B1C75] cursor-pointer"
                    >
                      {copiedMetaTemplate ? (
                        <>
                          <Check className="h-3 w-3 text-[#15803D]" />
                          <span className="text-[#15803D]">Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Salin Format Template</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap rounded-md border border-[#E8E1EF] bg-white p-2.5 text-[11px] font-sans text-[#241B2B] leading-relaxed">
                    {metaTemplateBodySample}
                  </pre>
                  <div className="text-[10.5px] text-[#756B7D]">
                    Pemetaan variabel otomatis: <strong>{'{{1}}'}</strong> Nama PIC · <strong>{'{{2}}'}</strong> Unit Usaha · <strong>{'{{3}}'}</strong> Tanggal · <strong>{'{{4}}'}</strong> Ringkasan Angka · <strong>{'{{5}}'}</strong> Daftar Circle Terlambat · <strong>{'{{6}}'}</strong> Tahun Konvensi.
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer: Left Segmented Toggle (Aktif | Nonaktif) + Right Single Save Button */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-slate-700">Status WA Gateway</span>
              <div
                role="radiogroup"
                aria-label="Status WA Gateway"
                className="inline-flex items-center p-1 rounded-full bg-purple-50 border border-purple-100"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={gwEnabledDraft}
                  onClick={() => {
                    setGwEnabledDraft(true);
                    setWaActionFeedback(null);
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    gwEnabledDraft
                      ? 'bg-[#4A1D7E] text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Aktif
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={!gwEnabledDraft}
                  onClick={() => {
                    setGwEnabledDraft(false);
                    setWaActionFeedback(null);
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    !gwEnabledDraft
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-slate-500 hover:text-slate-700'
                  }`}
                >
                  Nonaktif
                </button>
              </div>
              {hasUnsavedWaToggle && (
                <span className="text-[11px] font-semibold text-amber-700">
                  Belum disimpan
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleSaveGatewayConfig()}
              disabled={gwSaving}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#4A1D7E] hover:bg-[#3b1666] disabled:opacity-60 text-white px-5 py-2.5 text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              {gwSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{gwSaving ? 'Menyimpan...' : 'Simpan'}</span>
            </button>
          </div>

          {gwNotDeployed && (
            <div className="rounded-lg border border-[#FDE68A] bg-[#FEF5E7] px-3 py-2 text-[11px] text-[#B45309] leading-relaxed">
              <strong>Catatan Apps Script:</strong> Versi <code className="font-mono font-bold">gas/Code.gs</code> yang aktif di server Google belum memuat aksi WA Gateway terbaru. Setelah selesai uji, salin isi <code className="font-mono font-bold">gas/Code.gs</code> ke Apps Script Editor → <strong>Deploy → Manage deployments → Edit → New version</strong> agar pengiriman otomatis bulanan (Tanggal 1, 08:00 WIB) berjalan 24/7.
            </div>
          )}
        </div>

        {/* Sender PIC HC WhatsApp Number */}
        <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FC] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-lg bg-white border border-[#DDC9EB] flex items-center justify-center shrink-0">
              <Phone className="h-4 w-4 text-[#4B1C75]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#32114E]">
                No. WA PIC Pengirim (HC)
              </div>
              <div className="text-[11px] text-[#756B7D]">
                Nomor WhatsApp pengirim utama untuk distribusi &amp; uji coba notifikasi mingguan.
              </div>
            </div>
          </div>
          <div className="flex flex-col sm:items-end gap-1 shrink-0 w-full sm:w-auto">
            <input
              type="tel"
              value={draft.weeklyWa.senderPhone || ''}
              onChange={e => {
                setDraft(prev => ({
                  ...prev,
                  weeklyWa: { ...prev.weeklyWa, senderPhone: e.target.value }
                }));
                setFeedback(null);
              }}
              placeholder="+62 851-7849-5411"
              className="w-full sm:w-[220px] h-9 rounded-lg border border-[#DDC9EB] bg-white px-3 text-xs font-mono font-semibold text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
            />
            {normalizeWaPhoneId(draft.weeklyWa.senderPhone) && (
              <span className="text-[10px] font-semibold text-[#756B7D] font-mono">
                Format WA: {normalizeWaPhoneId(draft.weeklyWa.senderPhone)}
              </span>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#E8E1EF]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8F5FC] text-[11px] font-bold text-[#4B1C75] border-b border-[#E8E1EF]">
                <th className="py-3 pl-4 pr-3 min-w-[150px]">Unit Usaha</th>
                <th className="py-3 px-3 min-w-[170px]">Nama PIC Komite</th>
                <th className="py-3 px-3 min-w-[160px]">No. WhatsApp PIC</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Terlambat</th>
                <th className="py-3 pl-3 pr-4 text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E1EF] text-xs">
              {allUnits.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-[#756B7D]">
                    Belum ada Unit Usaha terdeteksi.
                  </td>
                </tr>
              ) : (
                allUnits.map(unit => {
                  const contact = getContactForUnit(unit);
                  const unitCircles = circlesByUnit.get(unit.toUpperCase()) || [];
                  const lateCount = unitCircles.filter(
                    c => evaluateCircleHealth(c, draft).status === 'TERLAMBAT'
                  ).length;
                  const normalizedPhone = normalizeWaPhoneId(contact.phone);
                  const isPreviewOpen = previewUnit === unit;
                  const digestText = isPreviewOpen
                    ? buildUnitWeeklyWaDigestText(
                        unit,
                        contact.picName || unit,
                        unitCircles,
                        draft
                      )
                    : '';

                  return (
                    <React.Fragment key={unit}>
                      <tr className="hover:bg-[#F8F5FC]/70 transition-colors">
                        <td className="py-2.5 pl-4 pr-3 font-bold text-[#241B2B]">
                          <div>{unit}</div>
                          <div className="text-[10.5px] font-medium text-[#756B7D]">
                            {unitCircles.length} Circle
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="text"
                            value={contact.picName}
                            onChange={e => updateUnitContact(unit, 'picName', e.target.value)}
                            placeholder="Nama PIC Komite Unit"
                            className="w-full h-8 rounded-lg border border-[#E8E1EF] bg-white px-2.5 text-xs text-[#241B2B] focus:outline-none focus:border-[#8B3FC7]"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="tel"
                            value={contact.phone}
                            onChange={e => updateUnitContact(unit, 'phone', e.target.value)}
                            placeholder="0812xxxxxxxx"
                            className="w-full h-8 rounded-lg border border-[#E8E1EF] bg-white px-2.5 text-xs font-mono text-[#241B2B] focus:outline-none focus:border-[#8B3FC7]"
                          />
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums border ${
                              lateCount > 0
                                ? 'bg-[#FDECEF] text-[#BE123C] border-[#FECDD3]'
                                : 'bg-[#E8F8F0] text-[#15803D] border-[#BBF7D0]'
                            }`}
                          >
                            {lateCount}
                          </span>
                        </td>
                        <td className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewUnit(prev => (prev === unit ? null : unit))
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                                isPreviewOpen
                                  ? 'border-[#8B3FC7] bg-[#F1EAF8] text-[#4B1C75]'
                                  : 'border-[#DDC9EB] bg-white hover:bg-[#F8F5FD] text-[#4B1C75]'
                              }`}
                            >
                              {isPreviewOpen ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                              <span>Preview</span>
                            </button>
                            {canDirectSend ? (
                              <>
                                <button
                                  type="button"
                                  disabled={sendingUnit === unit}
                                  onClick={() => void handleDirectSendUnitWa(unit)}
                                  title={
                                    normalizedPhone
                                      ? `Kirim langsung tanpa buka WA Web ke ${normalizedPhone}`
                                      : 'Isi nomor WhatsApp PIC terlebih dahulu'
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] hover:bg-[#762EAA] disabled:opacity-60 text-white px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer"
                                >
                                  {sendingUnit === unit ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Send className="h-3.5 w-3.5" />
                                  )}
                                  <span>{sendingUnit === unit ? 'Mengirim...' : 'Kirim Otomatis'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSendUnitWa(unit)}
                                  title="Cadangan: buka WhatsApp Web (wa.me)"
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E8E1EF] bg-white hover:bg-[#F8F5FD] text-[#756B7D] hover:text-[#4B1C75] px-2 py-1.5 text-[10.5px] font-semibold transition-colors cursor-pointer"
                                >
                                  <span>wa.me</span>
                                  <ExternalLink className="h-3 w-3 opacity-80" />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSendUnitWa(unit)}
                                title={
                                  normalizedPhone
                                    ? `Buka WhatsApp ke ${normalizedPhone}`
                                    : 'Nomor belum diisi — klik untuk buka WhatsApp dan pilih kontak'
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] hover:bg-[#762EAA] text-white px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                <span>Kirim WA</span>
                                <ExternalLink className="h-3 w-3 opacity-80" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {isPreviewOpen && (
                        <tr className="bg-[#F8F5FD]">
                          <td colSpan={5} className="px-4 py-3.5">
                            <div className="rounded-xl border border-[#DDC9EB] bg-white p-3.5 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#756B7D]">
                                  <span>
                                    Pengirim:{' '}
                                    <strong className="font-mono text-[#32114E]">
                                      {draft.weeklyWa.senderPhone || '-'}
                                    </strong>
                                  </span>
                                  <span>
                                    Tujuan ({contact.picName || unit}):{' '}
                                    <strong className="font-mono text-[#32114E]">
                                      {normalizedPhone || 'Nomor belum diisi'}
                                    </strong>
                                  </span>
                                </div>
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyDigestText(unit, digestText)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDC9EB] bg-[#F8F5FD] hover:bg-[#F1EAF8] px-2.5 py-1.5 text-[11px] font-bold text-[#4B1C75] transition-colors cursor-pointer"
                                  >
                                    {copiedUnit === unit ? (
                                      <>
                                        <Check className="h-3.5 w-3.5 text-[#15803D]" />
                                        <span className="text-[#15803D]">Tersalin</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="h-3.5 w-3.5" />
                                        <span>Salin Teks</span>
                                      </>
                                    )}
                                  </button>
                                  {canDirectSend && (
                                    <button
                                      type="button"
                                      disabled={sendingUnit === unit}
                                      onClick={() => void handleDirectSendUnitWa(unit)}
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] hover:bg-[#762EAA] disabled:opacity-60 text-white px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer"
                                    >
                                      {sendingUnit === unit ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <Send className="h-3.5 w-3.5" />
                                      )}
                                      <span>
                                        {sendingUnit === unit
                                          ? 'Mengirim...'
                                          : 'Kirim Langsung (WA Gateway)'}
                                      </span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleSendUnitWa(unit)}
                                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                                      canDirectSend
                                        ? 'border border-[#DDC9EB] bg-white hover:bg-[#F8F5FD] text-[#4B1C75]'
                                        : 'bg-[#8B3FC7] hover:bg-[#762EAA] text-white'
                                    }`}
                                  >
                                    <MessageSquare className="h-3.5 w-3.5" />
                                    <span>{canDirectSend ? 'wa.me' : 'Buka WhatsApp & Kirim'}</span>
                                    <ExternalLink className="h-3 w-3 opacity-80" />
                                  </button>
                                </div>
                              </div>
                              <pre className="whitespace-pre-wrap break-words rounded-lg border border-[#E8E1EF] bg-[#F8F5FC] p-3 text-[11.5px] font-sans leading-relaxed text-[#241B2B]">
                                {digestText}
                              </pre>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Dedicated Partial Save Footer for PIC Unit Contacts */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="text-xs font-medium text-slate-600">
            {isContactsDirty ? (
              <span className="text-[#4A1D7E] font-bold">
                Ada perubahan daftar kontak WA PIC Unit yang belum disimpan.
              </span>
            ) : (
              <span>Daftar kontak WA PIC Unit sudah tersimpan.</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleSaveUnitContacts()}
            disabled={savingContacts || !isContactsDirty}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#4A1D7E] hover:bg-[#3b1666] disabled:opacity-50 text-white px-5 py-2 text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            {savingContacts ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>{savingContacts ? 'Menyimpan...' : 'Simpan Kontak PIC'}</span>
          </button>
        </div>
      </section>
      )}
    </div>
  );
};
