// src/components/reviewer/ReviewerDashboard.tsx
// Unified Workspace Dashboard for Facilitator QCC & Department Head QCC.
// Lists all assigned Circles from Google Sheets, previews uploaded PDF/PPT Risalah Step 1-8
// from Google Drive, and submits Review / Approval decisions directly to Reviews_Approvals.

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Loader2,
  LogOut,
  MessageSquare,
  Presentation,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
  X
} from 'lucide-react';
import { AiconLogo } from '../AiconLogo';
import { CircleUser } from '../../types/circle';
import {
  gasGetReviewerCircles,
  gasSubmitReviewerDecision,
  type GasEvidenceFile,
  type GasReviewRecord,
  type GasReviewerCircleItem
} from '../../services/gasApi';

interface ReviewerDashboardProps {
  user: CircleUser;
  onSignOut: () => void;
  onGoToPublic: () => void;
}

const STEP_TITLES: Record<number, string> = {
  1: 'Menentukan Tema',
  2: 'Analisa Kondisi yang Ada',
  3: 'Menetapkan Target',
  4: 'Analisa Sebab Akibat',
  5: 'Rencana Penanggulangan',
  6: 'Penanggulangan',
  7: 'Evaluasi Hasil',
  8: 'Standarisasi dan Rencana Berikutnya'
};

function isPptFile(fileName: string, mimeType: string): boolean {
  const lower = String(fileName || '').toLowerCase();
  return (
    lower.endsWith('.ppt') ||
    lower.endsWith('.pptx') ||
    String(mimeType || '').includes('presentation') ||
    String(mimeType || '').includes('powerpoint')
  );
}

function getLatestReviewByType(reviews: GasReviewRecord[], type: string): GasReviewRecord | null {
  const list = reviews.filter(r => String(r.recordType) === type);
  return list.length > 0 ? list[list.length - 1] : null;
}

