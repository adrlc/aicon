import React from 'react';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Edit3,
  FileText,
  Flag,
  KeyRound,
  MessageSquare,
  Play,
  Users,
  Zap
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
  completedStepsCount?: number;
  mockConfig: WorkspaceMockConfig;
  onNavigateTab: (tab: CircleTabKey) => void;
  onShowPrototypeNotice?: (message: string) => void;
}

const formatRegDate = (iso?: string): string => {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return iso;
  }
};

const getStatusBadgeStyle = (status: string) => {
  if (['APPROVED', 'ACTIVE', 'COMPLETED'].includes(status)) {
    return { label: status === 'APPROVED' ? 'Disetujui' : 'Aktif', classes: 'bg-[#E6F8EE] text-[#16A36A]' };
  }
  if (['REVISION_REQUIRED', 'OVERDUE'].includes(status)) {
    return { label: 'Perlu Revisi', classes: 'bg-[#F2E8FC] text-[#541A83]' };
  }
  if (['IN_PROGRESS', 'SUBMITTED'].includes(status)) {
    return { label: status === 'SUBMITTED' ? 'Terkirim' : 'Berjalan', classes: 'bg-[#F2E8FC] text-[#7626A8]' };
  }
  if (['UNDER_REVIEW'].includes(status)) {
    return { label: 'Dalam Review', classes: 'bg-[#FEF6E6] text-[#B87A0B]' };
  }
  return { label: 'Draft', classes: 'bg-[#F8F5FC] text-[#746A80]' };
};

