// src/components/circle/Step6ImplementationWorkspace.tsx
// Comprehensive workspace for Step 6 — Pelaksanaan Perbaikan (Do)

import React, { useState, useMemo, useEffect } from 'react';
import {
  Layers,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Plus,
  Trash2,
  Edit3,
  ArrowRight,
  Info,
  Calendar,
  MapPin,
  User,
  Wrench,
  ChevronDown,
  ChevronRight,
  X,
  Check,
  AlertCircle,
  ExternalLink,
  Eye,
  Camera,
  FileText,
  Clock,
  Sparkles,
  PlayCircle
} from 'lucide-react';
import { ProjectData } from '../../types/circle';
import {
  ImplementationStatus,
  Step6BeforeData,
  Step6ProposeImproveItem,
  Step6ImplementationItem,
  Step6AfterData,
  IMPLEMENTATION_STATUSES,
  normalizeImplementationStatus,
  getImplementationStatusBadge,
  syncStep6Implementations,
  syncStep6Proposals,
  buildStep6ReviewChecklist,
  acknowledgeStep6ItemReviewed
} from './step6Utils';
import { STEP3_MAIN_INDICATOR_ID } from '../../services/risalahDomainAdapter';
import { generateStableId } from '../../lib/stableId';

export interface Step6ImplementationWorkspaceProps {
  structuredTables: Record<number, Record<string, any[]>>;
  draftValues: Record<number, Record<string, string>>;
  onUpdateStructuredTable: (step: number, fieldId: string, rows: any[]) => void;
  onUpdateDraftValue: (step: number, fieldId: string, value: string) => void;
  onShowNotice: (msg: string) => void;
  project: ProjectData | null;
  activeTab: 'before' | 'propose' | 'implementation' | 'after' | 'review';
  onTabChange: (tab: 'before' | 'propose' | 'implementation' | 'after' | 'review') => void;
  onNavigateToStep: (stepNumber: number) => void;
  onOpenPreview?: () => void;
}

