// src/components/circle/RisalahGovernancePanel.tsx
// Compact, collapsible Governance Panel integrating Workflow Versioning,
// Final Review Engine, Approval Integrity, and Dependency Impact Resolution into RisalahTab.

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  GitBranch,
  History,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Send,
  Info
} from 'lucide-react';
import {
  DependencyImpactRecord,
  FinalReviewReport,
  FindingSeverity,
  RisalahWorkflowState,
  WorkflowActorRole
} from '../../types/risalahDomain';
import {
  canDeptHeadApprove,
  getActiveOrApprovedVersion,
  getLatestFacilitatorReview,
  verifyVersionSnapshotIntegrity
} from '../../services/risalahWorkflowEngine';

interface RisalahGovernancePanelProps {
  workflowState: RisalahWorkflowState;
  finalReviewReport: FinalReviewReport;
  onSubmitSnapshot: () => void;
  onFacilitatorDecision: (decision: 'LULUS_REVIEW' | 'PERLU_REVISI', comment: string) => void;
  onDeptHeadDecision: (decision: 'APPROVED' | 'REJECTED', comment: string) => void;
  onResolveDependency: (
    dependencyId: string,
    actorRole: WorkflowActorRole,
    reviewNote: string,
    reconciliationAction: 'UPDATED_TARGET' | 'VERIFIED_STILL_VALID' | 'RECONCILED_ORPHAN'
  ) => void;
  onNavigateToStep: (step: number) => void;
}

