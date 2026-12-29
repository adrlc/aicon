// src/components/committee/HcScheduleSettingsTab.tsx
// Exclusive Read & Write settings workspace for Committee HC (Pusat):
// 1. Jadwal Pendampingan 1 (Step 1–4 Approved) & Pendampingan 2 (Step 5–8 Approved) per Periode 1 & Periode 2
//    with live 3-status impact preview (Selesai / On Track / Terlambat)
// 2. Notifikasi WA Mingguan ke PIC Komite Unit Usaha (1-klik wa.me + siap trigger otomatis Senin 08:00 WIB di GAS)
// 3. Global QCC Main Event Schedule (5 Convention Milestones)

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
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
  gasSendWeeklyWaDigestNow,
  isGasBackendConfigured,
  sendWaViaLocalProxy,
  type GasReviewerCircleItem,
  type GasWaGatewayStatus,
  type MetaWaMessageMode,
  type WaGatewayProvider
} from '../../services/gasApi';
import {
  DEFAULT_HC_QCC_SETTINGS,
  type HcQccSettings,
  type MainEventMilestone,
  type PeriodPendampinganSchedule,
  type UnitPicWaContact
} from '../../types/hcSettings';
import {
  saveHcQccSettings,
  type SettingsPersistenceTarget
} from '../../services/hcSettingsService';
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

