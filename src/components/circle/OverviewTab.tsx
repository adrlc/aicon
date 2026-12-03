import React from 'react';
import {
  ArrowRight,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  ClipboardList,
  FileText,
  Flag,
  Info,
  UsersRound,
  UserRound,
  Building2,
  Clock3,
  ShieldCheck,
} from 'lucide-react';
import { CircleParticipation, Employee, ProjectData } from '../../types/circle';
import { CircleTabKey } from './CircleSidebar';
import { WorkspaceMockConfig } from '../../data/mockCircleWorkspace';

interface OverviewTabProps {
  participation: CircleParticipation;
  leaderEmployee?: Employee;
  facilitatorEmployee?: Employee;
  memberCount: number;
  project: ProjectData | null;
  mockConfig: WorkspaceMockConfig;
  onNavigateTab: (tab: CircleTabKey) => void;
  onShowPrototypeNotice?: (message: string) => void;
}

const statusMeta = (status: string) => {
  if (['APPROVED', 'ACTIVE', 'COMPLETED'].includes(status)) {
    return { label: status.replaceAll('_', ' '), classes: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' };
  }
  if (['REVISION_REQUIRED', 'OVERDUE'].includes(status)) {
    return { label: status.replaceAll('_', ' '), classes: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' };
  }
  if (['IN_PROGRESS', 'SUBMITTED'].includes(status)) {
    return { label: status.replaceAll('_', ' '), classes: 'bg-sky-50 text-sky-700 ring-sky-200', dot: 'bg-sky-500' };
  }
  if (['UNDER_REVIEW'].includes(status)) {
    return { label: status.replaceAll('_', ' '), classes: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500' };
  }
  return { label: status.replaceAll('_', ' '), classes: 'bg-slate-100 text-slate-600 ring-slate-200', dot: 'bg-slate-400' };
};

export const OverviewTab: React.FC<OverviewTabProps> = ({
  participation,
  leaderEmployee,
  facilitatorEmployee,
  memberCount,
  project,
  mockConfig,
  onNavigateTab,
  onShowPrototypeNotice,
}) => {
  const isRevisionRequired = mockConfig.state === 'REVISION_REQUIRED';
  const isEmptyProject = mockConfig.state === 'EMPTY_PROJECT';
  const currentStepNum = Math.max(0, Math.min(8, project?.currentStep ?? (isEmptyProject ? 0 : 3)));
  const progressPercent = Math.round((currentStepNum / 8) * 100);
  const risalahStatus = statusMeta(mockConfig.risalahStatus);
  const registrationStatus = statusMeta(mockConfig.registrationStatus);
  const latestFeedback = mockConfig.reviewFeedbacks.find(item => item.status === 'REVISION_REQUIRED') ?? mockConfig.reviewFeedbacks[0];

  const handlePrimaryAction = () => {
    if (isRevisionRequired) {
      onNavigateTab('feedback');
      return;
    }
    if (mockConfig.nextAction.isImplemented) {
      onNavigateTab(mockConfig.nextAction.targetTab);
      return;
    }
    onShowPrototypeNotice?.('Tujuan tindakan ini belum tersedia pada versi prototype.');
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6 text-slate-900">
      {/* Page introduction */}
      <section className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#07849B]">Circle Workspace</p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Selamat datang, tim {participation.circleNameSnapshot}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Pantau progres Circle, lanjutkan penyusunan Risalah, dan lihat hal yang perlu ditindaklanjuti dari satu tempat.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600">
            <span className="h-2 w-2 rounded-full bg-[#07849B]" /> {mockConfig.activeCycle}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
            <Info className="h-3.5 w-3.5" /> Data prototype
          </span>
        </div>
      </section>

      {/* Main action + progress */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.85fr)]">
        <div className={`relative overflow-hidden rounded-2xl p-5 text-white shadow-sm sm:p-7 ${isRevisionRequired ? 'bg-[#533817]' : 'bg-[#142B3A]'}`}>
          <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full border-[28px] border-white/[0.045]" />
          <div className="pointer-events-none absolute -right-2 -bottom-24 h-48 w-48 rounded-full border-[24px] border-white/[0.045]" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90">
                {isRevisionRequired ? <AlertTriangle className="h-3.5 w-3.5" /> : <Flag className="h-3.5 w-3.5" />}
                {isRevisionRequired ? 'Perlu ditindaklanjuti' : 'Tindakan berikutnya'}
              </div>
              <h2 className="mt-4 text-xl font-bold leading-snug tracking-tight sm:text-2xl">
                {isRevisionRequired ? 'Tinjau catatan revisi Risalah' : mockConfig.nextAction.title}
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/75">
                {isRevisionRequired && latestFeedback
                  ? `Ada catatan dari ${latestFeedback.reviewerRole} pada ${latestFeedback.relatedStep}. Buka feedback untuk memahami perbaikan yang diminta.`
                  : mockConfig.nextAction.description}
              </p>
              {isRevisionRequired && latestFeedback && (
                <div className="mt-4 max-w-2xl rounded-xl border border-amber-200/20 bg-black/10 p-3.5 text-sm leading-6 text-amber-50">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-amber-200">Ringkasan feedback</p>
                  <p className="mt-1">{latestFeedback.message}</p>
                </div>
              )}
            </div>
            <div className="relative shrink-0 self-start rounded-2xl border border-white/10 bg-white/10 p-3.5">
              {isRevisionRequired ? <ClipboardList className="h-7 w-7 text-amber-200" /> : <FileText className="h-7 w-7 text-cyan-200" />}
            </div>
          </div>
          <div className="relative mt-6 flex flex-col gap-3 border-t border-white/15 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-white/60">{isRevisionRequired ? 'Selesaikan catatan sebelum mengirimkan kembali.' : 'Lanjutkan pekerjaan dari langkah yang sedang aktif.'}</p>
            <button type="button" onClick={handlePrimaryAction} className="inline-flex items-center justify-between gap-5 rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-900 transition hover:bg-cyan-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900">
              <span>{isRevisionRequired ? 'Buka Review & Feedback' : mockConfig.nextAction.actionLabel}</span><ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_3px_18px_rgba(15,23,42,0.025)] sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-slate-900">Progres Risalah</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">Ringkasan posisi pengerjaan 8 langkah</p>
            </div>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ring-inset ${risalahStatus.classes}`}><span className={`h-1.5 w-1.5 rounded-full ${risalahStatus.dot}`} />{risalahStatus.label}</span>
          </div>
          <div className="mt-6 flex items-center gap-5">
            <div className="relative flex h-[92px] w-[92px] shrink-0 items-center justify-center rounded-full" style={{ background: `conic-gradient(#07849B ${progressPercent}%, #E9EEF2 ${progressPercent}% 100%)` }}>
              <div className="flex h-[76px] w-[76px] flex-col items-center justify-center rounded-full bg-white"><span className="text-2xl font-bold tracking-tight text-slate-950">{progressPercent}<span className="text-sm font-semibold text-slate-400">%</span></span></div>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900">{currentStepNum > 0 ? `Langkah ${currentStepNum} dari 8` : 'Belum dimulai'}</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">{isEmptyProject ? 'Mulai dari Langkah 1 untuk menyusun Risalah.' : 'Gunakan menu Risalah 8-Step untuk melanjutkan dan melengkapi data.'}</p>
              <button type="button" onClick={() => onNavigateTab('risalah')} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#087E94] hover:text-[#075D6E]">Buka Risalah <ChevronRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
          <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[#07849B] transition-all" style={{ width: `${progressPercent}%` }} /></div>
          <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-4 text-slate-400"><Info className="mt-0.5 h-3 w-3 shrink-0" />Persentase ini masih simulasi prototype, bukan perhitungan progres resmi.</p>
        </section>
      </section>

      {/* Status and quick access */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_3px_18px_rgba(15,23,42,0.025)] sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div><h2 className="text-base font-bold text-slate-900">Ringkasan Circle</h2><p className="mt-1 text-xs text-slate-500">Informasi utama dan status registrasi</p></div>
            <Building2 className="h-5 w-5 text-slate-400" />
          </div>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
              <p className="text-[11px] font-medium text-slate-500">Status registrasi</p>
              <span className={`mt-2 inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-bold ring-1 ring-inset ${registrationStatus.classes}`}>{registrationStatus.label}</span>
              <p className="mt-2 text-xs leading-5 text-slate-500">Perbarui profil dan informasi organisasi melalui menu Circle Profile.</p>
              <button type="button" onClick={() => onNavigateTab('profile')} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#087E94] hover:text-[#075D6E]">Buka profil <ArrowRight className="h-3.5 w-3.5" /></button>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4">
              <p className="text-[11px] font-medium text-slate-500">Susunan anggota</p>
              <div className="mt-2 flex items-baseline gap-2"><span className="text-2xl font-bold tracking-tight text-slate-900">{memberCount}</span><span className="text-xs text-slate-500">anggota termasuk Leader</span></div>
              <p className="mt-2 text-xs leading-5 text-slate-500">Lihat susunan tim dan kelola anggota Circle.</p>
              <button type="button" onClick={() => onNavigateTab('members')} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#087E94] hover:text-[#075D6E]">Kelola anggota <ArrowRight className="h-3.5 w-3.5" /></button>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
            <div className="flex min-w-0 items-start gap-2.5"><UserRound className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /><div className="min-w-0"><p className="text-[10px] font-medium text-slate-500">Circle Leader</p><p className="mt-1 truncate text-xs font-semibold text-slate-800">{leaderEmployee?.namaLengkap || 'Belum ditetapkan'}</p></div></div>
            <div className="flex min-w-0 items-start gap-2.5"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /><div className="min-w-0"><p className="text-[10px] font-medium text-slate-500">Facilitator</p><p className="mt-1 truncate text-xs font-semibold text-slate-800">{facilitatorEmployee?.namaLengkap || 'Belum ditetapkan'}</p></div></div>
            <div className="flex min-w-0 items-start gap-2.5"><UsersRound className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /><div className="min-w-0"><p className="text-[10px] font-medium text-slate-500">Total roster</p><p className="mt-1 text-xs font-semibold text-slate-800">{memberCount} orang</p></div></div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_3px_18px_rgba(15,23,42,0.025)] sm:p-6">
          <div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-bold text-slate-900">Akses cepat</h2><p className="mt-1 text-xs text-slate-500">Menu yang sering digunakan</p></div><CircleHelp className="h-5 w-5 text-slate-400" /></div>
          <div className="mt-4 space-y-2">
            <button type="button" onClick={() => onNavigateTab('risalah')} className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-cyan-200 hover:bg-cyan-50/50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-[#087E94]"><FileText className="h-5 w-5" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">Risalah 8-Step</span><span className="mt-0.5 block text-xs text-slate-500">Susun dan lengkapi dokumen QCC</span></span><ChevronRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#087E94]" />
            </button>
            <button type="button" onClick={() => onNavigateTab('members')} className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-cyan-200 hover:bg-cyan-50/50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600"><UsersRound className="h-5 w-5" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">Anggota Circle</span><span className="mt-0.5 block text-xs text-slate-500">Periksa dan kelola roster tim</span></span><ChevronRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#087E94]" />
            </button>
            <button type="button" onClick={() => onNavigateTab('feedback')} className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3.5 text-left transition hover:border-cyan-200 hover:bg-cyan-50/50">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700"><ClipboardList className="h-5 w-5" /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-800">Review & Feedback</span><span className="mt-0.5 block text-xs text-slate-500">Baca catatan dan tindak lanjut review</span></span><ChevronRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#087E94]" />
            </button>
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_3px_18px_rgba(15,23,42,0.025)] sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600"><CalendarDays className="h-5 w-5" /></span><div><h2 className="text-base font-bold text-slate-900">Timeline Program</h2><p className="mt-1 text-xs text-slate-500">Tahapan dan tanggal penting yang tercatat pada prototype</p></div></div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-slate-400"><Clock3 className="h-3.5 w-3.5" /> Data jadwal simulasi</span>
        </div>
        {mockConfig.timelines.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center"><CalendarDays className="mx-auto h-7 w-7 text-slate-300" /><p className="mt-2 text-sm font-semibold text-slate-700">Jadwal belum tersedia</p><p className="mt-1 text-xs text-slate-500">Tanggal penting akan ditampilkan setelah diumumkan oleh Komite AICON.</p></div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {mockConfig.timelines.map((item) => {
              const itemStatus = item.status === 'COMPLETED'
                ? { label: 'Selesai', color: 'text-emerald-700 bg-emerald-50 border-emerald-100', icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" /> }
                : item.status === 'OVERDUE'
                  ? { label: 'Perlu perhatian', color: 'text-amber-800 bg-amber-50 border-amber-100', icon: <AlertTriangle className="h-4 w-4 text-amber-600" /> }
                  : { label: 'Akan datang', color: 'text-sky-700 bg-sky-50 border-sky-100', icon: <Flag className="h-4 w-4 text-sky-600" /> };
              return (
                <article key={item.id} className="flex min-h-[138px] flex-col rounded-xl border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-2"><span className="text-[11px] font-semibold text-slate-500">{item.date}</span>{itemStatus.icon}</div>
                  <h3 className="mt-3 text-sm font-semibold leading-5 text-slate-800">{item.title}</h3>
                  {item.note && <p className="mt-1 text-xs leading-5 text-amber-800">{item.note}</p>}
                  <span className={`mt-auto inline-flex w-fit items-center rounded-full border px-2 py-1 text-[10px] font-semibold ${itemStatus.color}`}>{itemStatus.label}</span>
                </article>
              );
            })}
          </div>
        )}
        <p className="mt-4 flex items-start gap-1.5 border-t border-slate-100 pt-3 text-[10px] leading-4 text-slate-400"><Info className="mt-0.5 h-3 w-3 shrink-0" />Tanggal dan status yang tampil adalah data simulasi antarmuka, bukan jadwal resmi Komite.</p>
      </section>

      {/* Clear demo disclaimer, not a second large banner */}
      <p className="flex items-start gap-2 px-1 text-[11px] leading-5 text-slate-400"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />Perubahan profil dan anggota pada versi ini masih berada di sesi prototype dan belum tersimpan ke database. Data dapat kembali ke kondisi awal saat halaman dimuat ulang.</p>
    </div>
  );
};