const STATUS_BADGE: Record<RisalahWorkflowState['status'], { label: string; cls: string }> = {
  DRAFT: { label: 'Draft Aktif', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  SUBMITTED: { label: 'Diajukan (Snapshot Terkunci)', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  LULUS_REVIEW: { label: 'Lulus Review Fasilitator', cls: 'bg-[#E8F8F0] text-[#15803D] border-[#C6F0D8]' },
  PERLU_REVISI: { label: 'Perlu Revisi', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  APPROVED: { label: 'Disetujui (Approved)', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  PERLU_REAPPROVAL: { label: 'Perlu Re-Approval', cls: 'bg-rose-50 text-rose-800 border-rose-200' }
};

const SEVERITY_STYLE: Record<FindingSeverity, { label: string; badge: string; border: string }> = {
  Critical: { label: 'Critical', badge: 'bg-rose-100 text-rose-800', border: 'border-rose-200 bg-rose-50/50' },
  Required: { label: 'Required', badge: 'bg-amber-100 text-amber-900', border: 'border-amber-200 bg-amber-50/40' },
  Warning: { label: 'Warning', badge: 'bg-yellow-100 text-yellow-800', border: 'border-yellow-200 bg-yellow-50/40' },
  Recommended: { label: 'Recommended', badge: 'bg-sky-100 text-sky-800', border: 'border-sky-200 bg-sky-50/40' }
};

export const RisalahGovernancePanel: React.FC<RisalahGovernancePanelProps> = ({
  workflowState,
  finalReviewReport,
  onSubmitSnapshot,
  onFacilitatorDecision,
  onDeptHeadDecision,
  onResolveDependency,
  onNavigateToStep
}) => {
  const [expanded, setExpanded] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'review' | 'workflow' | 'dependencies'>('review');
  const [reviewComment, setReviewComment] = useState('');
  const [depNotes, setDepNotes] = useState<Record<string, string>>({});
  const [depRoles, setDepRoles] = useState<Record<string, WorkflowActorRole>>({});
  const [depActions, setDepActions] = useState<
    Record<string, 'UPDATED_TARGET' | 'VERIFIED_STILL_VALID' | 'RECONCILED_ORPHAN'>
  >({});

  const activeVersion = useMemo(() => getActiveOrApprovedVersion(workflowState), [workflowState]);
  const submittedVersion = workflowState.submittedVersionId
    ? workflowState.versions[workflowState.submittedVersionId]
    : null;
  const activeApprovedVersion = workflowState.approvedVersionId
    ? workflowState.versions[workflowState.approvedVersionId]
    : null;

  const latestFacReview = submittedVersion
    ? getLatestFacilitatorReview(workflowState, submittedVersion.versionId)
    : null;
  const deptHeadEligibility = submittedVersion
    ? canDeptHeadApprove(workflowState, submittedVersion.versionId)
    : { allowed: false, reason: 'Belum ada versi pengajuan aktif.', latestFacilitatorReview: null };

  const openDependencies = workflowState.dependencies.filter(d => d.status === 'OPEN');
  const resolvedDependencies = workflowState.dependencies.filter(d => d.status === 'RESOLVED');
  const statusMeta = STATUS_BADGE[workflowState.status];
  const integrityOk = verifyVersionSnapshotIntegrity(activeVersion);

  return (
    <div className="rounded-2xl border border-[#E8E1EF] bg-white shadow-2xs overflow-hidden">
      {/* Compact Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-[#F8F5FD] border-b border-[#E8E1EF]">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#241B2B]">
            <FileCheck2 className="h-4 w-4 text-[#4B1C75] shrink-0" />
            <span>Versioning, Final Review &amp; Approval</span>
          </div>
          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusMeta.cls}`}>
            {statusMeta.label}
          </span>
          <span className="rounded-full bg-white border border-[#E8E1EF] px-2 py-0.5 text-[10px] font-semibold text-[#756B7D]">
            Aktif: v{activeVersion.versionNumber}
            {activeVersion.isFrozen ? ' (Frozen)' : ' (Editable)'}
          </span>
          {finalReviewReport.summary.criticalCount > 0 && (
            <span className="rounded-full bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-bold">
              {finalReviewReport.summary.criticalCount} Critical
            </span>
          )}
          {finalReviewReport.summary.requiredCount > 0 && (
            <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-bold">
              {finalReviewReport.summary.requiredCount} Required
            </span>
          )}
          {openDependencies.length > 0 && (
            <span className="rounded-full bg-[#F1EAF8] text-[#32114E] px-2 py-0.5 text-[10px] font-bold">
              {openDependencies.length} Dampak Perubahan
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded(prev => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1EF] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] transition"
        >
          <span>{expanded ? 'Tutup Panel' : 'Buka Panel Review & Versi'}</span>
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {expanded && (
        <div className="p-4 space-y-4">
          {/* Sub-navigation */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F8F5FD] pb-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveSubTab('review')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeSubTab === 'review'
                    ? 'bg-[#8B3FC7] text-white'
                    : 'bg-[#F8F5FD] text-[#756B7D] hover:bg-[#E8E1EF]'
                }`}
              >
                Final Review ({finalReviewReport.summary.totalCount})
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('workflow')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeSubTab === 'workflow'
                    ? 'bg-[#8B3FC7] text-white'
                    : 'bg-[#F8F5FD] text-[#756B7D] hover:bg-[#E8E1EF]'
                }`}
              >
                Versi &amp; Approval ({Object.keys(workflowState.versions).length} versi)
              </button>
              <button
                type="button"
                onClick={() => setActiveSubTab('dependencies')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  activeSubTab === 'dependencies'
                    ? 'bg-[#8B3FC7] text-white'
                    : 'bg-[#F8F5FD] text-[#756B7D] hover:bg-[#E8E1EF]'
                }`}
              >
                Dampak Dependensi ({openDependencies.length} terbuka)
              </button>
            </div>

            <div className="text-[11px] text-[#756B7D] flex items-center gap-1.5">
              {integrityOk ? (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
              )}
              <span>
                Evaluasi pada <strong>v{finalReviewReport.evaluatedVersionNumber}</strong> ({activeVersion.contentHash})
              </span>
            </div>
          </div>

          {/* TAB 1: FINAL REVIEW FINDINGS */}
          {activeSubTab === 'review' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(['Critical', 'Required', 'Warning', 'Recommended'] as FindingSeverity[]).map(sev => (
                  <div key={sev} className={`rounded-xl border p-2.5 ${SEVERITY_STYLE[sev].border}`}>
                    <div className="text-[10px] font-bold uppercase text-[#756B7D]">{sev}</div>
                    <div className="text-lg font-black text-[#241B2B] mt-0.5">
                      {finalReviewReport.grouped[sev].length}
                    </div>
                  </div>
                ))}
              </div>

              {finalReviewReport.findings.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Seluruh pemeriksaan lintas-step (Step 1–8) dan integritas referensi terpenuhi pada versi v{activeVersion.versionNumber}.</span>
                </div>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                  {(['Critical', 'Required', 'Warning', 'Recommended'] as FindingSeverity[]).map(sev => {
                    const list = finalReviewReport.grouped[sev];
                    if (list.length === 0) return null;
                    return (
                      <div key={sev} className="space-y-1.5">
                        <div className="text-[11px] font-bold text-[#241B2B] flex items-center gap-2">
                          <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${SEVERITY_STYLE[sev].badge}`}>
                            {sev} ({list.length})
                          </span>
                        </div>
                        {list.map(finding => (
                          <div
                            key={finding.id}
                            className={`rounded-xl border p-3 text-xs flex flex-wrap items-start justify-between gap-2 ${SEVERITY_STYLE[sev].border}`}
                          >
                            <div className="space-y-0.5 flex-1 min-w-[200px]">
                              <div className="font-bold text-[#241B2B] flex flex-wrap items-center gap-1.5">
                                {finding.step > 0 && (
                                  <span className="rounded bg-white border border-[#E8E1EF] px-1.5 py-0.2 text-[10px] font-bold text-[#756B7D]">
                                    Step {finding.step}
                                  </span>
                                )}
                                <span>{finding.title}</span>
                              </div>
                              <p className="text-[11px] text-[#756B7D] leading-relaxed">{finding.message}</p>
                              {finding.actionHint && (
                                <p className="text-[10px] text-[#756B7D] italic">Saran: {finding.actionHint}</p>
                              )}
                            </div>
                            {finding.step >= 1 && finding.step <= 8 && (
                              <button
                                type="button"
                                onClick={() => onNavigateToStep(finding.step)}
                                className="rounded-lg border border-[#E8E1EF] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4B1C75] hover:bg-[#F8F5FC] shrink-0"
                              >
                                Buka Step {finding.step}
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: VERSIONING & APPROVAL WORKFLOW */}
          {activeSubTab === 'workflow' && (
            <div className="space-y-4">
              {/* Pointer Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-[11px]">
                <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-2.5">
                  <div className="text-[10px] font-bold uppercase text-[#756B7D]">Editable / Latest</div>
                  <div className="font-bold text-[#241B2B] mt-0.5">
                    v{workflowState.versions[workflowState.currentEditableVersionId]?.versionNumber ?? '-'}
                  </div>
                  <div className="text-[10px] text-[#756B7D] truncate">{workflowState.currentEditableVersionId}</div>
                </div>

                <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-2.5">
                  <div className="text-[10px] font-bold uppercase text-[#756B7D]">Submitted Snapshot</div>
                  <div className="font-bold text-[#241B2B] mt-0.5">
                    {submittedVersion ? `v${submittedVersion.versionNumber} (Frozen)` : 'Belum diajukan'}
                  </div>
                  <div className="text-[10px] text-[#756B7D] truncate">{workflowState.submittedVersionId ?? '—'}</div>
                </div>

                <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-2.5">
                  <div className="text-[10px] font-bold uppercase text-[#756B7D]">Active Approved</div>
                  <div className="font-bold text-emerald-700 mt-0.5">
                    {activeApprovedVersion ? `v${activeApprovedVersion.versionNumber} (Aktif)` : 'Tidak aktif'}
                  </div>
                  <div className="text-[10px] text-[#756B7D] truncate">
                    {workflowState.status === 'PERLU_REAPPROVAL'
                      ? 'Dinonaktifkan (Perlu Re-Approval)'
                      : workflowState.approvedVersionId ?? '—'}
                  </div>
                </div>

                <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-2.5">
                  <div className="text-[10px] font-bold uppercase text-[#756B7D]">Arsip Disetujui</div>
                  <div className="font-bold text-[#241B2B] mt-0.5">
                    {workflowState.historicalApprovedVersionIds.length} versi historis
                  </div>
                  <div className="text-[10px] text-[#756B7D] truncate">
                    {workflowState.historicalApprovedVersionIds.length > 0
                      ? workflowState.historicalApprovedVersionIds
                          .map(id => `v${workflowState.versions[id]?.versionNumber ?? '?'}`)
                          .join(', ')
                      : 'Belum ada'}
                  </div>
                </div>
              </div>

              {/* Action Controls */}
              <div className="rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h5 className="text-xs font-bold text-[#241B2B] flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-[#4B1C75]" />
                    <span>Kontrol Pengajuan &amp; Review Berversi</span>
                  </h5>
                  <button
                    type="button"
                    onClick={onSubmitSnapshot}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B3FC7] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#762EAA] transition"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Ajukan Snapshot v{workflowState.versions[workflowState.currentEditableVersionId]?.versionNumber}</span>
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#756B7D] mb-1">
                    Catatan Review / Approval (terikat pada versionId aktif)
                  </label>
                  <input
                    type="text"
                    value={reviewComment}
                    onChange={e => setReviewComment(e.target.value)}
                    placeholder="Tambahkan catatan review Fasilitator atau keputusan Department Head..."
                    className="w-full rounded-lg border border-[#E8E1EF] bg-white px-3 py-1.5 text-xs text-[#241B2B] outline-none focus:border-[#8B3FC7]"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {/* Facilitator Review */}
                  <div className="rounded-lg border border-[#E8E1EF] bg-white p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#241B2B]">1. Review Fasilitator</span>
                      {latestFacReview && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          Terbaru: {latestFacReview.decision}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!submittedVersion}
                        onClick={() => {
                          onFacilitatorDecision('LULUS_REVIEW', reviewComment);
                          setReviewComment('');
                        }}
                        className="rounded-lg bg-[#8B3FC7] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#762EAA] disabled:opacity-40"
                      >
                        Lulus Review
                      </button>
                      <button
                        type="button"
                        disabled={!submittedVersion}
                        onClick={() => {
                          onFacilitatorDecision('PERLU_REVISI', reviewComment);
                          setReviewComment('');
                        }}
                        className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-40"
                      >
                        Perlu Revisi
                      </button>
                    </div>
                  </div>

                  {/* Department Head Approval */}
                  <div className="rounded-lg border border-[#E8E1EF] bg-white p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#241B2B]">2. Approval Department Head</span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          deptHeadEligibility.allowed
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {deptHeadEligibility.allowed ? 'Siap Disetujui' : 'Terkunci'}
                      </span>
                    </div>
                    {!deptHeadEligibility.allowed && deptHeadEligibility.reason && (
                      <p className="text-[10px] text-[#756B7D] leading-relaxed">{deptHeadEligibility.reason}</p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!deptHeadEligibility.allowed}
                        onClick={() => {
                          onDeptHeadDecision('APPROVED', reviewComment);
                          setReviewComment('');
                        }}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                      >
                        Approve Versi
                      </button>
                      <button
                        type="button"
                        disabled={!submittedVersion}
                        onClick={() => {
                          onDeptHeadDecision('REJECTED', reviewComment);
                          setReviewComment('');
                        }}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-40"
                      >
                        Kembalikan Revisi
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Audit Trail */}
              {workflowState.auditLog.length > 0 && (
                <div className="rounded-xl border border-[#E8E1EF] bg-white p-3 space-y-2">
                  <div className="text-xs font-bold text-[#241B2B] flex items-center gap-1.5">
                    <History className="h-3.5 w-3.5 text-[#4B1C75]" />
                    <span>Riwayat Versi &amp; Keputusan ({workflowState.auditLog.length})</span>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto text-[11px]">
                    {[...workflowState.auditLog].reverse().slice(0, 12).map(entry => (
                      <div key={entry.auditId} className="rounded-lg bg-[#F8F5FD] px-2.5 py-1.5 border border-[#F8F5FD]">
                        <div className="flex items-center justify-between gap-2 text-[10px] text-[#756B7D]">
                          <span className="font-bold text-[#241B2B]">{entry.action}</span>
                          <span>{entry.actorRole} · {new Date(entry.timestamp).toLocaleString('id-ID')}</span>
                        </div>
                        <p className="text-[#756B7D] mt-0.5">{entry.detail}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-[#E8E1EF] bg-[#F8F5FD] px-3 py-2 text-[10px] text-[#756B7D] flex items-start gap-2">
                <Info className="h-3.5 w-3.5 text-[#4B1C75] shrink-0 mt-0.5" />
                <span>
                  Batasan arsitektur client-side: Snapshot versi dibekukan di memori (deep-freeze + contentHash) dan disimpan di localStorage browser. Immutability tingkat server penuh memerlukan backend database.
                </span>
              </div>
            </div>
          )}

          {/* TAB 3: DEPENDENCY & IMPACT RESOLUTION */}
          {activeSubTab === 'dependencies' && (
            <div className="space-y-3">
              {workflowState.dependencies.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#E8E1EF] bg-[#F8F5FD] p-5 text-center text-xs text-[#756B7D]">
                  Belum ada dampak perubahan lintas-step yang terdeteksi pada versi ini.
                </div>
              ) : (
                <>
                  {openDependencies.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="text-xs font-bold text-[#241B2B] flex items-center gap-1.5">
                        <GitBranch className="h-3.5 w-3.5 text-amber-600" />
                        <span>Dampak Terbuka ({openDependencies.length})</span>
                      </div>
                      {openDependencies.map((dep: DependencyImpactRecord) => {
                        const roleVal = depRoles[dep.id] ?? 'CIRCLE_LEADER';
                        const noteVal = depNotes[dep.id] ?? '';
                        const actionVal = depActions[dep.id] ?? 'UPDATED_TARGET';
                        return (
                          <div
                            key={dep.id}
                            className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-bold text-[#241B2B]">
                                Step {dep.sourceStep} → Step {dep.targetStep}{' '}
                                <span className="text-[10px] font-semibold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-full">
                                  {dep.dependencyType} · Level {dep.cascadeDepth}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => onNavigateToStep(dep.targetStep)}
                                className="rounded-lg border border-[#E8E1EF] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#4B1C75] hover:bg-[#F8F5FC]"
                              >
                                Buka Step {dep.targetStep}
                              </button>
                            </div>
                            <p className="text-[11px] text-[#756B7D]">{dep.reason}</p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <select
                                value={roleVal}
                                onChange={e =>
                                  setDepRoles(prev => ({
                                    ...prev,
                                    [dep.id]: e.target.value as WorkflowActorRole
                                  }))
                                }
                                className="rounded-lg border border-[#E8E1EF] bg-white px-2.5 py-1.5 text-[11px] text-[#241B2B]"
                              >
                                <option value="CIRCLE_LEADER">Peran: Circle Leader</option>
                                <option value="FACILITATOR">Peran: Facilitator</option>
                                <option value="DEPT_HEAD">Peran: Dept Head</option>
                                <option value="COMMITTEE">Peran: Committee</option>
                                <option value="CIRCLE_MEMBER">Peran: Member (Terbatas)</option>
                              </select>
                              <select
                                value={actionVal}
                                onChange={e =>
                                  setDepActions(prev => ({
                                    ...prev,
                                    [dep.id]: e.target.value as 'UPDATED_TARGET' | 'VERIFIED_STILL_VALID' | 'RECONCILED_ORPHAN'
                                  }))
                                }
                                className="rounded-lg border border-[#E8E1EF] bg-white px-2.5 py-1.5 text-[11px] text-[#241B2B]"
                              >
                                <option value="UPDATED_TARGET">Target sudah diperbarui</option>
                                <option value="VERIFIED_STILL_VALID">Diverifikasi tetap relevan</option>
                                <option value="RECONCILED_ORPHAN">Rekonsiliasi referensi hilang</option>
                              </select>
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={noteVal}
                                  onChange={e =>
                                    setDepNotes(prev => ({ ...prev, [dep.id]: e.target.value }))
                                  }
                                  placeholder="Bukti / catatan peninjauan (wajib)..."
                                  className="flex-1 rounded-lg border border-[#E8E1EF] bg-white px-2.5 py-1.5 text-[11px] text-[#241B2B]"
                                />
                                <button
                                  type="button"
                                  onClick={() => onResolveDependency(dep.id, roleVal, noteVal, actionVal)}
                                  className="rounded-lg bg-[#8B3FC7] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#762EAA] shrink-0"
                                >
                                  Selesaikan
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {resolvedDependencies.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-bold text-emerald-800">
                        Riwayat Terselesaikan ({resolvedDependencies.length})
                      </div>
                      {resolvedDependencies.map(dep => (
                        <div
                          key={dep.id}
                          className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2.5 text-[11px] text-[#756B7D]"
                        >
                          <div className="font-semibold text-[#241B2B]">
                            Step {dep.sourceStep} → Step {dep.targetStep} ({dep.targetLabel})
                          </div>
                          <div>
                            Diselesaikan oleh <strong>{dep.resolvedByName || dep.resolvedByRole}</strong> ({dep.resolvedByRole}):{' '}
                            {dep.resolutionEvidence?.reviewNote}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