function getStatusBadge(circle: GasReviewerCircleItem): { label: string; cls: string } {
  const latestDh = getLatestReviewByType(circle.reviews, 'DEPT_HEAD_APPROVAL');
  const latestFac = getLatestReviewByType(circle.reviews, 'FACILITATOR_REVIEW');

  if (latestDh?.decision === 'APPROVED') {
    return { label: 'Disetujui Dept Head', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (latestDh?.decision === 'PERLU_REVISI' || latestDh?.decision === 'REJECTED') {
    return { label: 'Revisi (Dept Head)', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
  }
  if (latestFac?.decision === 'LULUS_REVIEW') {
    return { label: 'Lulus Review Fasilitator', cls: 'bg-teal-50 text-teal-700 border-teal-200' };
  }
  if (latestFac?.decision === 'PERLU_REVISI') {
    return { label: 'Perlu Revisi', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  return { label: 'Menunggu Review', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
}

export const ReviewerDashboard: React.FC<ReviewerDashboardProps> = ({
  user,
  onSignOut,
  onGoToPublic
}) => {
  const role: 'FACILITATOR' | 'DEPT_HEAD' =
    user.role === 'DEPT_HEAD' ? 'DEPT_HEAD' : 'FACILITATOR';
  const roleTitle = role === 'DEPT_HEAD' ? 'Department Head QCC' : 'Facilitator QCC';

  const [circles, setCircles] = useState<GasReviewerCircleItem[]>([]);
  const [selectedPid, setSelectedPid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Decision form state
  const [stepScope, setStepScope] = useState<string>('Risalah 8-Step');
  const [comment, setComment] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  // Inline Drive preview modal
  const [previewFile, setPreviewFile] = useState<{
    fileId: string;
    fileName: string;
    viewUrl: string;
    step: number;
  } | null>(null);

  const loadCircles = async () => {
    setLoading(true);
    setErrorMsg(null);
    const empId = user.leaderEmployeeId || user.username;
    const res = await gasGetReviewerCircles({ employeeId: empId, role });
    setLoading(false);

    if (!res.ok || !res.data) {
      setErrorMsg(res.error || 'Gagal memuat daftar Circle dari Google Sheets.');
      return;
    }

    setCircles(res.data.circles);
    if (res.data.circles.length > 0) {
      setSelectedPid(prev =>
        prev && res.data!.circles.some(c => c.participation.participationId === prev)
          ? prev
          : res.data!.circles[0].participation.participationId
      );
    } else {
      setSelectedPid(null);
    }
  };

  useEffect(() => {
    void loadCircles();
  }, [user.username, user.leaderEmployeeId, role]);

  const selectedCircle = useMemo(
    () => circles.find(c => c.participation.participationId === selectedPid) || null,
    [circles, selectedPid]
  );

  const handleDecision = async (decision: 'LULUS_REVIEW' | 'PERLU_REVISI' | 'APPROVED') => {
    if (!selectedCircle) return;
    if (decision === 'PERLU_REVISI' && !comment.trim()) {
      setNotice('Harap isi catatan revisi agar Circle mengetahui bagian yang perlu diperbaiki.');
      return;
    }

    setSubmitting(true);
    setNotice(null);
    const res = await gasSubmitReviewerDecision({
      participationId: selectedCircle.participation.participationId,
      role,
      decision,
      comment: comment.trim() || (decision === 'APPROVED' ? 'Disetujui oleh Department Head.' : 'Lulus review Facilitator.'),
      actorId: user.leaderEmployeeId || user.username,
      actorName: user.circleName || user.username,
      stepLabel: stepScope
    });
    setSubmitting(false);

    if (!res.ok || !res.data?.record) {
      setNotice(res.error || 'Gagal menyimpan keputusan ke Google Sheets.');
      return;
    }

    const newRecord = res.data.record;
    setCircles(prev =>
      prev.map(c =>
        c.participation.participationId === selectedCircle.participation.participationId
          ? { ...c, reviews: [...c.reviews, newRecord] }
          : c
      )
    );
    setComment('');
    setNotice(
      `Keputusan "${decision}" untuk ${selectedCircle.participation.circleNameSnapshot} berhasil disimpan ke Google Sheets.`
    );
  };

  const countUploadedSteps = (files: GasEvidenceFile[]): number => {
    const set = new Set<number>();
    files.forEach(f => {
      const s = Number(f.step || 1);
      if (s >= 1 && s <= 8) set.add(s);
    });
    return set.size;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F6FA] text-[#0F172A]">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto max-w-[1500px] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <AiconLogo height={24} />
            <span className="h-5 w-px bg-[#E2E8F0] hidden sm:block" />
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                role === 'DEPT_HEAD'
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  : 'bg-[#E0F2FE] text-[#008FA8] border-[#BAE6FD]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{roleTitle}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden md:block text-right">
              <div className="text-xs font-bold text-[#0F172A]">{user.circleName || user.username}</div>
              <div className="text-[11px] text-[#64748B] font-mono">NIP: {user.username}</div>
            </div>
            <button
              type="button"
              onClick={() => void loadCircles()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onGoToPublic}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC]"
            >
              Website
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-50 border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Global Notice */}
      {notice && (
        <div className="bg-[#F0F9FF] border-b border-[#BAE6FD] px-4 sm:px-6 lg:px-8 py-2.5 text-xs text-[#0369A1]">
          <div className="mx-auto max-w-[1500px] flex items-center justify-between gap-3">
            <span className="font-medium">{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="p-1 hover:text-[#0C4A6E]">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 mx-auto max-w-[1500px] w-full p-4 sm:p-6 lg:p-8">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-[#008FA8]" />
            <div className="text-sm font-bold text-[#0F172A]">Memuat daftar Circle dari Google Sheets...</div>
          </div>
        ) : errorMsg ? (
          <div className="max-w-lg mx-auto rounded-2xl border border-rose-200 bg-white p-6 text-center space-y-3">
            <AlertCircle className="h-8 w-8 text-rose-600 mx-auto" />
            <div className="text-sm font-bold text-rose-800">{errorMsg}</div>
            <button
              type="button"
              onClick={() => void loadCircles()}
              className="rounded-xl bg-[#008FA8] text-white px-4 py-2 text-xs font-semibold"
            >
              Coba Lagi
            </button>
          </div>
        ) : circles.length === 0 ? (
          <div className="max-w-lg mx-auto rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center space-y-2">
            <FolderOpen className="h-10 w-10 text-[#94A3B8] mx-auto" />
            <h2 className="text-base font-bold text-[#0F172A]">
              Belum Ada Circle Terdaftar di Bawah {roleTitle} Ini
            </h2>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Circle yang memilih NIP <code className="font-mono font-bold text-[#008FA8]">{user.username}</code> sebagai{' '}
              {role === 'DEPT_HEAD' ? 'Department Head' : 'Facilitator'} akan otomatis muncul di halaman ini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-6 items-start">
            {/* LEFT: Assigned Circles List */}
            <aside className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-2xs space-y-3">
              <div className="flex items-center justify-between px-1 pb-2 border-b border-[#F1F5F9]">
                <span className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  {role === 'DEPT_HEAD' ? 'Circle Departemen Anda' : 'Circle Bimbingan Anda'}
                </span>
                <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-bold text-[#008FA8]">
                  {circles.length} Circle
                </span>
              </div>

              <div className="space-y-2">
                {circles.map(item => {
                  const pid = item.participation.participationId;
                  const active = pid === selectedPid;
                  const badge = getStatusBadge(item);
                  const stepsDone = countUploadedSteps(item.files);

                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => setSelectedPid(pid)}
                      className={`w-full text-left rounded-xl p-3.5 border transition-all ${
                        active
                          ? 'bg-[#E6F6FA] border-[#008FA8]/40 shadow-2xs'
                          : 'bg-white border-[#E2E8F0] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#0F172A] truncate">
                          {item.participation.circleNameSnapshot}
                        </span>
                        <span className="text-[10px] font-mono font-bold text-[#008FA8] shrink-0">
                          {item.participation.circleId}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate mt-0.5">
                        {item.participation.departemen}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="text-[11px] font-semibold text-[#475569]">
                          {stepsDone}/8 Step
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* RIGHT: Selected Circle Details, Files & Review Panel */}
            {selectedCircle && (
              <div className="space-y-5 min-w-0">
                {/* Circle Summary Card */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono font-bold text-[#008FA8]">
                        {selectedCircle.participation.circleId} · {selectedCircle.participation.participationId}
                      </div>
                      <h1 className="text-xl sm:text-2xl font-bold text-[#0F172A] font-heading mt-0.5">
                        {selectedCircle.participation.circleNameSnapshot}
                      </h1>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {selectedCircle.participation.divisi} · {selectedCircle.participation.subDivisi} ·{' '}
                        <strong>{selectedCircle.participation.departemen}</strong>
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-3 py-1 text-xs font-bold ${
                        getStatusBadge(selectedCircle).cls
                      }`}
                    >
                      {getStatusBadge(selectedCircle).label}
                    </span>
                  </div>

                  {/* Team Info Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-[#F1F5F9] text-xs">
                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                      <div className="text-[10px] font-bold uppercase text-[#64748B]">Circle Leader</div>
                      <div className="font-bold text-[#0F172A] mt-0.5">
                        {selectedCircle.leaderEmployee?.namaLengkap || selectedCircle.participation.leaderEmployeeId}
                      </div>
                      <div className="text-[11px] text-[#64748B] font-mono">
                        NIP: {selectedCircle.leaderEmployee?.nip || '-'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                      <div className="text-[10px] font-bold uppercase text-[#64748B]">Facilitator</div>
                      <div className="font-bold text-[#0F172A] mt-0.5">
                        {selectedCircle.facilitatorEmployee?.namaLengkap ||
                          selectedCircle.participation.facilitatorEmployeeId ||
                          '-'}
                      </div>
                      <div className="text-[11px] text-[#64748B] font-mono">
                        NIP: {selectedCircle.facilitatorEmployee?.nip || '-'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3">
                      <div className="text-[10px] font-bold uppercase text-[#64748B] flex items-center gap-1">
                        <Users className="h-3 w-3" />
                        <span>Total Personel Tim</span>
                      </div>
                      <div className="font-bold text-[#0F172A] mt-0.5">
                        {selectedCircle.members.length} orang
                      </div>
                      <div className="text-[11px] text-[#64748B] truncate">
                        {selectedCircle.members.map(m => m.employee.namaPanggilan || m.employee.namaLengkap).join(', ')}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Risalah 8-Step Uploaded PDF/PPT Grid */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[#0F172A]">
                        Dokumen Risalah 8-Step (PDF / PPT)
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        Klik <strong>Preview</strong> untuk melihat langsung dokumen yang diunggah Circle di Google Drive.
                      </p>
                    </div>
                    <span className="rounded-full bg-[#E0F2FE] px-3 py-1 text-xs font-bold text-[#008FA8]">
                      {countUploadedSteps(selectedCircle.files)}/8 Step Terisi
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {[1, 2, 3, 4, 5, 6, 7, 8].map(stepNum => {
                      const stepFiles = selectedCircle.files.filter(f => Number(f.step || 1) === stepNum);
                      const latest = stepFiles.length > 0 ? stepFiles[stepFiles.length - 1] : null;
                      const fileId = latest ? String(latest.driveFileId || latest.fileId || '') : '';
                      const viewUrl = latest ? String(latest.driveViewUrl || latest.viewUrl || '') : '';

                      return (
                        <div
                          key={stepNum}
                          className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 ${
                            latest
                              ? 'border-emerald-200 bg-emerald-50/30'
                              : 'border-[#E2E8F0] bg-[#F8FAFC]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`h-6 w-6 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                                latest ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {stepNum}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-bold text-[#0F172A]">{STEP_TITLES[stepNum]}</div>
                              {latest ? (
                                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#334155]">
                                  {isPptFile(latest.fileName, latest.mimeType) ? (
                                    <Presentation className="h-3.5 w-3.5 text-orange-600 shrink-0" />
                                  ) : (
                                    <FileText className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                                  )}
                                  <span className="truncate font-medium">{latest.fileName}</span>
                                </div>
                              ) : (
                                <div className="mt-1 text-[11px] text-[#94A3B8]">Belum ada file diunggah</div>
                              )}
                            </div>
                          </div>

                          {latest && (
                            <div className="flex items-center justify-end gap-2 pt-1 border-t border-emerald-100">
                              {fileId && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewFile({
                                      fileId,
                                      fileName: latest.fileName,
                                      viewUrl,
                                      step: stepNum
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#334155] hover:bg-[#F1F5F9]"
                                >
                                  <Eye className="h-3 w-3" />
                                  <span>Preview</span>
                                </button>
                              )}
                              {viewUrl && (
                                <a
                                  href={viewUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#F0F9FF] border border-[#BAE6FD] px-2.5 py-1 text-[11px] font-semibold text-[#008FA8] hover:bg-[#E0F2FE]"
                                >
                                  <span>Buka Drive</span>
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Review / Approval Action Card */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
                  <div className="flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-[#008FA8]" />
                    <h2 className="text-base font-bold text-[#0F172A]">
                      {role === 'DEPT_HEAD' ? 'Keputusan Approval Department Head' : 'Berikan Review & Feedback Facilitator'}
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#475569] mb-1">
                        Step Terkait
                      </label>
                      <select
                        value={stepScope}
                        onChange={e => setStepScope(e.target.value)}
                        className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#008FA8] focus:outline-hidden"
                      >
                        <option value="Risalah 8-Step">Semua Step (Risalah 8-Step)</option>
                        {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
                          <option key={n} value={`Step ${n} - ${STEP_TITLES[n]}`}>
                            Step {n} — {STEP_TITLES[n]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#475569] mb-1">
                        Catatan Evaluasi / Arahan untuk Circle
                      </label>
                      <textarea
                        rows={2}
                        value={comment}
                        onChange={e => setComment(e.target.value)}
                        placeholder="Tuliskan catatan perbaikan atau apresiasi untuk tim Circle..."
                        className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#008FA8] focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleDecision('PERLU_REVISI')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 px-4 py-2 text-xs font-bold disabled:opacity-50"
                    >
                      <Clock className="h-3.5 w-3.5" />
                      <span>Perlu Revisi</span>
                    </button>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void handleDecision(role === 'DEPT_HEAD' ? 'APPROVED' : 'LULUS_REVIEW')
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2 text-xs font-bold disabled:opacity-50 shadow-xs"
                    >
                      {submitting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {role === 'DEPT_HEAD' ? 'Approve (Setujui Circle)' : 'Lulus Review Facilitator'}
                      </span>
                    </button>
                  </div>

                  {/* Review History */}
                  {selectedCircle.reviews.length > 0 && (
                    <div className="pt-4 border-t border-[#F1F5F9] space-y-2">
                      <div className="text-xs font-bold text-[#475569]">
                        Riwayat Review & Approval ({selectedCircle.reviews.length})
                      </div>
                      <div className="space-y-2">
                        {[...selectedCircle.reviews].reverse().map(rev => (
                          <div
                            key={rev.recordId}
                            className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs flex flex-col gap-1"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[#0F172A]">{rev.actorName}</span>
                                <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                                  {rev.actorRole}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    rev.decision === 'APPROVED' || rev.decision === 'LULUS_REVIEW'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {rev.decision}
                                </span>
                              </div>
                              <span className="text-[11px] text-[#64748B]">
                                {rev.timestamp ? new Date(rev.timestamp).toLocaleString('id-ID') : ''}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#008FA8] font-medium">{rev.versionId}</div>
                            {rev.comment && <p className="text-[#334155] leading-relaxed">{rev.comment}</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Inline Drive Preview Modal */}
      {previewFile && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4"
          onClick={() => setPreviewFile(null)}
        >
          <div
            className="w-full max-w-5xl h-[85vh] rounded-2xl bg-white shadow-2xl overflow-hidden flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
              <div className="text-sm font-bold text-slate-900 truncate">
                Step {previewFile.step} · {previewFile.fileName}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewFile.viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#008FA8] hover:bg-slate-50"
                >
                  <span>Tab Baru</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <iframe
              title={previewFile.fileName}
              src={`https://drive.google.com/file/d/${previewFile.fileId}/preview`}
              className="flex-1 w-full border-0 bg-slate-100"
              allow="autoplay"
            />
          </div>
        </div>
      )}
    </div>
  );
};