export const HcScheduleSettingsTab: React.FC<HcScheduleSettingsTabProps> = ({
  settings,
  circles,
  availablePicUnits = [],
  actorName,
  persistenceSource,
  onSettingsSaved,
  onGatewayStatusChange
}) => {
  const [draft, setDraft] = useState<HcQccSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'warning'; text: string } | null>(
    null
  );
  const [previewUnit, setPreviewUnit] = useState<string | null>(null);
  const [copiedUnit, setCopiedUnit] = useState<string | null>(null);

  // WA Gateway configuration & direct-send states
  const [gwStatus, setGwStatus] = useState<GasWaGatewayStatus | null>(null);
  const [gwLoading, setGwLoading] = useState(false);
  const [gwSaving, setGwSaving] = useState(false);
  const [gwNotDeployed, setGwNotDeployed] = useState(false);
  const [gwProvider, setGwProvider] = useState<WaGatewayProvider>('fonnte');
  const [gwUrl, setGwUrl] = useState('https://api.fonnte.com/send');
  const [gwTokenInput, setGwTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [gwTriggerEnabled, setGwTriggerEnabled] = useState(true);
  // Meta WhatsApp Cloud API specific fields
  const [metaPhoneNumberId, setMetaPhoneNumberId] = useState('');
  const [metaApiVersion, setMetaApiVersion] = useState('v21.0');
  const [metaMessageMode, setMetaMessageMode] = useState<MetaWaMessageMode>('template');
  const [metaTemplateName, setMetaTemplateName] = useState('aicon_laporan_mingguan_qcc');
  const [metaTemplateLang, setMetaTemplateLang] = useState('id');
  const [showMetaGuide, setShowMetaGuide] = useState(false);
  const [copiedMetaTemplate, setCopiedMetaTemplate] = useState(false);

  const [sendingUnit, setSendingUnit] = useState<string | null>(null);
  const [sendingAll, setSendingAll] = useState(false);
  const [waActionFeedback, setWaActionFeedback] = useState<{
    type: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);

  useEffect(() => {
    setDraft(settings);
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
          setGwProvider(res.data.provider || 'fonnte');
          setGwUrl(res.data.url || (res.data.provider === 'fonnte' ? 'https://api.fonnte.com/send' : ''));
          if (res.data.metaPhoneNumberId) setMetaPhoneNumberId(res.data.metaPhoneNumberId);
          if (res.data.metaApiVersion) setMetaApiVersion(res.data.metaApiVersion);
          if (res.data.metaMessageMode) setMetaMessageMode(res.data.metaMessageMode);
          if (res.data.metaTemplateName) setMetaTemplateName(res.data.metaTemplateName);
          if (res.data.metaTemplateLang) setMetaTemplateLang(res.data.metaTemplateLang);
          setGwTriggerEnabled(Boolean(res.data.triggerActive || res.data.configured));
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

  const canDirectSend = Boolean(
    (gwStatus?.configured && !gwNotDeployed && gwStatus.provider === gwProvider) ||
      (gwProvider === 'meta_cloud'
        ? gwTokenInput.trim() && metaPhoneNumberId.trim()
        : gwTokenInput.trim())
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

  const isDirty = useMemo(() => {
    return (
      JSON.stringify({
        pendampinganSchedules: draft.pendampinganSchedules,
        unitPicContacts: draft.unitPicContacts,
        weeklyWa: draft.weeklyWa,
        mainEvents: draft.mainEvents
      }) !==
      JSON.stringify({
        pendampinganSchedules: settings.pendampinganSchedules,
        unitPicContacts: settings.unitPicContacts,
        weeklyWa: settings.weeklyWa,
        mainEvents: settings.mainEvents
      })
    );
  }, [draft, settings]);

  const currentStats = useMemo(() => summarizeHealth(circles, settings), [circles, settings]);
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

  const handleApplyAwardingToBothPeriods = (sourcePeriodKey: 'periode1' | 'periode2') => {
    setDraft(prev => {
      const sourceAwarding = {
        ...prev.pendampinganSchedules[sourcePeriodKey].penganugerahan,
        isCombinedPeriods: true
      };
      return {
        ...prev,
        pendampinganSchedules: {
          periode1: {
            ...prev.pendampinganSchedules.periode1,
            penganugerahan: { ...sourceAwarding }
          },
          periode2: {
            ...prev.pendampinganSchedules.periode2,
            penganugerahan: { ...sourceAwarding }
          }
        }
      };
    });
    setValidationError(null);
    setFeedback({
      type: 'success',
      text: 'Jadwal Penganugerahan (Awarding) telah disalin ke Periode 1 & Periode 2. Klik "Simpan Jadwal & Notif WA" untuk menyimpan.'
    });
  };

  const updateMainEventField = (
    key: MainEventMilestone['key'],
    field: 'startDate' | 'endDate' | 'note',
    value: string
  ) => {
    setDraft(prev => ({
      ...prev,
      mainEvents: prev.mainEvents.map(ev => (ev.key === key ? { ...ev, [field]: value } : ev))
    }));
    setValidationError(null);
    setFeedback(null);
  };

  const validateDraft = (candidate: HcQccSettings): string | null => {
    const periods: PeriodPendampinganSchedule[] = [
      candidate.pendampinganSchedules.periode1,
      candidate.pendampinganSchedules.periode2
    ];
    for (const p of periods) {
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
    }

    for (const ev of candidate.mainEvents) {
      if (ev.startDate && ev.endDate && ev.endDate < ev.startDate) {
        return `Tanggal selesai tahap "${ev.label}" tidak boleh lebih awal dari tanggal mulainya.`;
      }
    }
    return null;
  };

  const handleSave = async () => {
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

    if (res.warning) {
      setFeedback({ type: 'warning', text: res.warning });
      onSettingsSaved(res.settings, res.warning);
    } else {
      const targetLabel =
        res.persistedTo === 'supabase'
          ? 'Database Supabase'
          : res.persistedTo === 'gas'
          ? 'Google Sheets (Apps Script)'
          : 'Penyimpanan Lokal Browser';
      const msg = `Jadwal Pendampingan & Kontak WA PIC Unit berhasil disimpan ke ${targetLabel}.`;
      setFeedback({ type: 'success', text: msg });
      onSettingsSaved(res.settings, msg);
    }
  };

  const handleResetToDefault = async () => {
    setConfirmReset(false);
    setSaving(true);
    setValidationError(null);
    const res = await saveHcQccSettings(DEFAULT_HC_QCC_SETTINGS, actorName);
    setDraft(res.settings);
    setSaving(false);
    const msg = 'Pengaturan jadwal telah dikembalikan ke default AICON 2027.';
    setFeedback({ type: 'success', text: msg });
    onSettingsSaved(res.settings, msg);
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
      if (isDirty) {
        const err = validateDraft(draft);
        if (!err) {
          const savedSettings = await saveHcQccSettings(draft, actorName);
          onSettingsSaved(savedSettings.settings, 'Pengaturan jadwal tersimpan.');
        }
      }

      if (!isGasBackendConfigured()) {
        if (!gwTokenInput.trim()) {
          setWaActionFeedback({
            type: 'warning',
            text: 'Tempel API Token terlebih dahulu untuk uji kirim langsung via tombol Kirim Otomatis di tabel bawah.'
          });
          return;
        }
        setWaActionFeedback({
          type: 'success',
          text: 'API Token siap dipakai untuk uji kirim langsung via proxy lokal. Hubungkan VITE_GAS_API_URL agar tersimpan permanen & otomatis setiap Senin pagi.'
        });
        return;
      }

      const res = await gasSaveWaGatewayConfig({
        provider: gwProvider,
        url: trimmedUrl,
        ...(gwTokenInput.trim() ? { token: gwTokenInput.trim() } : {}),
        enableWeeklyTrigger: gwTriggerEnabled,
        sendHourWib: draft.weeklyWa.sendHourWib,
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
          setWaActionFeedback({
            type: 'warning',
            text: gwTokenInput.trim()
              ? 'Backend Apps Script belum di-update ke versi terbaru. Token sudah siap dipakai uji langsung lewat tombol Kirim Otomatis (proxy lokal). Untuk jadwal otomatis Senin pagi 24/7, copy-paste gas/Code.gs ke Apps Script lalu Deploy New Version.'
              : 'Backend Apps Script belum di-update ke versi terbaru. Copy-paste gas/Code.gs ke Apps Script lalu Deploy → New version.'
          });
          return;
        }
        setWaActionFeedback({
          type: 'error',
          text: res.error || 'Gagal menyimpan konfigurasi WA Gateway.'
        });
        return;
      }

      if (res.data) {
        setGwStatus(res.data);
        setGwNotDeployed(false);
        setGwTokenInput('');
        onGatewayStatusChange?.(res.data);
        if (res.data.warning) {
          setWaActionFeedback({ type: 'warning', text: res.data.warning });
        } else {
          const hourStr = String(res.data.sendHourWib ?? draft.weeklyWa.sendHourWib).padStart(2, '0');
          const provLabel =
            res.data.provider === 'meta_cloud'
              ? 'META CLOUD API'
              : res.data.provider.toUpperCase();
          setWaActionFeedback({
            type: 'success',
            text: res.data.configured
              ? res.data.triggerActive
                ? `WA Gateway ${provLabel} aktif & jadwal otomatis setiap Senin pukul ${hourStr}:00 WIB telah dipasang.`
                : `WA Gateway ${provLabel} berhasil disimpan di Apps Script.`
              : 'Konfigurasi tersimpan, tetapi Access Token / API Token belum diisi.'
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

  const handleSendAllUnitsNow = async () => {
    if (!canDirectSend) {
      setWaActionFeedback({
        type: 'warning',
        text: 'Hubungkan WA Gateway (isi Token / Phone Number ID) terlebih dahulu sebelum kirim massal.'
      });
      return;
    }

    setSendingAll(true);
    setWaActionFeedback(null);

    try {
      if (isDirty) {
        const err = validateDraft(draft);
        if (!err) {
          const saved = await saveHcQccSettings(draft, actorName);
          onSettingsSaved(saved.settings, 'Pengaturan jadwal tersimpan.');
        }
      }

      const useGas = Boolean(
        gwStatus?.configured &&
          !gwNotDeployed &&
          isGasBackendConfigured() &&
          gwStatus.provider === gwProvider &&
          !gwTokenInput.trim()
      );
      if (useGas) {
        const res = await gasSendWeeklyWaDigestNow({ actorName });
        if (res.ok && res.data) {
          const failedList = (res.data.details || []).filter(d => !d.ok && d.phone);
          setWaActionFeedback({
            type: res.data.sentCount > 0 ? (failedList.length > 0 ? 'warning' : 'success') : 'warning',
            text: `Laporan mingguan diproses: ${res.data.sentCount} unit terkirim, ${res.data.skippedCount} dilewati/gagal.${
              failedList.length > 0 ? ` Contoh kendala (${failedList[0].unit}): ${failedList[0].error}` : ''
            }`
          });
        } else {
          setWaActionFeedback({
            type: 'error',
            text: res.error || 'Gagal menjalankan kirim laporan mingguan.'
          });
        }
        return;
      }

      // Local proxy fallback when testing unsaved token or before GAS redeploy
      const targets = allUnits
        .map(u => ({ unit: u, contact: getContactForUnit(u) }))
        .filter(item => Boolean(normalizeWaPhoneId(item.contact.phone)));

      if (targets.length === 0) {
        setWaActionFeedback({
          type: 'warning',
          text: 'Belum ada unit yang memiliki nomor WhatsApp PIC.'
        });
        return;
      }

      const cleanPhoneId = metaPhoneNumberId.replace(/[^\d]/g, '').trim();
      const effectiveTplName = metaTemplateName.trim() || 'aicon_laporan_mingguan_qcc';
      const effectiveTplLang =
        metaTemplateLang.trim() || (effectiveTplName === 'hello_world' ? 'en_US' : 'id');

      let okCount = 0;
      let failCount = 0;
      let firstError = '';
      for (let i = 0; i < targets.length; i += 1) {
        const item = targets[i];
        const unitCircles = circlesByUnit.get(item.unit.toUpperCase()) || [];
        const text = buildUnitWeeklyWaDigestText(
          item.unit,
          item.contact.picName || item.unit,
          unitCircles,
          draft
        );
        const metaParams =
          effectiveTplName === 'hello_world'
            ? []
            : buildUnitWeeklyMetaTemplateParams(
                item.unit,
                item.contact.picName || item.unit,
                unitCircles,
                draft
              );
        const r = await sendWaViaLocalProxy({
          provider: gwProvider,
          url:
            gwProvider === 'meta_cloud'
              ? `https://graph.facebook.com/${metaApiVersion || 'v21.0'}/${cleanPhoneId}/messages`
              : gwUrl.trim() || (gwProvider === 'fonnte' ? 'https://api.fonnte.com/send' : ''),
          token: gwTokenInput.trim(),
          phone: item.contact.phone,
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
        });
        if (r.ok) okCount += 1;
        else {
          failCount += 1;
          if (!firstError) firstError = `${item.unit}: ${r.error || 'Gagal'}`;
        }
        if (i < targets.length - 1 && gwProvider !== 'meta_cloud') {
          await new Promise(resolve => setTimeout(resolve, 5000));
        }
      }

      setWaActionFeedback({
        type: okCount > 0 ? (failCount > 0 ? 'warning' : 'success') : 'error',
        text: `Kirim massal (proxy lokal): ${okCount} berhasil, ${failCount} gagal.${
          firstError ? ` Kendala pertama — ${firstError}` : ''
        }`
      });
    } finally {
      setSendingAll(false);
    }
  };

  const renderPeriodCard = (
    periodKey: 'periode1' | 'periode2',
    label: string,
    subtitle: string
  ) => {
    const sched = draft.pendampinganSchedules[periodKey];
    return (
      <div className="rounded-2xl border border-[#E8E1EF] bg-[#F8F5FD] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-extrabold text-[#32114E]">{label}</h4>
            <p className="text-[11px] text-[#756B7D]">{subtitle}</p>
          </div>
          <span className="rounded-full bg-white border border-[#DDC9EB] px-2.5 py-0.5 text-[10.5px] font-bold text-[#4B1C75]">
            Berbasis Approved
          </span>
        </div>

        <div className="space-y-3">
          {/* Sesi Registrasi & Risalah 8-Step */}
          <div className="rounded-xl border border-[#E8E1EF] bg-white p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#241B2B]">
                Sesi Registrasi &amp; Risalah 8-Step
              </span>
              <span className="text-[10.5px] font-bold text-[#4B1C75] bg-[#F1EAF8] px-2 py-0.5 rounded-full">
                Tahap Persiapan
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#756B7D]">
                  Mulai Registrasi
                </span>
                <input
                  type="date"
                  value={sched.registrasi?.startDate || ''}
                  onChange={e =>
                    updatePendampinganField(periodKey, 'registrasi', 'startDate', e.target.value)
                  }
                  className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#756B7D]">
                  Akhir Registrasi
                </span>
                <input
                  type="date"
                  value={sched.registrasi?.endDate || ''}
                  onChange={e =>
                    updatePendampinganField(periodKey, 'registrasi', 'endDate', e.target.value)
                  }
                  className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#756B7D]">
                  Mulai Risalah 8-Step
                </span>
                <input
                  type="date"
                  value={sched.risalah8Step?.startDate || ''}
                  onChange={e =>
                    updatePendampinganField(periodKey, 'risalah8Step', 'startDate', e.target.value)
                  }
                  className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#756B7D]">
                  Akhir Risalah 8-Step
                </span>
                <input
                  type="date"
                  value={sched.risalah8Step?.endDate || ''}
                  onChange={e =>
                    updatePendampinganField(periodKey, 'risalah8Step', 'endDate', e.target.value)
                  }
                  className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </label>
            </div>
          </div>

          {/* Pendampingan 1 */}
          <div className="rounded-xl border border-[#E8E1EF] bg-white p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#241B2B]">
                Pendampingan 1
              </span>
              <span className="text-[10.5px] font-bold text-[#4B1C75] bg-[#F1EAF8] px-2 py-0.5 rounded-full">
                Wajib Step 1–4 Approved
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#756B7D]">Tanggal Mulai</span>
                <input
                  type="date"
                  value={sched.pendampingan1.startDate}
                  onChange={e =>
                    updatePendampinganField(periodKey, 'pendampingan1', 'startDate', e.target.value)
                  }
                  className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#756B7D]">
                  Batas Akhir (Tenggat Step 4)
                </span>
                <input
                  type="date"
                  value={sched.pendampingan1.endDate}
                  onChange={e =>
                    updatePendampinganField(periodKey, 'pendampingan1', 'endDate', e.target.value)
                  }
                  className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </label>
            </div>
          </div>

          {/* Pendampingan 2 */}
          <div className="rounded-xl border border-[#E8E1EF] bg-white p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#241B2B]">
                Pendampingan 2
              </span>
              <span className="text-[10.5px] font-bold text-[#15803D] bg-[#E8F8F0] px-2 py-0.5 rounded-full">
                Wajib Step 5–8 Approved
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#756B7D]">Tanggal Mulai</span>
                <input
                  type="date"
                  value={sched.pendampingan2.startDate}
                  onChange={e =>
                    updatePendampinganField(periodKey, 'pendampingan2', 'startDate', e.target.value)
                  }
                  className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#756B7D]">
                  Batas Akhir (Tenggat Step 8)
                </span>
                <input
                  type="date"
                  value={sched.pendampingan2.endDate}
                  onChange={e =>
                    updatePendampinganField(periodKey, 'pendampingan2', 'endDate', e.target.value)
                  }
                  className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </label>
            </div>
          </div>

          {/* Penyisihan (Masa Penjurian — Lock Submit & Approve) */}
          <div className="rounded-xl border border-[#FECDD3] bg-[#FFF5F7] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#9F1239]">
                Penyisihan (Masa Penjurian)
              </span>
              <span className="text-[10.5px] font-bold text-[#BE123C] bg-white border border-[#FECDD3] px-2 py-0.5 rounded-full">
                Kunci Submit &amp; Approve
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#9F1239]/80">
                  Tanggal Mulai (Mulai Dikunci)
                </span>
                <input
                  type="date"
                  value={sched.penyisihan.startDate}
                  onChange={e =>
                    updatePendampinganField(periodKey, 'penyisihan', 'startDate', e.target.value)
                  }
                  className="w-full h-9 rounded-lg border border-[#FECDD3] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#BE123C] focus:ring-2 focus:ring-[#BE123C]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#9F1239]/80">
                  Tanggal Selesai Penyisihan
                </span>
                <input
                  type="date"
                  value={sched.penyisihan.endDate}
                  onChange={e =>
                    updatePendampinganField(periodKey, 'penyisihan', 'endDate', e.target.value)
                  }
                  className="w-full h-9 rounded-lg border border-[#FECDD3] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#BE123C] focus:ring-2 focus:ring-[#BE123C]/20"
                />
              </label>
            </div>
            <p className="text-[10.5px] text-[#9F1239]/85 leading-relaxed">
              Mulai tanggal ini, Circle tidak dapat lagi Submit/Ganti Risalah dan Fasilitator tidak dapat Approve/Revisi karena sudah masuk masa penjurian.
            </p>
          </div>

          {/* Presentasi Final (Penjurian Final Makalah) */}
          <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#4C1D95]">
                Presentasi Final
              </span>
              <span className="text-[10.5px] font-bold text-[#5B21B6] bg-white border border-[#DDD6FE] px-2 py-0.5 rounded-full">
                Penjurian Final Makalah
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#4C1D95]/80">
                  Tanggal Mulai Presentasi Final
                </span>
                <input
                  type="date"
                  value={sched.final.startDate}
                  onChange={e =>
                    updatePendampinganField(periodKey, 'final', 'startDate', e.target.value)
                  }
                  className="w-full h-9 rounded-lg border border-[#DDD6FE] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#4C1D95]/80">
                  Tanggal Selesai Presentasi Final
                </span>
                <input
                  type="date"
                  value={sched.final.endDate}
                  onChange={e =>
                    updatePendampinganField(periodKey, 'final', 'endDate', e.target.value)
                  }
                  className="w-full h-9 rounded-lg border border-[#DDD6FE] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20"
                />
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-[10.5px] font-semibold text-[#4C1D95]/80">
                Keterangan Singkat Presentasi Final
              </span>
              <input
                type="text"
                value={sched.final.note || ''}
                onChange={e =>
                  updatePendampinganField(periodKey, 'final', 'note', e.target.value)
                }
                placeholder="Penjurian final makalah & presentasi. Penganugerahan dilaksanakan di lain waktu."
                className="w-full h-9 rounded-lg border border-[#DDD6FE] bg-white px-2.5 text-xs text-[#241B2B] focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20"
              />
            </label>
          </div>

          {/* Penganugerahan (Awarding — Terpisah dari Presentasi Final, mendukung mode TBA) */}
          <div
            id={periodKey === 'periode1' ? 'awarding-schedule-section' : undefined}
            className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#92400E]">
                Penganugerahan (Awarding)
              </span>
              <span className="text-[10.5px] font-bold text-[#B45309] bg-white border border-[#FDE68A] px-2 py-0.5 rounded-full">
                Piala, Sertifikat &amp; Hadiah
              </span>
            </div>

            {/* Mode Jadwal Radio / Toggle */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  updateAwardingField(periodKey, {
                    mode: 'SCHEDULED',
                    startDate: sched.penganugerahan.startDate || '2027-09-10',
                    endDate:
                      sched.penganugerahan.endDate ||
                      sched.penganugerahan.startDate ||
                      '2027-09-10'
                  })
                }
                className={`rounded-lg border px-3 py-2 text-left text-[11px] font-bold transition-colors cursor-pointer ${
                  sched.penganugerahan.mode === 'SCHEDULED'
                    ? 'border-[#D97706] bg-[#FEF3C7] text-[#78350F]'
                    : 'border-[#FDE68A] bg-white text-[#92400E]/80 hover:bg-[#FEF3C7]/40'
                }`}
              >
                Tetapkan Tanggal
              </button>
              <button
                type="button"
                onClick={() =>
                  updateAwardingField(periodKey, {
                    mode: 'TBA'
                  })
                }
                className={`rounded-lg border px-3 py-2 text-left text-[11px] font-bold transition-colors cursor-pointer ${
                  sched.penganugerahan.mode === 'TBA'
                    ? 'border-[#D97706] bg-[#FEF3C7] text-[#78350F]'
                    : 'border-[#FDE68A] bg-white text-[#92400E]/80 hover:bg-[#FEF3C7]/40'
                }`}
              >
                Dilaksanakan di Lain Waktu (TBA)
              </button>
            </div>

            {sched.penganugerahan.mode === 'SCHEDULED' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[10.5px] font-semibold text-[#92400E]/80">
                    Tanggal Mulai Awarding
                  </span>
                  <input
                    type="date"
                    value={sched.penganugerahan.startDate}
                    onChange={e =>
                      updateAwardingField(periodKey, { startDate: e.target.value })
                    }
                    className="w-full h-9 rounded-lg border border-[#FDE68A] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#D97706] focus:ring-2 focus:ring-[#D97706]/20"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10.5px] font-semibold text-[#92400E]/80">
                    Tanggal Selesai (boleh sama = 1 hari)
                  </span>
                  <input
                    type="date"
                    value={sched.penganugerahan.endDate}
                    onChange={e =>
                      updateAwardingField(periodKey, { endDate: e.target.value })
                    }
                    className="w-full h-9 rounded-lg border border-[#FDE68A] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#D97706] focus:ring-2 focus:ring-[#D97706]/20"
                  />
                </label>
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-[#FCD34D] bg-white/80 px-3 py-2 text-[11px] text-[#92400E]">
                Mode <strong>TBA / Di Lain Waktu</strong> aktif: tanggal tidak wajib diisi. Semua role akan melihat label <strong>Jadwal Menyusul (Dilaksanakan di Lain Waktu)</strong>.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#92400E]/80">
                  Waktu Acara (opsional)
                </span>
                <input
                  type="text"
                  value={sched.penganugerahan.timeLabel || ''}
                  onChange={e =>
                    updateAwardingField(periodKey, { timeLabel: e.target.value })
                  }
                  placeholder="08.00 – 12.20 WIB"
                  className="w-full h-9 rounded-lg border border-[#FDE68A] bg-white px-2.5 text-xs text-[#241B2B] focus:outline-none focus:border-[#D97706] focus:ring-2 focus:ring-[#D97706]/20"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10.5px] font-semibold text-[#92400E]/80">
                  Lokasi / Tempat (opsional)
                </span>
                <input
                  type="text"
                  value={sched.penganugerahan.location || ''}
                  onChange={e =>
                    updateAwardingField(periodKey, { location: e.target.value })
                  }
                  placeholder="Puncak Konvensi AICON 2027"
                  className="w-full h-9 rounded-lg border border-[#FDE68A] bg-white px-2.5 text-xs text-[#241B2B] focus:outline-none focus:border-[#D97706] focus:ring-2 focus:ring-[#D97706]/20"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[10.5px] font-semibold text-[#92400E]/80">
                Catatan / Informasi Penganugerahan
              </span>
              <textarea
                rows={2}
                value={sched.penganugerahan.note || ''}
                onChange={e =>
                  updateAwardingField(periodKey, { note: e.target.value })
                }
                placeholder="Penganugerahan gabungan Periode 1 & Periode 2 — piala, sertifikat, dan uang pembinaan."
                className="w-full rounded-lg border border-[#FDE68A] bg-white px-2.5 py-2 text-xs text-[#241B2B] focus:outline-none focus:border-[#D97706] focus:ring-2 focus:ring-[#D97706]/20"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#FDE68A]/80">
              <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-[#78350F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(sched.penganugerahan.isCombinedPeriods)}
                  onChange={e =>
                    updateAwardingField(periodKey, { isCombinedPeriods: e.target.checked })
                  }
                  className="rounded border-[#D97706] text-[#D97706] focus:ring-[#D97706]"
                />
                <span>Acara puncak gabungan Periode 1 &amp; Periode 2</span>
              </label>

              <button
                type="button"
                onClick={() => handleApplyAwardingToBothPeriods(periodKey)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#F59E0B] bg-white hover:bg-[#FEF3C7] px-2.5 py-1 text-[10.5px] font-bold text-[#92400E] transition-colors cursor-pointer"
              >
                <span>Terapkan ke Periode 1 &amp; Periode 2</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-[#32114E] via-[#4B1C75] to-[#3D155F] p-5 sm:p-6 text-white shadow-md shadow-[#4B1C75]/15 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/25 px-2.5 py-0.5 text-[10.5px] font-bold">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Eksklusif Committee HC (Pusat)</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight">
            Pengaturan Jadwal Pendampingan &amp; Notifikasi WA
          </h2>
          <p className="text-xs sm:text-[13px] text-white/85 leading-relaxed">
            Atur batas waktu Pendampingan 1 (Step 1–4 Approved) dan Pendampingan 2 (Step 5–8 Approved)
            untuk masing-masing Periode, serta kontak WhatsApp PIC Komite Unit Usaha untuk laporan bulanan.
          </p>
        </div>

        <div className="rounded-xl bg-white/10 border border-white/20 px-3.5 py-2.5 text-[11px] space-y-1 min-w-[210px]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-white/70">Sumber Simpan</span>
            <strong className="font-bold uppercase text-white">{persistenceSource}</strong>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-white/70">Update Terakhir</span>
            <strong className="font-bold text-white">{formatIsoDateId(settings.updatedAt)}</strong>
          </div>
        </div>
      </section>

      {validationError && (
        <div className="rounded-xl border border-[#FECDD3] bg-[#FDECEF] px-4 py-3 text-xs font-bold text-[#BE123C] flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold flex items-center gap-2 ${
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

      {/* Section 1: Jadwal Pendampingan (Periode 1 & Periode 2) */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Calendar className="h-5 w-5 text-[#4B1C75]" />
            <div>
              <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                Jadwal Pendampingan 1 &amp; 2 (Per Periode)
              </h3>
              <p className="text-[11.5px] text-[#756B7D]">
                Selama masih dalam rentang tanggal, Circle tetap <strong>On Track</strong>. Melewati batas akhir tanpa target Step Approved otomatis menjadi <strong>Terlambat</strong>.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {renderPeriodCard('periode1', 'Periode 1', 'Gelombang Pertama (Januari – Juni)')}
          {renderPeriodCard('periode2', 'Periode 2', 'Gelombang Kedua (Juli – Desember)')}
        </div>

        {/* Live 3-Status Impact Preview */}
        <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FC] p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-[#32114E]">
              Simulasi Dampak Status Progres (3 Status)
            </span>
            <span className="text-[11px] font-semibold text-[#756B7D] tabular-nums">
              Total: {previewStats.total} Circle
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-lg border border-[#BBF7D0] bg-[#E8F8F0] px-3 py-2 flex items-center justify-between">
              <span className="text-xs font-bold text-[#15803D]">Selesai (8/8)</span>
              <span className="text-sm font-extrabold text-[#15803D] tabular-nums">
                {previewStats.selesai}
                {previewStats.selesai !== currentStats.selesai && (
                  <span className="ml-1 text-[10.5px] font-semibold opacity-75">
                    (sebelum: {currentStats.selesai})
                  </span>
                )}
              </span>
            </div>
            <div className="rounded-lg border border-[#DDC9EB] bg-[#F1EAF8] px-3 py-2 flex items-center justify-between">
              <span className="text-xs font-bold text-[#4B1C75]">On Track</span>
              <span className="text-sm font-extrabold text-[#4B1C75] tabular-nums">
                {previewStats.onTrack}
                {previewStats.onTrack !== currentStats.onTrack && (
                  <span className="ml-1 text-[10.5px] font-semibold opacity-75">
                    (sebelum: {currentStats.onTrack})
                  </span>
                )}
              </span>
            </div>
            <div className="rounded-lg border border-[#FECDD3] bg-[#FDECEF] px-3 py-2 flex items-center justify-between">
              <span className="text-xs font-bold text-[#BE123C]">Terlambat</span>
              <span className="text-sm font-extrabold text-[#BE123C] tabular-nums">
                {previewStats.terlambat}
                {previewStats.terlambat !== currentStats.terlambat && (
                  <span className="ml-1 text-[10.5px] font-semibold opacity-75">
                    (sebelum: {currentStats.terlambat})
                  </span>
                )}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Notifikasi WA Bulanan ke PIC Komite Unit Usaha */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="h-5 w-5 text-[#4B1C75]" />
            <div>
              <h3 className="text-[15px] font-extrabold text-[#241B2B]">
                Notifikasi WA Bulanan ke PIC Komite Unit Usaha
              </h3>
              <p className="text-[11.5px] text-[#756B7D]">
                Dikirim setiap awal bulan (tanggal 1, pukul {String(draft.weeklyWa.sendHourWib).padStart(2, '0')}:00 WIB) ke penanggung jawab masing-masing unit.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 rounded-full border border-[#DDC9EB] bg-[#F8F5FD] px-3 py-1.5 cursor-pointer text-xs font-bold text-[#4B1C75]">
            <input
              type="checkbox"
              checked={draft.weeklyWa.enabled}
              onChange={e =>
                setDraft(prev => ({
                  ...prev,
                  weeklyWa: { ...prev.weeklyWa, enabled: e.target.checked }
                }))
              }
              className="accent-[#8B3FC7] h-4 w-4"
            />
            <span>Laporan Bulanan Aktif</span>
          </label>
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
                    : 'Cukup scan QR 1x di dashboard provider, lalu tempel API Token di bawah agar tombol kirim & jadwal Senin pagi berjalan otomatis.'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {gwLoading ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#DDC9EB] bg-white px-2.5 py-1 text-[10.5px] font-bold text-[#756B7D]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>Memeriksa status...</span>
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
                      <span>
                        Auto Senin {String(gwStatus.sendHourWib ?? draft.weeklyWa.sendHourWib).padStart(2, '0')}:00 WIB
                      </span>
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
            <label className="block space-y-1">
              <span className="text-[10.5px] font-bold text-[#4B1C75]">Provider Gateway</span>
              <select
                value={gwProvider}
                onChange={e => handleProviderChange(e.target.value as WaGatewayProvider)}
                className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
              >
                <option value="meta_cloud">Meta WhatsApp Cloud API (Resmi — Anti Banned)</option>
                <option value="fonnte">Fonnte (Gratis 1.000 pesan/bln)</option>
                <option value="wablas">Wablas</option>
                <option value="webhook">Custom Webhook</option>
              </select>
            </label>

            {gwProvider === 'meta_cloud' ? (
              <label className="block space-y-1">
                <span className="text-[10.5px] font-bold text-[#4B1C75]">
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
                  className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-mono text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </label>
            ) : (
              <label className="block space-y-1">
                <span className="text-[10.5px] font-bold text-[#4B1C75]">Endpoint API</span>
                <input
                  type="url"
                  value={gwUrl}
                  onChange={e => {
                    setGwUrl(e.target.value);
                    setWaActionFeedback(null);
                  }}
                  placeholder="https://api.fonnte.com/send"
                  className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-mono text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </label>
            )}

            <label className="block space-y-1">
              <span className="text-[10.5px] font-bold text-[#4B1C75]">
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
                  className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white pl-2.5 pr-9 text-xs font-mono text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowToken(prev => !prev)}
                  title={showToken ? 'Sembunyikan token' : 'Tampilkan token'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[#756B7D] hover:text-[#4B1C75] cursor-pointer"
                >
                  {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </label>

            <label className="block space-y-1">
              <span className="text-[10.5px] font-bold text-[#4B1C75]">
                Jam Kirim Otomatis (Tanggal 1, WIB)
              </span>
              <select
                value={draft.weeklyWa.sendHourWib}
                onChange={e => {
                  const nextHour = Number(e.target.value);
                  setDraft(prev => ({
                    ...prev,
                    weeklyWa: { ...prev.weeklyWa, sendHourWib: nextHour }
                  }));
                  setFeedback(null);
                }}
                className="w-full h-9 rounded-lg border border-[#DDC9EB] bg-white px-2.5 text-xs font-semibold text-[#241B2B] focus:outline-none focus:border-[#8B3FC7] focus:ring-2 focus:ring-[#8B3FC7]/20"
              >
                {Array.from({ length: 12 }, (_, idx) => idx + 6).map(h => (
                  <option key={h} value={h}>
                    Setiap tanggal 1, {String(h).padStart(2, '0')}:00 WIB
                  </option>
                ))}
              </select>
            </label>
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
                    <option value="template">Template Resmi (Wajib untuk otomatis Senin pagi)</option>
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
                    Preset: AICON Mingguan (id)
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

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#32114E] cursor-pointer">
              <input
                type="checkbox"
                checked={gwTriggerEnabled}
                onChange={e => setGwTriggerEnabled(e.target.checked)}
                className="accent-[#8B3FC7] h-4 w-4"
              />
              <span>Aktifkan Jadwal Otomatis Senin Pagi (Google Apps Script Trigger)</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSendAllUnitsNow()}
                disabled={sendingAll || !canDirectSend}
                title={
                  canDirectSend
                    ? 'Kirim ringkasan mingguan ke seluruh PIC Unit yang memiliki nomor WA'
                    : 'Isi API Token WA Gateway terlebih dahulu'
                }
                className="h-9 px-3.5 rounded-xl border border-[#DDC9EB] bg-white hover:bg-[#F1EAF8] disabled:opacity-50 text-xs font-bold text-[#4B1C75] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {sendingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>{sendingAll ? 'Mengirim Semua...' : 'Kirim Laporan Semua Unit Sekarang'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleSaveGatewayConfig()}
                disabled={gwSaving}
                className="h-9 px-4 rounded-xl bg-[#4B1C75] hover:bg-[#32114E] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                {gwSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>{gwSaving ? 'Menyimpan...' : 'Simpan & Aktifkan WA Gateway'}</span>
              </button>
            </div>
          </div>

          {gwNotDeployed && (
            <div className="rounded-lg border border-[#FDE68A] bg-[#FEF5E7] px-3 py-2 text-[11px] text-[#B45309] leading-relaxed">
              <strong>Catatan Apps Script:</strong> Versi <code className="font-mono font-bold">gas/Code.gs</code> yang aktif di server Google belum memuat aksi WA Gateway terbaru. Anda tetap bisa langsung uji tombol <strong>Kirim Otomatis</strong> sekarang lewat proxy lokal (tempel token Fonnte di atas). Setelah selesai uji, salin isi <code className="font-mono font-bold">gas/Code.gs</code> ke Apps Script Editor → <strong>Deploy → Manage deployments → Edit → New version</strong> agar pengiriman otomatis Senin pagi berjalan 24/7.
            </div>
          )}

          {waActionFeedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold flex items-center gap-2 ${
                waActionFeedback.type === 'success'
                  ? 'border-[#BBF7D0] bg-[#E8F8F0] text-[#15803D]'
                  : waActionFeedback.type === 'error'
                  ? 'border-[#FECDD3] bg-[#FDECEF] text-[#BE123C]'
                  : 'border-[#FDE68A] bg-[#FEF5E7] text-[#B45309]'
              }`}
            >
              {waActionFeedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : waActionFeedback.type === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{waActionFeedback.text}</span>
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
                                  disabled={sendingUnit === unit || sendingAll}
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
                                      disabled={sendingUnit === unit || sendingAll}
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
      </section>

      {/* Section 3: Main Event Schedule (5 Milestones) */}
      <section className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4">
        <div className="flex items-center gap-2.5">
          <Calendar className="h-5 w-5 text-[#4B1C75]" />
          <div>
            <h3 className="text-[15px] font-extrabold text-[#241B2B]">
              Agenda Utama Konvensi AICON {draft.conventionYear}
            </h3>
            <p className="text-[11.5px] text-[#756B7D]">
              Ditampilkan pada timeline di dashboard Komite HC maupun Komite Unit Usaha.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {draft.mainEvents.map(ev => (
            <div
              key={ev.key}
              className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-3.5 space-y-2.5"
            >
              <div>
                <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#8B3FC7]">
                  Tahap {ev.index}
                </div>
                <div className="text-xs font-extrabold text-[#241B2B]">{ev.label}</div>
                <div className="text-[10.5px] text-[#756B7D]">{ev.subtitle}</div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[10px] font-semibold text-[#756B7D]">Mulai</span>
                  <input
                    type="date"
                    value={ev.startDate}
                    onChange={e => updateMainEventField(ev.key, 'startDate', e.target.value)}
                    className="w-full h-8 rounded-lg border border-[#DDC9EB] bg-white px-2 text-[11px] font-semibold text-[#241B2B]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] font-semibold text-[#756B7D]">Selesai</span>
                  <input
                    type="date"
                    value={ev.endDate}
                    onChange={e => updateMainEventField(ev.key, 'endDate', e.target.value)}
                    className="w-full h-8 rounded-lg border border-[#DDC9EB] bg-white px-2 text-[11px] font-semibold text-[#241B2B]"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Footer Actions */}
      <div className="sticky bottom-3 z-10 rounded-2xl border border-[#DDC9EB] bg-white/95 backdrop-blur-xs px-4 py-3 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-semibold text-[#756B7D]">
          {isDirty ? (
            <span className="text-[#4B1C75] font-bold">
              Ada perubahan yang belum disimpan.
            </span>
          ) : (
            <span>Semua pengaturan jadwal sudah tersimpan.</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {confirmReset ? (
            <>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-9 px-3.5 rounded-xl border border-[#E8E1EF] bg-white text-xs font-bold text-[#756B7D]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleResetToDefault()}
                disabled={saving}
                className="h-9 px-3.5 rounded-xl bg-[#DC4C5A] hover:bg-[#BE123C] text-white text-xs font-bold"
              >
                Konfirmasi Reset
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={saving}
              className="h-9 px-3.5 rounded-xl border border-[#E8E1EF] bg-[#F8F5FC] hover:bg-[#F1EAF8] text-xs font-bold text-[#4B1C75] inline-flex items-center gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Default</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="h-9 px-4 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Jadwal & Notif WA'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