export const Step6ImplementationWorkspace: React.FC<Step6ImplementationWorkspaceProps> = ({
  structuredTables,
  draftValues,
  onUpdateStructuredTable,
  onUpdateDraftValue,
  onShowNotice,
  activeTab,
  onTabChange,
  onNavigateToStep,
  onOpenPreview
}) => {
  // Collapsible guidance toggle
  const [showGuidance, setShowGuidance] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [previewImageModal, setPreviewImageModal] = useState<{ url: string; title: string } | null>(null);

  // --------------------------------------------------------------------------
  // Step 3 Data Extraction (Target, Baseline, Indicator + Stable Indicator ID)
  // --------------------------------------------------------------------------
  const step3MainIndicatorId = (draftValues[3]?.targetIndicatorId || '').trim() || STEP3_MAIN_INDICATOR_ID;
  const step3Metric = draftValues[3]?.targetMetric || 'Indikator Target Step 3';
  const step3Baseline = draftValues[3]?.targetBaseline || '';
  const step3Target = draftValues[3]?.targetGoal || '';
  const step3Unit = draftValues[3]?.targetUnit || '';
  const step3Direction = draftValues[3]?.targetDirection || '';
  const step3Period = draftValues[3]?.targetPeriod || '';

  const step3Indicators = useMemo(() => {
    const list: Array<{ id: string; name: string; baseline: string; target: string; unit: string; direction: string; period: string; kind: 'MAIN' | 'SUPPORTING' }> = [];
    if (draftValues[3]?.targetMetric || step3Baseline || step3Target) {
      list.push({
        id: step3MainIndicatorId,
        name: step3Metric,
        baseline: step3Baseline,
        target: step3Target,
        unit: step3Unit,
        direction: step3Direction,
        period: step3Period,
        kind: 'MAIN'
      });
    }
    const supporting = structuredTables[3]?.supportingMetrics ?? [];
    if (Array.isArray(supporting)) {
      supporting.forEach((row: any, idx: number) => {
        if ((row?.indicator ?? '').trim()) {
          list.push({
            id: (row.id || '').trim() || `ind-sup-${idx + 1}`,
            name: (row.indicator || '').trim(),
            baseline: String(row.baseline ?? '').trim(),
            target: String(row.target ?? '').trim(),
            unit: (row.unit || '').trim(),
            direction: (row.direction || '').trim(),
            period: (row.period || '').trim(),
            kind: 'SUPPORTING'
          });
        }
      });
    }
    return list;
  }, [draftValues, structuredTables, step3MainIndicatorId, step3Metric, step3Baseline, step3Target, step3Unit, step3Direction, step3Period]);

  const selectedIndicatorId = (draftValues[6]?.afterIndicatorId || draftValues[6]?.beforeIndicatorId || '').trim() || step3MainIndicatorId;
  const activeStep3Indicator = useMemo(() => {
    return step3Indicators.find(ind => ind.id === selectedIndicatorId) ?? step3Indicators[0] ?? null;
  }, [step3Indicators, selectedIndicatorId]);

  const handleSelectStep3Indicator = (indicatorId: string) => {
    onUpdateDraftValue(6, 'beforeIndicatorId', indicatorId);
    onUpdateDraftValue(6, 'afterIndicatorId', indicatorId);
    const chosen = step3Indicators.find(ind => ind.id === indicatorId);
    if (chosen) {
      const baRows = structuredTables[6]?.beforeAfter ?? [];
      const firstBa = baRows[0] ?? {};
      onUpdateStructuredTable(6, 'beforeAfter', [{
        ...firstBa,
        indicatorId: chosen.id,
        indicator: chosen.name,
        before: chosen.baseline,
        unit: chosen.unit
      }]);
    }
  };

  // --------------------------------------------------------------------------
  // Step 5 Data Extraction (Action Plans 5W2H)
  // --------------------------------------------------------------------------
  const step5ActionPlans = useMemo(() => {
    const raw = structuredTables[5]?.actionPlan ?? [];
    return Array.isArray(raw) ? raw : [];
  }, [structuredTables]);

  // --------------------------------------------------------------------------
  // Step 6 State: Before Data
  // --------------------------------------------------------------------------
  const beforeData: Step6BeforeData = useMemo(() => ({
    indicatorId: activeStep3Indicator?.id ?? selectedIndicatorId,
    indicator: activeStep3Indicator?.name ?? step3Metric,
    baseline: activeStep3Indicator?.baseline ?? step3Baseline,
    target: activeStep3Indicator?.target ?? step3Target,
    unit: activeStep3Indicator?.unit ?? step3Unit,
    direction: activeStep3Indicator?.direction ?? step3Direction,
    period: activeStep3Indicator?.period ?? step3Period,
    description: draftValues[6]?.beforeDescription ?? '',
    evidenceUrl: draftValues[6]?.beforeEvidenceUrl ?? '',
    notes: draftValues[6]?.beforeNotes ?? ''
  }), [activeStep3Indicator, selectedIndicatorId, step3Metric, step3Baseline, step3Target, step3Unit, step3Direction, step3Period, draftValues]);

  const updateBeforeField = (field: 'description' | 'evidenceUrl' | 'notes', val: string) => {
    const keyMap = {
      description: 'beforeDescription',
      evidenceUrl: 'beforeEvidenceUrl',
      notes: 'beforeNotes'
    };
    onUpdateDraftValue(6, keyMap[field], val);
    if (!draftValues[6]?.beforeIndicatorId && beforeData.indicatorId) {
      onUpdateDraftValue(6, 'beforeIndicatorId', beforeData.indicatorId);
    }
  };

  // --------------------------------------------------------------------------
  // Step 6 State: Propose Improve Items
  // --------------------------------------------------------------------------
  const rawProposals = useMemo(() => {
    const stored = structuredTables[6]?.proposeImprove;
    if (Array.isArray(stored) && stored.length > 0) {
      return stored as Step6ProposeImproveItem[];
    }
    // Attempt parse from draftValues fallback if any
    if (draftValues[6]?.proposeImproveJson) {
      try {
        const parsed = JSON.parse(draftValues[6].proposeImproveJson);
        if (Array.isArray(parsed)) return parsed;
      } catch {
        // ignore
      }
    }
    return [];
  }, [structuredTables, draftValues]);

  const proposals: Step6ProposeImproveItem[] = useMemo(() => {
    return syncStep6Proposals(step5ActionPlans, rawProposals);
  }, [step5ActionPlans, rawProposals]);

  const updateProposalItem = (actionPlanId: string, field: keyof Step6ProposeImproveItem, value: any) => {
    const next = proposals.map(item => {
      if (item.actionPlanId === actionPlanId) {
        return { ...item, [field]: value };
      }
      return item;
    });
    onUpdateStructuredTable(6, 'proposeImprove', next);
    onUpdateDraftValue(6, 'proposeImproveJson', JSON.stringify(next));
  };

  // --------------------------------------------------------------------------
  // Step 6 State: Implementation Items
  // --------------------------------------------------------------------------
  const rawImplementations = useMemo(() => {
    const stored = structuredTables[6]?.implementationStatus;
    if (Array.isArray(stored) && stored.length > 0) {
      // Map existing table rows
      return stored.map((row: any, idx: number) => {
        let trialRecord = row.trial;
        if (!trialRecord && row.trialJson) {
          try {
            trialRecord = JSON.parse(row.trialJson);
          } catch {
            // ignore
          }
        }
        const hasExplicitActionPlanId = typeof row.actionPlanId === 'string' && row.actionPlanId.trim().length > 0;
        return {
          id: (row.id || '').trim() || generateStableId('impl'),
          actionPlanId: hasExplicitActionPlanId ? row.actionPlanId.trim() : '',
          actionName: row.action || row.actionName || `Tindakan #${idx + 1}`,
          rootCauseNames: Array.isArray(row.rootCauseNames)
            ? row.rootCauseNames
            : row.rootCause ? [row.rootCause] : [],
          plannedPic: row.plannedPic || row.pic || '',
          plannedDate: row.plannedDate || '',
          actualPic: row.actualPic || row.pic || '',
          actualDate: row.actualDate || '',
          status: normalizeImplementationStatus(row.status),
          actualResult: row.result || row.actualResult || '',
          obstacles: row.obstacles || '',
          followUp: row.followUp || '',
          evidenceUrl: row.evidence || row.evidenceUrl || '',
          trial: trialRecord || {
            hasTrial: false,
            trialDate: '',
            trialPic: '',
            trialParameters: '',
            trialResult: '',
            trialFollowUp: '',
            trialEvidenceUrl: ''
          },
          needsReview: Boolean(row.needsReview),
          reviewReason: row.reviewReason || undefined,
          isOrphaned: Boolean(row.isOrphaned),
          legacyReferenceFlag: Boolean(row.legacyReferenceFlag) || !hasExplicitActionPlanId,
          sourceSnapshotHash: row.sourceSnapshotHash || undefined,
          reviewedAt: row.reviewedAt || undefined
        } as Step6ImplementationItem;
      });
    }
    return [];
  }, [structuredTables]);

  const implementations: Step6ImplementationItem[] = useMemo(() => {
    return syncStep6Implementations(step5ActionPlans, rawImplementations);
  }, [step5ActionPlans, rawImplementations]);

  const saveImplementations = (updated: Step6ImplementationItem[]) => {
    // Save to structuredTables[6].implementationStatus with backward compatible fields + integrity metadata
    const tableRows = updated.map(item => ({
      id: item.id,
      actionPlanId: item.actionPlanId,
      action: item.actionName,
      actionName: item.actionName,
      rootCauseNames: item.rootCauseNames as any,
      status: item.status,
      pic: item.actualPic || item.plannedPic,
      plannedPic: item.plannedPic,
      actualPic: item.actualPic,
      plannedDate: item.plannedDate,
      actualDate: item.actualDate,
      result: item.actualResult,
      actualResult: item.actualResult,
      obstacles: item.obstacles,
      followUp: item.followUp,
      evidence: item.evidenceUrl,
      evidenceUrl: item.evidenceUrl,
      trial: item.trial as any,
      trialJson: JSON.stringify(item.trial),
      needsReview: Boolean(item.needsReview),
      reviewReason: item.reviewReason || '',
      isOrphaned: Boolean(item.isOrphaned),
      legacyReferenceFlag: Boolean(item.legacyReferenceFlag),
      sourceSnapshotHash: item.sourceSnapshotHash || '',
      reviewedAt: item.reviewedAt || ''
    }));

    onUpdateStructuredTable(6, 'implementationStatus', tableRows);
    onUpdateDraftValue(6, 'implementationsJson', JSON.stringify(updated));
  };

  const handleAcknowledgeItemReviewed = (id: string) => {
    const next = implementations.map(item => {
      if (item.id === id || item.actionPlanId === id) {
        const latestPlan = step5ActionPlans.find(p => p?.id === item.actionPlanId);
        return acknowledgeStep6ItemReviewed(item, latestPlan);
      }
      return item;
    });
    saveImplementations(next);
    onShowNotice('Catatan pelaksanaan telah ditandai sudah ditinjau terhadap rencana Step 5 terbaru.');
  };

  const updateImplementationItem = (
    id: string,
    field: keyof Step6ImplementationItem,
    value: any
  ) => {
    const next = implementations.map(item => {
      if (item.id === id || item.actionPlanId === id) {
        return { ...item, [field]: value };
      }
      return item;
    });
    saveImplementations(next);
  };

  const updateTrialField = (
    id: string,
    field: keyof Step6ImplementationItem['trial'],
    value: any
  ) => {
    const next = implementations.map(item => {
      if (item.id === id || item.actionPlanId === id) {
        return {
          ...item,
          trial: {
            ...item.trial,
            [field]: value
          }
        };
      }
      return item;
    });
    saveImplementations(next);
  };

  // --------------------------------------------------------------------------
  // Step 6 State: After Data
  // --------------------------------------------------------------------------
  const afterData: Step6AfterData = useMemo(() => {
    // Check structuredTables[6]?.beforeAfter as fallback
    const baRows = structuredTables[6]?.beforeAfter ?? [];
    const firstBa = baRows[0];

    return {
      indicatorId: activeStep3Indicator?.id ?? selectedIndicatorId,
      indicator: activeStep3Indicator?.name ?? step3Metric,
      baselineValue: activeStep3Indicator?.baseline ?? step3Baseline,
      targetValue: activeStep3Indicator?.target ?? step3Target,
      unit: activeStep3Indicator?.unit ?? step3Unit,
      afterValue: draftValues[6]?.afterValue ?? (firstBa?.after || ''),
      period: draftValues[6]?.afterPeriod ?? (firstBa?.period || ''),
      source: draftValues[6]?.afterSource ?? (firstBa?.source || ''),
      evidenceUrl: draftValues[6]?.afterEvidenceUrl ?? '',
      notes: draftValues[6]?.afterNotes ?? (firstBa?.condition || '')
    };
  }, [activeStep3Indicator, selectedIndicatorId, step3Metric, step3Baseline, step3Target, step3Unit, draftValues, structuredTables]);

  const updateAfterField = (field: keyof Step6AfterData, val: string) => {
    const draftKeyMap: Record<string, string> = {
      afterValue: 'afterValue',
      period: 'afterPeriod',
      source: 'afterSource',
      evidenceUrl: 'afterEvidenceUrl',
      notes: 'afterNotes'
    };
    if (draftKeyMap[field]) {
      onUpdateDraftValue(6, draftKeyMap[field], val);
    }
    if (afterData.indicatorId) {
      onUpdateDraftValue(6, 'afterIndicatorId', afterData.indicatorId);
      if (!draftValues[6]?.beforeIndicatorId) {
        onUpdateDraftValue(6, 'beforeIndicatorId', afterData.indicatorId);
      }
    }

    // Keep structuredTables[6].beforeAfter in sync with explicit Step 3 indicatorId
    const nextBaRow = {
      indicatorId: afterData.indicatorId || step3MainIndicatorId,
      indicator: afterData.indicator,
      before: afterData.baselineValue,
      after: field === 'afterValue' ? val : afterData.afterValue,
      unit: afterData.unit,
      period: field === 'period' ? val : afterData.period,
      source: field === 'source' ? val : afterData.source,
      condition: field === 'notes' ? val : afterData.notes
    };
    onUpdateStructuredTable(6, 'beforeAfter', [nextBaRow]);
  };

  // --------------------------------------------------------------------------
  // Counters for Header Summary
  // --------------------------------------------------------------------------
  const doneCount = implementations.filter(i => i.status === 'Selesai').length;
  const inProgressCount = implementations.filter(i => i.status === 'Dalam Proses').length;
  const notStartedCount = implementations.filter(i => i.status === 'Belum Dimulai').length;
  const blockedCount = implementations.filter(i => i.status === 'Terhambat').length;

  // Review checklist
  const reviewChecklist = useMemo(() => {
    return buildStep6ReviewChecklist(
      step5ActionPlans,
      implementations,
      beforeData,
      afterData
    );
  }, [step5ActionPlans, implementations, beforeData, afterData]);

  // Filtered implementations
  const filteredImplementations = useMemo(() => {
    if (statusFilter === 'all') return implementations;
    return implementations.filter(i => i.status === statusFilter);
  }, [implementations, statusFilter]);

  return (
    <div className="space-y-6">
      {/* -------------------------------------------------------------------- */}
      {/* 1. COMPACT GUIDANCE ACCORDION                                        */}
      {/* -------------------------------------------------------------------- */}
      <div className="rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 transition-colors">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Info className="h-4 w-4 text-[#008FA8] shrink-0" />
            <h4 className="text-xs font-bold text-[#1E293B]">
              Panduan Praktis Step 6 — Pelaksanaan Perbaikan (Do)
            </h4>
          </div>
          <button
            type="button"
            onClick={() => setShowGuidance(prev => !prev)}
            className="flex items-center gap-1 text-[11px] font-semibold text-[#008FA8] hover:text-[#006F80]"
          >
            <span>{showGuidance ? 'Tutup panduan' : 'Lihat panduan'}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                showGuidance ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {showGuidance && (
          <div className="mt-3 pt-3 border-t border-[#E2E8F0] space-y-2 text-xs text-[#475569] leading-relaxed">
            <p>
              <strong>Tujuan:</strong> Mendokumentasikan pelaksanaan nyata dari rencana tindakan Step 5.
              Evaluasi pencapaian target dan analisis efektivitas tetap menjadi tanggung jawab <strong>Step 7</strong>.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-[11px]">
              <div className="rounded-lg bg-white p-2.5 border border-[#E2E8F0]">
                <strong className="block text-[#008FA8] mb-1 font-bold">Ketentuan Pengisian:</strong>
                <ul className="list-disc pl-4 space-y-1">
                  <li>Baseline dan indikator ditarik otomatis dari Step 3.</li>
                  <li>Semua tindakan terpilih dari Step 5 ditampilkan tanpa ada yang dihilangkan.</li>
                  <li>Trial bersifat opsional; catat jika dilakukan dan bedakan dari hasil implementasi final.</li>
                  <li>Pengukuran After mencatat fakta pengukuran aktual, bukan nilai perkiraan dummy.</li>
                </ul>
              </div>
              <div className="rounded-lg bg-white p-2.5 border border-[#E2E8F0]">
                <strong className="block text-[#008FA8] mb-1 font-bold">Aturan Pengajuan:</strong>
                <ul className="list-disc pl-4 space-y-1">
                  <li>Circle <strong>boleh mengajukan Step 6</strong> meskipun tindakan masih berstatus Dalam Proses atau Terhambat.</li>
                  <li>Status pelaksanaan berbeda secara tegas dari status approval Step.</li>
                  <li>Semua draft tersimpan otomatis di browser lokal Anda.</li>
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* 2. PILL-BASED TAB NAVIGATION (Matching Step 1, 2, 4, 5)              */}
      {/* -------------------------------------------------------------------- */}
      <div className="rounded-xl border border-[#DCE5EC] bg-[#F8FAFC] p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-[#243447]">Alur Pengerjaan Step 6</h4>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Pilih tab untuk mengisi kondisi sebelum, rancangan perbaikan, implementasi aktual, kondisi sesudah, dan review.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#008FA8] bg-white border border-[#DCE5EC] px-3 py-1.5 rounded-lg shadow-2xs">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{doneCount} dari {implementations.length} Tindakan Selesai</span>
          </div>
        </div>

        <nav aria-label="Tab Step 6" className="mt-3 flex flex-wrap gap-2">
          {/* Tab A: Before */}
          <button
            type="button"
            onClick={() => onTabChange('before')}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition flex items-center gap-1.5 ${
              activeTab === 'before'
                ? 'border-[#008FA8] bg-[#E8F7F9] text-[#006F80]'
                : 'border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F1F5F9]'
            }`}
          >
            <span>A. Kondisi Sebelum (Before)</span>
            <span className="rounded-full bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.2 font-bold">
              Baseline
            </span>
          </button>

          {/* Tab B: Propose Improve */}
          <button
            type="button"
            onClick={() => onTabChange('propose')}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition flex items-center gap-1.5 ${
              activeTab === 'propose'
                ? 'border-[#008FA8] bg-[#E8F7F9] text-[#006F80]'
                : 'border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F1F5F9]'
            }`}
          >
            <span>B. Rancangan Perbaikan</span>
            <span className="rounded-full bg-[#E2E8F0] text-[#475569] text-[10px] px-1.5 py-0.2 font-bold">
              {proposals.length} Tindakan
            </span>
          </button>

          {/* Tab C: Trial & Implementation */}
          <button
            type="button"
            onClick={() => onTabChange('implementation')}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition flex items-center gap-1.5 ${
              activeTab === 'implementation'
                ? 'border-[#008FA8] bg-[#E8F7F9] text-[#006F80]'
                : 'border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F1F5F9]'
            }`}
          >
            <span>C. Trial & Implementasi</span>
            <span
              className={`rounded-full text-[10px] px-1.5 py-0.2 font-bold ${
                doneCount === implementations.length && implementations.length > 0
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-blue-100 text-blue-800'
              }`}
            >
              {doneCount}/{implementations.length} Selesai
            </span>
          </button>

          {/* Tab D: After */}
          <button
            type="button"
            onClick={() => onTabChange('after')}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition flex items-center gap-1.5 ${
              activeTab === 'after'
                ? 'border-[#008FA8] bg-[#E8F7F9] text-[#006F80]'
                : 'border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F1F5F9]'
            }`}
          >
            <span>D. Kondisi Sesudah (After)</span>
            <span
              className={`rounded-full text-[10px] px-1.5 py-0.2 font-bold ${
                afterData.afterValue
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-200 text-slate-700'
              }`}
            >
              {afterData.afterValue ? 'Tercatat' : 'Pengukuran'}
            </span>
          </button>

          {/* Tab E: Review */}
          <button
            type="button"
            onClick={() => onTabChange('review')}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition flex items-center gap-1.5 ${
              activeTab === 'review'
                ? 'border-[#008FA8] bg-[#E8F7F9] text-[#006F80]'
                : 'border-[#DCE5EC] bg-white text-[#526477] hover:bg-[#F1F5F9]'
            }`}
          >
            <span>E. Review Pelaksanaan</span>
            <span className="rounded-full bg-purple-100 text-purple-800 text-[10px] px-1.5 py-0.2 font-bold">
              Checklist
            </span>
          </button>
        </nav>
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* TAB CONTENT A: KONDISI SEBELUM (BEFORE)                              */}
      {/* -------------------------------------------------------------------- */}
      {activeTab === 'before' && (
        <div className="space-y-5">
          {/* Synchronized Step 3 Card */}
          <div className="rounded-xl border border-[#B8E2E8] bg-[#F0FAFB] p-4 text-[#1E293B]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D4EEF2] pb-2.5 mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#008FA8]" />
                <h4 className="text-xs font-bold text-[#006F80]">
                  Sinkronisasi Target & Baseline dari Step 3
                </h4>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {step3Indicators.length > 1 ? (
                  <select
                    aria-label="Pilih Indikator Step 3"
                    value={beforeData.indicatorId || step3MainIndicatorId}
                    onChange={e => handleSelectStep3Indicator(e.target.value)}
                    className="rounded-lg border border-[#B8E2E8] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#006F80] outline-none focus:border-[#008FA8]"
                  >
                    {step3Indicators.map(ind => (
                      <option key={ind.id} value={ind.id}>
                        {ind.kind === 'MAIN' ? '[Utama]' : '[Pendukung]'} {ind.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-[11px] text-[#526477]">
                    Ref Step 3: <code className="rounded bg-white px-1.5 py-0.5 text-[10px] font-mono text-[#006F80]">{beforeData.indicatorId || step3MainIndicatorId}</code>
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="rounded-lg bg-white p-2.5 border border-[#DCE5EC]">
                <div className="text-[10px] font-bold text-[#64748B] uppercase">Indikator Target</div>
                <div className="text-xs font-bold text-[#1E293B] truncate mt-0.5" title={beforeData.indicator}>
                  {beforeData.indicator || '—'}
                </div>
              </div>

              <div className="rounded-lg bg-white p-2.5 border border-[#DCE5EC]">
                <div className="text-[10px] font-bold text-[#64748B] uppercase">Baseline Awal</div>
                <div className="text-xs font-bold text-amber-700 truncate mt-0.5">
                  {beforeData.baseline || '—'}
                </div>
              </div>

              <div className="rounded-lg bg-white p-2.5 border border-[#DCE5EC]">
                <div className="text-[10px] font-bold text-[#64748B] uppercase">Target Sasaran</div>
                <div className="text-xs font-bold text-emerald-700 truncate mt-0.5">
                  {beforeData.target || '—'}
                </div>
              </div>

              <div className="rounded-lg bg-white p-2.5 border border-[#DCE5EC]">
                <div className="text-[10px] font-bold text-[#64748B] uppercase">Satuan</div>
                <div className="text-xs font-bold text-[#1E293B] truncate mt-0.5">
                  {beforeData.unit || '—'}
                </div>
              </div>

              <div className="rounded-lg bg-white p-2.5 border border-[#DCE5EC]">
                <div className="text-[10px] font-bold text-[#64748B] uppercase">Arah KPI</div>
                <div className="text-xs font-bold text-[#1E293B] truncate mt-0.5">
                  {beforeData.direction || '—'}
                </div>
              </div>

              <div className="rounded-lg bg-white p-2.5 border border-[#DCE5EC]">
                <div className="text-[10px] font-bold text-[#64748B] uppercase">Periode Target</div>
                <div className="text-xs font-bold text-[#1E293B] truncate mt-0.5">
                  {beforeData.period || '—'}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between text-[11px] text-[#526477]">
              <span>Nilai awal ini menjadi dasar pembanding untuk membuktikan efektivitas perbaikan.</span>
              <button
                type="button"
                onClick={() => onNavigateToStep(3)}
                className="text-[#008FA8] hover:text-[#006F80] font-semibold underline flex items-center gap-1"
              >
                <span>Periksa Step 3</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Form: Uraian Kondisi Awal */}
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-4 space-y-4">
            <div>
              <label className="block text-xs font-bold text-[#1E293B] mb-1">
                Uraian Kondisi Sebelum Perbaikan (Before Narrative)
              </label>
              <p className="text-[11px] text-[#64748B] mb-2">
                Jelaskan kondisi aktual masalah di lantai kerja sebelum intervensi perbaikan dilakukan (misal: posisi sensor mudah terkena cipratan oli, stopper manual sering goyang, dsb.).
              </p>
              <textarea
                value={beforeData.description}
                onChange={e => updateBeforeField('description', e.target.value)}
                placeholder="Tuliskan uraian kondisi sebelum perbaikan di sini..."
                rows={4}
                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2.5 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8] focus:ring-2 focus:ring-[#008FA8]/10"
              />
            </div>

            {/* Evidence URL / Photo Reference */}
            <div>
              <label className="block text-xs font-bold text-[#1E293B] mb-1">
                Referensi Bukti Foto / Dokumen Kondisi Sebelum
              </label>
              <p className="text-[11px] text-[#64748B] mb-2">
                Cantumkan URL gambar atau nama referensi dokumen kondisi awal. Foto bersifat opsional jika jenis perbaikan tidak membutuhkan bukti visual.
              </p>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Camera className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                  <input
                    type="text"
                    value={beforeData.evidenceUrl}
                    onChange={e => updateBeforeField('evidenceUrl', e.target.value)}
                    placeholder="URL gambar (http/https) atau nomor referensi arsip foto..."
                    className="w-full rounded-lg border border-[#DCE5EC] bg-white pl-9 pr-3 py-2 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8]"
                  />
                </div>
                {beforeData.evidenceUrl.startsWith('http') && (
                  <button
                    type="button"
                    onClick={() => setPreviewImageModal({ url: beforeData.evidenceUrl, title: 'Kondisi Sebelum Perbaikan' })}
                    className="rounded-lg border border-[#DCE5EC] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#008FA8] hover:bg-[#F1F5F9] flex items-center gap-1.5"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Lihat</span>
                  </button>
                )}
              </div>

              {/* Thumbnail preview if URL provided */}
              {beforeData.evidenceUrl.startsWith('http') && (
                <div className="mt-2 p-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] flex items-center gap-3">
                  <img
                    src={beforeData.evidenceUrl}
                    alt="Kondisi Sebelum"
                    className="h-14 w-20 object-cover rounded border border-[#CBD5E1]"
                    onError={e => {
                      (e.currentTarget as HTMLElement).style.display = 'none';
                    }}
                  />
                  <div className="text-[11px] text-[#475569]">
                    <span className="font-semibold block text-[#1E293B]">Pratinjau Foto Before</span>
                    <span className="text-[#64748B] truncate max-w-xs block">{beforeData.evidenceUrl}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Additional Operating Notes */}
            <div>
              <label className="block text-xs font-bold text-[#1E293B] mb-1">
                Catatan Kondisi Operasional / Lingkungan Pengamatan
              </label>
              <p className="text-[11px] text-[#64748B] mb-2">
                Tambahkan keterangan lingkungan kerja, parameter mesin, atau shift kerja saat data baseline diambil.
              </p>
              <input
                type="text"
                value={beforeData.notes}
                onChange={e => updateBeforeField('notes', e.target.value)}
                placeholder="Contoh: Pengamatan pada Lini 1 Shift 1, kecepatan lini normal 120 pcs/jam..."
                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3.5 py-2 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none transition focus:border-[#008FA8]"
              />
            </div>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* TAB CONTENT B: RANCANGAN PERBAIKAN (PROPOSE IMPROVE)                 */}
      {/* -------------------------------------------------------------------- */}
      {activeTab === 'propose' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-xs font-bold text-[#1E293B]">
                Rancangan Bentuk Solusi yang Diterapkan
              </h4>
              <p className="text-[11px] text-[#64748B]">
                Menjelaskan bentuk solusi, desain alat/fixture, perubahan alur proses, revisi instruksi kerja, atau rencana uji coba.
              </p>
            </div>
            <span className="rounded-full bg-[#E2E8F0] px-2.5 py-1 text-[11px] font-semibold text-[#475569]">
              {proposals.length} Tindakan dari Step 5
            </span>
          </div>

          {proposals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center">
              <AlertCircle className="mx-auto h-8 w-8 text-amber-500 mb-2" />
              <h4 className="text-xs font-bold text-[#1E293B]">Belum Ada Tindakan dari Step 5</h4>
              <p className="mt-1 text-[11px] text-[#64748B] max-w-md mx-auto">
                Step 6 mengambil rujukan tindakan dari rencana 5W2H Step 5. Silakan selesaikan perumusan tindakan pada Step 5 terlebih dahulu.
              </p>
              <button
                type="button"
                onClick={() => onNavigateToStep(5)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-[#008FA8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#007F91]"
              >
                <span>Buka Step 5</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {proposals.map((item, idx) => (
                <div
                  key={item.actionPlanId || idx}
                  className="rounded-xl border border-[#CBD5E1] bg-white p-4 shadow-2xs space-y-3.5"
                >
                  {/* Card Header */}
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#F1F5F9] pb-2.5">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-[#008FA8] text-white text-[10px] font-bold px-2 py-0.5">
                          Tindakan #{idx + 1}
                        </span>
                        <h4 className="text-xs font-bold text-[#1E293B]">
                          {item.actionName}
                        </h4>
                      </div>
                      {item.rootCauseNames && item.rootCauseNames.length > 0 && (
                        <p className="mt-1 text-[11px] text-[#008FA8]">
                          <strong>Akar Masalah:</strong> {item.rootCauseNames.join(', ')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-[#64748B]">
                      <span className="flex items-center gap-1">
                        <User className="h-3.5 w-3.5 text-[#94A3B8]" />
                        <span>PIC: {item.plannedPic || '—'}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#94A3B8]" />
                        <span>Rencana: {item.plannedDate || '—'}</span>
                      </span>
                    </div>
                  </div>

                  {/* Form fields for Propose Improve */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-[#334155] mb-1">
                        Kondisi / Metode yang Diusulkan
                      </label>
                      <textarea
                        value={item.proposedCondition}
                        onChange={e => updateProposalItem(item.actionPlanId, 'proposedCondition', e.target.value)}
                        placeholder="Contoh: Mengganti stopper manual dengan stopper pneumatik otomatis..."
                        rows={3}
                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none focus:border-[#008FA8]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#334155] mb-1">
                        Desain Alat / Fixture / Revisi Instruksi Kerja (IK)
                      </label>
                      <textarea
                        value={item.designDescription}
                        onChange={e => updateProposalItem(item.actionPlanId, 'designDescription', e.target.value)}
                        placeholder="Contoh: Modifikasi bracket sensor ketebalan plat 3mm, penambahan sensor proximity..."
                        rows={3}
                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none focus:border-[#008FA8]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-bold text-[#334155] mb-1">
                        Referensi Desain / Sketsa / Foto CAD / Dokumen IK
                      </label>
                      <input
                        type="text"
                        value={item.designEvidenceUrl}
                        onChange={e => updateProposalItem(item.actionPlanId, 'designEvidenceUrl', e.target.value)}
                        placeholder="URL gambar sketsa atau nomor dokumen IK revisi..."
                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none focus:border-[#008FA8]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#334155] mb-1">
                        Rencana Uji Coba (Trial Plan & Parameter)
                      </label>
                      <input
                        type="text"
                        value={item.trialPlan}
                        onChange={e => updateProposalItem(item.actionPlanId, 'trialPlan', e.target.value)}
                        placeholder="Contoh: Pengujian coba pada kecepatan 10, 15, dan 20 rpm selama 3 jam..."
                        className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] placeholder:text-[#A0ACB9] outline-none focus:border-[#008FA8]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* TAB CONTENT C: TRIAL & IMPLEMENTASI (PELAKSANAAN AKTUAL)             */}
      {/* -------------------------------------------------------------------- */}
      {activeTab === 'implementation' && (
        <div className="space-y-4">
          {/* Status Filter Bar */}
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold text-[#1E293B] mr-1">Filter Status:</span>
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  statusFilter === 'all'
                    ? 'bg-[#1E293B] text-white'
                    : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                }`}
              >
                Semua ({implementations.length})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('Selesai')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  statusFilter === 'Selesai'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                }`}
              >
                Selesai ({doneCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('Dalam Proses')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  statusFilter === 'Dalam Proses'
                    ? 'bg-blue-600 text-white'
                    : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                }`}
              >
                Dalam Proses ({inProgressCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('Belum Dimulai')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  statusFilter === 'Belum Dimulai'
                    ? 'bg-slate-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Belum Dimulai ({notStartedCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('Terhambat')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  statusFilter === 'Terhambat'
                    ? 'bg-rose-600 text-white'
                    : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                }`}
              >
                Terhambat ({blockedCount})
              </button>
            </div>

            <div className="text-[11px] text-[#64748B]">
              Semua tindakan Step 5 ditampilkan tanpa ada yang disembunyikan.
            </div>
          </div>

          {filteredImplementations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center text-[#64748B] text-xs">
              Tidak ada tindakan yang cocok dengan filter status saat ini.
            </div>
          ) : (
            <div className="space-y-4">
              {filteredImplementations.map((item, idx) => {
                const badge = getImplementationStatusBadge(item.status);
                return (
                  <div
                    key={item.id || idx}
                    className="rounded-xl border border-[#CBD5E1] bg-white p-4 shadow-2xs space-y-4"
                  >
                    {/* Header: Action Title, Root Cause, Status Selector */}
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F1F5F9] pb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#1E293B] text-white text-[10px] font-bold px-2 py-0.5">
                            #{idx + 1}
                          </span>
                          <h4 className="text-xs font-bold text-[#1E293B]">
                            {item.actionName}
                          </h4>
                          {item.isOrphaned && (
                            <span className="rounded-full bg-rose-100 text-rose-800 border border-rose-200 px-2 py-0.5 text-[10px] font-bold">
                              Referensi Step 5 Hilang
                            </span>
                          )}
                          {!item.isOrphaned && item.needsReview && (
                            <span className="rounded-full bg-amber-100 text-amber-800 border border-amber-200 px-2 py-0.5 text-[10px] font-bold">
                              Perlu Ditinjau
                            </span>
                          )}
                        </div>
                        {item.rootCauseNames && item.rootCauseNames.length > 0 && (
                          <p className="mt-1 text-[11px] text-[#008FA8]">
                            <strong>Akar Masalah:</strong> {item.rootCauseNames.join(', ')}
                          </p>
                        )}
                        <p className="mt-0.5 text-[11px] text-[#64748B]">
                          Rencana Step 5: PIC <strong>{item.plannedPic || '—'}</strong> | Jadwal <strong>{item.plannedDate || '—'}</strong>
                          {item.actionPlanId && (
                            <span className="ml-2 text-[10px] text-[#94A3B8]">ID: {item.actionPlanId}</span>
                          )}
                        </p>
                      </div>

                      {/* Status Dropdown */}
                      <div className="flex items-center gap-2">
                        <label className="text-[11px] font-bold text-[#475569]">Status Pelaksanaan:</label>
                        <select
                          value={item.status}
                          onChange={e => updateImplementationItem(item.id, 'status', e.target.value as ImplementationStatus)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-bold outline-none cursor-pointer ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          {IMPLEMENTATION_STATUSES.map(st => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Upstream Change / Orphan Notice */}
                    {(item.isOrphaned || item.needsReview) && (
                      <div
                        className={`rounded-lg border px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] ${
                          item.isOrphaned
                            ? 'border-rose-200 bg-rose-50 text-rose-800'
                            : 'border-amber-200 bg-amber-50 text-amber-900'
                        }`}
                      >
                        <div className="flex items-start gap-2 flex-1 min-w-0">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                          <span>
                            {item.reviewReason ||
                              (item.isOrphaned
                                ? 'Referensi tindakan Step 5 tidak ditemukan atau telah dihapus. Data pelaksanaan tetap dipertahankan.'
                                : 'Rencana tindakan Step 5 telah diubah. Tinjau kesesuaian realisasi aktual.')}
                          </span>
                        </div>
                        {!item.isOrphaned && item.needsReview && (
                          <button
                            type="button"
                            onClick={() => handleAcknowledgeItemReviewed(item.id)}
                            className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 shrink-0"
                          >
                            Tandai Sudah Ditinjau
                          </button>
                        )}
                      </div>
                    )}

                    {/* Execution Details Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[#334155] mb-1">
                          PIC Pelaksana Aktual
                        </label>
                        <div className="relative">
                          <User className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[#94A3B8]" />
                          <input
                            type="text"
                            value={item.actualPic}
                            onChange={e => updateImplementationItem(item.id, 'actualPic', e.target.value)}
                            placeholder="Nama pelaksana aktual"
                            className="w-full rounded-lg border border-[#DCE5EC] bg-white pl-8 pr-2.5 py-1.5 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#334155] mb-1">
                          Tanggal / Periode Aktual
                        </label>
                        <div className="relative">
                          <Calendar className="absolute left-2.5 top-2 h-3.5 w-3.5 text-[#94A3B8]" />
                          <input
                            type="text"
                            value={item.actualDate}
                            onChange={e => updateImplementationItem(item.id, 'actualDate', e.target.value)}
                            placeholder="Contoh: 12–15 Maret 2026"
                            className="w-full rounded-lg border border-[#DCE5EC] bg-white pl-8 pr-2.5 py-1.5 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                          />
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-[#334155] mb-1">
                          Referensi Bukti Pelaksanaan
                        </label>
                        <input
                          type="text"
                          value={item.evidenceUrl}
                          onChange={e => updateImplementationItem(item.id, 'evidenceUrl', e.target.value)}
                          placeholder="URL foto instalasi atau referensi logbook..."
                          className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-1.5 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                        />
                      </div>
                    </div>

                    {/* Result & Obstacles */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[#334155] mb-1">
                          Hasil atau Catatan Pelaksanaan Aktual
                        </label>
                        <textarea
                          value={item.actualResult}
                          onChange={e => updateImplementationItem(item.id, 'actualResult', e.target.value)}
                          placeholder="Jelaskan apa yang telah dikerjakan dan hasil yang didapat..."
                          rows={2}
                          className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                        />
                      </div>

                      <div className="space-y-2">
                        <div>
                          <label className="block text-[11px] font-bold text-[#334155] mb-1">
                            Kendala di Lapangan (Jika Ada)
                          </label>
                          <input
                            type="text"
                            value={item.obstacles}
                            onChange={e => updateImplementationItem(item.id, 'obstacles', e.target.value)}
                            placeholder="Kendala teknis atau pengadaan..."
                            className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-1.5 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-[#334155] mb-1">
                            Tindak Lanjut Kendala
                          </label>
                          <input
                            type="text"
                            value={item.followUp}
                            onChange={e => updateImplementationItem(item.id, 'followUp', e.target.value)}
                            placeholder="Tindakan mengatasi kendala..."
                            className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-1.5 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* ---------------------------------------------------- */}
                    {/* OPTIONAL TRIAL SUBSECTION                            */}
                    {/* ---------------------------------------------------- */}
                    <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={item.trial.hasTrial}
                            onChange={e => updateTrialField(item.id, 'hasTrial', e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#008FA8] focus:ring-[#008FA8]"
                          />
                          <span className="text-xs font-bold text-[#1E293B]">
                            Apakah dilakukan trial / uji coba untuk tindakan ini? (Opsional)
                          </span>
                        </label>
                        <span className="text-[10px] text-[#64748B] italic">
                          Hasil trial dibedakan dari hasil implementasi final
                        </span>
                      </div>

                      {item.trial.hasTrial && (
                        <div className="mt-3 pt-3 border-t border-[#E2E8F0] space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-[10px] font-bold text-[#475569] mb-1">
                                Tanggal Trial
                              </label>
                              <input
                                type="text"
                                value={item.trial.trialDate}
                                onChange={e => updateTrialField(item.id, 'trialDate', e.target.value)}
                                placeholder="Contoh: 10 Maret 2026"
                                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1.5 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-[#475569] mb-1">
                                PIC Trial
                              </label>
                              <input
                                type="text"
                                value={item.trial.trialPic}
                                onChange={e => updateTrialField(item.id, 'trialPic', e.target.value)}
                                placeholder="Nama penguji trial"
                                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1.5 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-[#475569] mb-1">
                                Parameter / Variabel yang Diuji
                              </label>
                              <input
                                type="text"
                                value={item.trial.trialParameters}
                                onChange={e => updateTrialField(item.id, 'trialParameters', e.target.value)}
                                placeholder="Contoh: Kecepatan 15 rpm, tekanan 4 bar"
                                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1.5 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[10px] font-bold text-[#475569] mb-1">
                                Hasil Pengujian Trial
                              </label>
                              <textarea
                                value={item.trial.trialResult}
                                onChange={e => updateTrialField(item.id, 'trialResult', e.target.value)}
                                placeholder="Catatan hasil pengamatan selama uji coba..."
                                rows={2}
                                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1.5 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-[#475569] mb-1">
                                Kendala Trial & Penyesuaian
                              </label>
                              <textarea
                                value={item.trial.trialFollowUp}
                                onChange={e => updateTrialField(item.id, 'trialFollowUp', e.target.value)}
                                placeholder="Penyesuaian yang dilakukan sebelum go-live..."
                                rows={2}
                                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-2.5 py-1.5 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* TAB CONTENT D: KONDISI SESUDAH (AFTER)                               */}
      {/* -------------------------------------------------------------------- */}
      {activeTab === 'after' && (
        <div className="space-y-5">
          {/* Comparison Card: Baseline vs Realisasi */}
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3 mb-4">
              <div>
                <h4 className="text-xs font-bold text-[#1E293B]">
                  Perbandingan Baseline vs Realisasi Pengukuran Sesudah (After)
                </h4>
                <p className="text-[11px] text-[#64748B]">
                  Data After harus sebanding dengan indikator dan satuan Step 3.
                </p>
              </div>
              <span className="text-[11px] font-semibold text-[#008FA8] bg-[#E8F7F9] px-2.5 py-1 rounded-lg">
                Indikator Step 3: {afterData.indicator} ({afterData.indicatorId || step3MainIndicatorId})
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Baseline Summary */}
              <div className="rounded-xl border border-amber-200 bg-[#FFFBEB] p-4">
                <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block mb-1">
                  Kondisi Sebelum (Step 3 Baseline)
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-black text-amber-900">
                    {afterData.baselineValue || '—'}
                  </span>
                  <span className="text-xs font-bold text-amber-700">
                    {afterData.unit}
                  </span>
                </div>
                <div className="mt-2 text-xs text-amber-800 space-y-1">
                  <div><strong>Target Sasaran:</strong> {afterData.targetValue || '—'} {afterData.unit}</div>
                  <p className="text-[11px] text-amber-700/80 leading-relaxed">
                    Nilai baseline awal sebelum perbaikan dijalankan.
                  </p>
                </div>
              </div>

              {/* Realization After Measurement */}
              <div className="rounded-xl border border-emerald-200 bg-[#F0FDF4] p-4">
                <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block mb-1">
                  Kondisi Sesudah (Realisasi Pengukuran Lapangan)
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-black text-emerald-900">
                    {afterData.afterValue || '—'}
                  </span>
                  <span className="text-xs font-bold text-emerald-700">
                    {afterData.unit}
                  </span>
                </div>
                <div className="mt-2 text-xs text-emerald-800 space-y-1">
                  <div><strong>Periode Pengukuran:</strong> {afterData.period || 'Belum diisi'}</div>
                  <div><strong>Sumber Data:</strong> {afterData.source || 'Belum dicatat'}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Form: After Data Entry */}
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-4 space-y-4">
            <h4 className="text-xs font-bold text-[#1E293B]">
              Formulir Pencatatan Realisasi Pengukuran Aktual
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Nilai Realisasi Aktual Sesudah ({afterData.unit || 'Satuan'})
                </label>
                <input
                  type="text"
                  value={afterData.afterValue}
                  onChange={e => updateAfterField('afterValue', e.target.value)}
                  placeholder="Contoh: 1.2"
                  className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs font-bold text-[#1E293B] outline-none focus:border-[#008FA8]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Tanggal / Periode Pengukuran
                </label>
                <input
                  type="text"
                  value={afterData.period}
                  onChange={e => updateAfterField('period', e.target.value)}
                  placeholder="Contoh: 20–28 Maret 2026"
                  className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Sumber Data Pengukuran
                </label>
                <input
                  type="text"
                  value={afterData.source}
                  onChange={e => updateAfterField('source', e.target.value)}
                  placeholder="Contoh: Laporan QC Inspeksi Lini 1"
                  className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Keterangan Kondisi Saat Pengukuran
              </label>
              <textarea
                value={afterData.notes}
                onChange={e => updateAfterField('notes', e.target.value)}
                placeholder="Jelaskan kondisi mesin, stabilitas proses, atau catatan penting saat pengukuran dilakukan..."
                rows={3}
                className="w-full rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#334155] mb-1">
                Referensi Bukti Foto / Dokumen Kondisi Sesudah
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={afterData.evidenceUrl}
                  onChange={e => updateAfterField('evidenceUrl', e.target.value)}
                  placeholder="URL gambar atau referensi dokumen bukti hasil sesudah perbaikan..."
                  className="flex-1 rounded-lg border border-[#DCE5EC] bg-white px-3 py-2 text-xs text-[#243447] outline-none focus:border-[#008FA8]"
                />
                {afterData.evidenceUrl.startsWith('http') && (
                  <button
                    type="button"
                    onClick={() => setPreviewImageModal({ url: afterData.evidenceUrl, title: 'Kondisi Sesudah Perbaikan' })}
                    className="rounded-lg border border-[#DCE5EC] bg-[#F8FAFC] px-3 py-2 text-xs font-semibold text-[#008FA8] hover:bg-[#F1F5F9] flex items-center gap-1.5"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Lihat</span>
                  </button>
                )}
              </div>
            </div>

            {/* QCC Methodology Boundary Reminder */}
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-[11px] text-[#526477] leading-relaxed">
              <strong className="text-[#334155] block mb-0.5">Catatan Batasan Metodologi QCC:</strong>
              Evaluasi pencapaian target secara penuh, perhitungan persentase efektivitas, serta analisis dampak QCDSMPE dilakukan di <strong>Step 7 (Evaluasi Hasil)</strong>. Step 6 bertugas mencatat dan memverifikasi data pengukuran nyata di lapangan.
            </div>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* TAB CONTENT E: REVIEW PELAKSANAAN                                    */}
      {/* -------------------------------------------------------------------- */}
      {activeTab === 'review' && (
        <div className="space-y-5">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <div className="text-[10px] font-bold text-emerald-800 uppercase">Tindakan Selesai</div>
              <div className="text-xl font-black text-emerald-700 mt-1">
                {doneCount} / {implementations.length}
              </div>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3">
              <div className="text-[10px] font-bold text-blue-800 uppercase">Dalam Proses</div>
              <div className="text-xl font-black text-blue-700 mt-1">{inProgressCount}</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[10px] font-bold text-slate-700 uppercase">Belum Dimulai</div>
              <div className="text-xl font-black text-slate-700 mt-1">{notStartedCount}</div>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3">
              <div className="text-[10px] font-bold text-rose-800 uppercase">Terhambat</div>
              <div className="text-xl font-black text-rose-700 mt-1">{blockedCount}</div>
            </div>
          </div>

          {/* Checklist Items */}
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-2.5">
              <h4 className="text-xs font-bold text-[#1E293B]">
                Checklist Pemeriksaan Kesiapan Step 6
              </h4>
              <span className="text-[11px] text-[#64748B]">
                Pemeriksaan mandiri sebelum mengajukan draft ke Fasilitator
              </span>
            </div>

            <div className="space-y-2.5">
              {reviewChecklist.map(item => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#E2E8F0] p-3 flex items-start gap-3 bg-[#F8FAFC]"
                >
                  {item.status === 'complete' && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  )}
                  {item.status === 'warning' && (
                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                  )}
                  {item.status === 'optional' && (
                    <Info className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
                  )}

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1E293B]">{item.title}</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          item.status === 'complete'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.status === 'warning'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#526477] mt-0.5 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Submission Guidance Note */}
          <div className="rounded-xl border border-[#B8E2E8] bg-[#F0FAFB] p-4 text-xs text-[#31566A] space-y-1.5 leading-relaxed">
            <strong className="block text-[#006F80] font-bold">
              Ketetapan Pengajuan Step 6:
            </strong>
            <p>
              Circle <strong>tetap diperbolehkan mengajukan Step 6</strong> meskipun sebagian tindakan masih berstatus Dalam Proses, Belum Dimulai, atau Terhambat. Pengajuan tidak boleh menghilangkan atau menyembunyikan tindakan yang belum selesai.
            </p>
            <p className="text-[11px] text-[#526477]">
              Status pelaksanaan tindakan (Selesai/Dalam Proses) berbeda dengan status approval Step 6. Penyelesaian evaluasi target akan dilanjutkan pada Step 7.
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                if (onOpenPreview) onOpenPreview();
              }}
              className="rounded-xl border border-[#DCE5EC] bg-white px-4 py-2.5 text-xs font-semibold text-[#008FA8] hover:bg-[#F8FAFC] flex items-center gap-1.5"
            >
              <Eye className="h-4 w-4" />
              <span>Lihat Pratinjau Slide 16:9 Step 6</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToStep(7)}
              className="rounded-xl bg-[#007F91] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#006B7A] flex items-center gap-1.5"
            >
              <span>Lanjut ke Step 7 (Evaluasi Hasil)</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* IMAGE PREVIEW MODAL                                                  */}
      {/* -------------------------------------------------------------------- */}
      {previewImageModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setPreviewImageModal(null)}
        >
          <div
            className="max-w-2xl w-full rounded-2xl bg-white p-4 shadow-xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2 mb-3">
              <h4 className="text-xs font-bold text-[#1E293B]">{previewImageModal.title}</h4>
              <button
                type="button"
                onClick={() => setPreviewImageModal(null)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewImageModal.url}
              alt={previewImageModal.title}
              className="max-h-[60vh] w-full object-contain rounded-lg"
              onError={e => {
                (e.currentTarget as HTMLImageElement).alt = 'Gagal memuat gambar dari URL.';
              }}
            />
            <div className="mt-3 text-right">
              <button
                type="button"
                onClick={() => setPreviewImageModal(null)}
                className="rounded-lg bg-[#1E293B] px-3 py-1.5 text-xs font-semibold text-white"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