export const OverviewTab: React.FC<OverviewTabProps> = ({
  participation,
  memberCount,
  project,
  completedStepsCount = 0,
  mockConfig,
  onNavigateTab,
  onShowPrototypeNotice,
}) => {
  const isRevisionRequired = mockConfig.state === 'REVISION_REQUIRED';
  const clampedCompleted = Math.max(0, Math.min(8, completedStepsCount));
  const progressPercent = Math.round((clampedCompleted / 8) * 100);
  const currentStepNum = clampedCompleted;
  const risalahStatus = getStatusBadgeStyle(
    clampedCompleted === 0 && mockConfig.risalahStatus === 'IN_PROGRESS'
      ? 'DRAFT'
      : mockConfig.risalahStatus
  );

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

  const timelineItems =
    mockConfig.timelines.length > 0
      ? mockConfig.timelines
      : [
          { id: 't1', date: formatRegDate(participation.createdAt), title: 'Pendaftaran Circle & Registrasi Awal', status: 'COMPLETED' as const },
          { id: 't2', date: 'Tahap Berjalan', title: 'Penyusunan Risalah 8-Step', status: 'IN_PROGRESS' as const },
          { id: 't3', date: 'Tahap Berikutnya', title: 'Review & Revisi', status: 'UPCOMING' as const },
          { id: 't4', date: 'Tahap Akhir', title: 'Finalisasi & Penilaian', status: 'UPCOMING' as const }
        ];

  return (
    <div className="space-y-4 sm:space-y-5 text-[#211333]">
      {/* ROW 1: Welcome Purple Banner + Progress Risalah Card */}
      <section className="grid grid-cols-1 gap-4 sm:gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.85fr)]">
        {/* Welcome Banner */}
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#4D177B] via-[#5B1D8E] to-[#6E25A8] text-white p-6 sm:p-7 flex flex-col justify-between">
          {/* Soft ambient purple glow aura behind the 2 geometric shapes */}
          <div
            className="pointer-events-none absolute -right-8 top-1/2 -translate-y-1/2 h-56 w-56 rounded-full bg-[#C084FC]/30 blur-3xl"
            aria-hidden="true"
          />

          {/* Glowing Neon-Lavender Geometric Parallelograms */}
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 640 240"
            fill="none"
            preserveAspectRatio="xMaxYMid slice"
            aria-hidden="true"
          >
            <defs>
              <filter id="aicon-welcome-glow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Back glowing parallelogram */}
            <path
              d="M425 245L520 32H612L517 245Z"
              fill="#A34BE0"
              fillOpacity="0.16"
              stroke="#E9D5FF"
              strokeOpacity="0.72"
              strokeWidth="2.2"
              filter="url(#aicon-welcome-glow)"
            />

            {/* Front glowing parallelogram */}
            <path
              d="M510 245L582 92H654L582 245Z"
              fill="#C084FC"
              fillOpacity="0.18"
              stroke="#F3E8FF"
              strokeOpacity="0.85"
              strokeWidth="2.2"
              filter="url(#aicon-welcome-glow)"
            />
          </svg>

          <div className="relative z-10 max-w-xl">
            <div className="inline-flex items-center gap-2 text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-[0.15em] text-[#F2E8FC]/85 mb-2.5">
              <span className="h-[2px] w-5 rounded-full bg-white/80" aria-hidden="true" />
              <span>AICON 2027 · CIRCLE WORKSPACE</span>
            </div>

            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-white font-heading leading-tight">
              Selamat datang, tim {participation.circleNameSnapshot}
            </h1>

            <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-[#F2E8FC]/85 max-w-lg">
              {isRevisionRequired
                ? 'Terdapat catatan revisi pada Risalah Anda. Tinjau masukan reviewer dan perbarui dokumen agar siap untuk evaluasi AICON 2027.'
                : 'Kelola progres Circle, susun risalah 8-Step, dan lakukan review bersama tim hingga siap untuk evaluasi AICON 2027.'}
            </p>
          </div>

          <div className="relative z-10 mt-6">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white hover:bg-[#F8F5FC] text-[#211333] px-5 py-2.5 text-xs sm:text-sm font-semibold transition-colors min-h-[42px]"
            >
              <span>
                {isRevisionRequired ? 'Tinjau Catatan Revisi' : 'Lanjut ke Risalah 8-Step'}
              </span>
              <ArrowRight className="h-4 w-4 text-[#541A83]" />
            </button>
          </div>
        </div>

        {/* Progress Risalah Card */}
        <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#7626A8]" />
              <h2 className="text-base font-bold text-[#211333] font-heading">Progress Risalah</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('risalah')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#7626A8] hover:text-[#541A83] transition-colors"
            >
              <span>Lihat Detail</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-5 flex items-center gap-5">
            {/* Circular Purple Donut Indicator */}
            <div
              className="relative flex h-[88px] w-[88px] shrink-0 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#7626A8 ${progressPercent}%, #EFEBF5 ${progressPercent}% 100%)`
              }}
            >
              <div className="flex h-[70px] w-[70px] items-center justify-center rounded-full bg-white">
                <span className="text-xl font-bold tracking-tight text-[#211333]">
                  {progressPercent}%
                </span>
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-[#211333]">
                {clampedCompleted === 0
                  ? '0 dari 8 langkah selesai'
                  : `${clampedCompleted} dari 8 langkah selesai`}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#746A80]">
                {clampedCompleted === 0
                  ? 'Belum ada dokumen Risalah yang diunggah. Mulai dari Step 1 – Menentukan Tema.'
                  : 'Lanjutkan penyusunan dan unggah dokumen Risalah 8-Step secara berkala.'}
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#EFEBF5]">
                <div
                  className="h-full rounded-full bg-[#7626A8] transition-all"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>
        </section>
      </section>

      {/* ROW 2: Ringkasan Circle + Akses Cepat */}
      <section className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.85fr)]">
        {/* Ringkasan Circle */}
        <div className="rounded-2xl border border-[#E8E0EF] bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#EFEBF5]">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#211333] font-heading">Ringkasan Circle</h2>
                <p className="text-xs text-[#746A80]">Informasi utama tim circle Anda.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('profile')}
              className="rounded-lg p-1.5 text-[#746A80] hover:bg-[#F2E8FC] hover:text-[#541A83] transition-colors"
              title="Edit Circle Profile"
              aria-label="Edit Circle Profile"
            >
              <Edit3 className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
            {/* Nama Circle */}
            <div className="pb-3 border-b border-[#F3EFF8]">
              <p className="text-[11px] font-medium text-[#746A80]">Nama Circle</p>
              <p className="mt-0.5 text-sm font-bold text-[#211333] truncate">
                {participation.circleNameSnapshot}
              </p>
            </div>

            {/* Jumlah Anggota */}
            <div className="pb-3 border-b border-[#F3EFF8] flex items-start gap-2.5">
              <Users className="h-4 w-4 text-[#7626A8] mt-1 shrink-0" />
              <div>
                <p className="text-[11px] font-medium text-[#746A80]">Jumlah Anggota</p>
                <p className="mt-0.5 text-sm font-bold text-[#211333]">
                  {memberCount} anggota
                </p>
              </div>
            </div>

            {/* Tema */}
            <div className="pb-3 border-b border-[#F3EFF8]">
              <p className="text-[11px] font-medium text-[#746A80]">Tema</p>
              <p className="mt-0.5 text-sm font-bold text-[#211333] truncate">
                {project?.theme || project?.title || 'Belum ditentukan'}
              </p>
            </div>

            {/* Tanggal Registrasi */}
            <div className="pb-3 border-b border-[#F3EFF8] flex items-start gap-2.5">
              <CalendarDays className="h-4 w-4 text-[#7626A8] mt-1 shrink-0" />
              <div>
                <p className="text-[11px] font-medium text-[#746A80]">Tanggal Registrasi</p>
                <p className="mt-0.5 text-sm font-bold text-[#211333]">
                  {formatRegDate(participation.createdAt)}
                </p>
              </div>
            </div>

            {/* Status Dokumen */}
            <div>
              <p className="text-[11px] font-medium text-[#746A80]">Status Dokumen</p>
              <span
                className={`mt-1.5 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${risalahStatus.classes}`}
              >
                {risalahStatus.label}
              </span>
            </div>

            {/* Tahap Saat Ini */}
            <div className="flex items-start gap-2.5">
              <Flag className="h-4 w-4 text-[#7626A8] mt-1 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#746A80]">Tahap Saat Ini</p>
                <p className="mt-0.5 text-xs sm:text-sm font-bold text-[#211333] truncate">
                  {project?.stepName || `Langkah ${currentStepNum || 1} – Menentukan Tema`}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Akses Cepat */}
        <div className="rounded-2xl border border-[#E8E0EF] bg-white p-5 sm:p-6">
          <div className="flex items-center gap-3 pb-4 border-b border-[#EFEBF5]">
            <div className="h-10 w-10 rounded-xl bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#211333] font-heading">Akses Cepat</h2>
              <p className="text-xs text-[#746A80]">Menu untuk mengelola circle dengan lebih efisien.</p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => onNavigateTab('members')}
              className="group flex w-full items-center gap-3 rounded-xl border border-[#E8E0EF] bg-[#FAF8FC] hover:border-[#A34BE0] hover:bg-[#F8F2FD] p-3.5 text-left transition-colors"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F2E8FC] text-[#541A83]">
                <Users className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-[#211333]">Kelola Anggota</span>
                <span className="block text-xs text-[#746A80]">Atur data anggota dan peran dalam circle</span>
              </span>
              <ChevronRight className="h-4 w-4 text-[#9B90A8] group-hover:text-[#541A83]" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('risalah')}
              className="group flex w-full items-center gap-3 rounded-xl border border-[#E8E0EF] bg-[#FAF8FC] hover:border-[#A34BE0] hover:bg-[#F8F2FD] p-3.5 text-left transition-colors"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F2E8FC] text-[#541A83]">
                <FileText className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-[#211333]">Risalah 8-Step</span>
                <span className="block text-xs text-[#746A80]">Susun dan lengkapi dokumen per langkah</span>
              </span>
              <ChevronRight className="h-4 w-4 text-[#9B90A8] group-hover:text-[#541A83]" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('feedback')}
              className="group flex w-full items-center gap-3 rounded-xl border border-[#E8E0EF] bg-[#FAF8FC] hover:border-[#A34BE0] hover:bg-[#F8F2FD] p-3.5 text-left transition-colors"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F2E8FC] text-[#541A83]">
                <MessageSquare className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-[#211333]">Review & Feedback</span>
                <span className="block text-xs text-[#746A80]">Lihat hasil evaluasi dan catatan perbaikan</span>
              </span>
              <ChevronRight className="h-4 w-4 text-[#9B90A8] group-hover:text-[#541A83]" />
            </button>
          </div>
        </div>
      </section>

      {/* ROW 3: Timeline Program */}
      <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-[#EFEBF5]">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#211333] font-heading">Timeline Program</h2>
              <p className="text-xs text-[#746A80]">Rangkaian kegiatan utama Circle AICON 2027 hingga evaluasi akhir.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('risalah')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#7626A8] hover:text-[#541A83] self-start sm:self-auto"
          >
            <span>Lihat Selengkapnya</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {timelineItems.map((item, idx) => {
            const isCompleted = item.status === 'COMPLETED';
            const isActive = item.status === 'OVERDUE' || (!isCompleted && idx === 1);
            return (
              <article
                key={item.id}
                className={`flex min-h-[126px] flex-col justify-between rounded-xl border p-4 transition-colors ${
                  isCompleted
                    ? 'border-[#D5BBEF] bg-[#F8F2FD]'
                    : 'border-[#E8E0EF] bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#746A80]">{item.date}</span>
                    {isCompleted && (
                      <span className="h-5 w-5 rounded-full bg-[#A34BE0] text-white flex items-center justify-center">
                        <ChevronRight className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 text-sm font-bold leading-snug text-[#211333]">
                    {item.title}
                  </h3>
                </div>

                <div className="mt-3">
                  {isCompleted ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#E6F8EE] px-2.5 py-1 text-[11px] font-semibold text-[#16A36A]">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>Selesai</span>
                    </span>
                  ) : isActive ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F2E8FC] px-2.5 py-1 text-[11px] font-semibold text-[#541A83]">
                      <Play className="h-3 w-3 fill-current" />
                      <span>Berjalan</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F2F9] px-2.5 py-1 text-[11px] font-semibold text-[#746A80]">
                      <Clock3 className="h-3 w-3" />
                      <span>Menunggu</span>
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default OverviewTab;
