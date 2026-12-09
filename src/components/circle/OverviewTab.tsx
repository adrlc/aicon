import React, { useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  CalendarDays,
  ChevronRight,
  FileText,
  Flag,
  Layers,
  Tag,
  Target,
  Trophy,
  Users,
  X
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

const STEP_TITLES: Record<number, string> = {
  1: 'Menentukan Tema',
  2: 'Analisa Kondisi yang Ada',
  3: 'Menetapkan Target',
  4: 'Analisa Sebab Akibat',
  5: 'Rencana Penanggulangan',
  6: 'Penanggulangan',
  7: 'Evaluasi Hasil',
  8: 'Standarisasi & Rencana Berikutnya'
};

const formatRegDate = (iso?: string): string => {
  if (!iso) return 'Terdaftar';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Terdaftar';
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return 'Terdaftar';
  }
};

export const OverviewTab: React.FC<OverviewTabProps> = ({
  participation,
  memberCount,
  project,
  completedStepsCount = 0,
  mockConfig,
  onNavigateTab,
}) => {
  const [guideOpen, setGuideOpen] = useState(false);

  const clampedCompleted = Math.max(0, Math.min(8, completedStepsCount));
  const nextStepNum = Math.min(8, clampedCompleted + 1);
  const nextStepLabel =
    clampedCompleted >= 8
      ? 'Semua Step Selesai – Lihat Review & Feedback'
      : `Step ${nextStepNum} - ${STEP_TITLES[nextStepNum]}`;

  const isRevisionRequired = mockConfig.state === 'REVISION_REQUIRED';

  const timelineStages = [
    {
      id: 'reg',
      title: 'Registrasi Circle',
      desc: formatRegDate(participation.createdAt),
      icon: CalendarCheck,
      done: true,
      active: false,
      target: 'profile' as CircleTabKey
    },
    {
      id: 'risalah',
      title: 'Risalah 8-Step',
      desc: `${clampedCompleted}/8 Step diunggah`,
      icon: Layers,
      done: clampedCompleted >= 8,
      active: clampedCompleted < 8,
      target: 'risalah' as CircleTabKey
    },
    {
      id: 'pendampingan',
      title: 'Pendampingan',
      desc: isRevisionRequired ? 'Perlu Revisi' : 'Review & Feedback',
      icon: Users,
      done: mockConfig.risalahStatus === 'APPROVED',
      active: isRevisionRequired || clampedCompleted >= 8,
      target: 'feedback' as CircleTabKey
    },
    {
      id: 'penyisihan',
      title: 'Penyisihan',
      desc: 'Evaluasi Juri',
      icon: Flag,
      done: false,
      active: false,
      target: 'risalah' as CircleTabKey
    },
    {
      id: 'final',
      title: 'Final',
      desc: 'Konvensi AICON 2027',
      icon: Trophy,
      done: false,
      active: false,
      target: 'risalah' as CircleTabKey
    }
  ];

  return (
    <div className="space-y-4 sm:space-y-5 text-[#211333]">
      {/* ROW 1: Full-Width Welcome Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#4D177B] via-[#5B1D8E] to-[#7626A8] text-white p-6 sm:p-8 shadow-md shadow-[#4B1A74]/15">
        {/* Soft ambient purple glow */}
        <div
          className="pointer-events-none absolute -right-8 top-1/2 -translate-y-1/2 h-60 w-60 rounded-full bg-[#C084FC]/30 blur-3xl"
          aria-hidden="true"
        />

        {/* Glowing Neon-Lavender Geometric Parallelograms */}
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 800 240"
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
          <path
            d="M545 245L645 26H742L642 245Z"
            fill="#A34BE0"
            fillOpacity="0.16"
            stroke="#E9D5FF"
            strokeOpacity="0.72"
            strokeWidth="2.2"
            filter="url(#aicon-welcome-glow)"
          />
          <path
            d="M640 245L718 86H796L718 245Z"
            fill="#C084FC"
            fillOpacity="0.18"
            stroke="#F3E8FF"
            strokeOpacity="0.88"
            strokeWidth="2.2"
            filter="url(#aicon-welcome-glow)"
          />
        </svg>

        <div className="relative z-10 max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-2.5 text-[10.5px] sm:text-[11px] font-bold uppercase tracking-[0.16em] text-[#F2E8FC]/90">
            <span className="h-[2px] w-6 rounded-full bg-white/85" aria-hidden="true" />
            <span>AICON 2027 • CIRCLE WORKSPACE</span>
          </div>

          <h1 className="text-2xl sm:text-[32px] font-extrabold tracking-tight text-white font-heading leading-tight">
            Selamat datang, tim {participation.circleNameSnapshot}
          </h1>

          <p className="text-xs sm:text-sm leading-relaxed text-[#F2E8FC]/90 max-w-xl">
            Kelola progres Circle, susun risalah 8-Step, dan lakukan review bersama tim hingga
            siap untuk evaluasi AICON 2027.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => onNavigateTab('profile')}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white hover:bg-[#F8F5FC] text-[#211333] px-5 py-2.5 text-xs sm:text-sm font-bold transition-colors shadow-xs"
            >
              <span>Lengkapi Profil Circle</span>
              <ArrowRight className="h-4 w-4 text-[#541A83]" />
            </button>

            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/45 bg-white/10 hover:bg-white/20 text-white px-5 py-2.5 text-xs sm:text-sm font-bold transition-colors"
            >
              <span>Panduan AICON</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {/* ROW 2: Progres Risalah (Left) + Ringkasan Circle (Right) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-stretch">
        {/* Progres Risalah Card */}
        <div className="rounded-2xl border border-[#E8E0EF] bg-white p-5 sm:p-6 shadow-2xs flex flex-col justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[#F2E8FC] text-[#7626A8] flex items-center justify-center shrink-0">
              <Layers className="h-4 w-4" />
            </div>
            <h2 className="text-base font-extrabold text-[#211333] font-heading">
              Progres Risalah
            </h2>
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-[26px] font-extrabold text-[#211333] tabular-nums leading-none">
                {clampedCompleted}/8
              </span>
              <span className="text-sm font-medium text-[#4B4256]">langkah selesai</span>
            </div>

            {/* 8-Segment Pill Bar */}
            <div className="grid grid-cols-8 gap-1.5" aria-label={`Progres ${clampedCompleted} dari 8 langkah`}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map(stepNum => {
                const filled = stepNum <= clampedCompleted;
                return (
                  <div
                    key={stepNum}
                    className={`h-2.5 rounded-full transition-colors ${
                      filled ? 'bg-[#7626A8]' : 'bg-[#EFE5FB]'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-medium text-[#746A80]">Langkah berikutnya</p>
            <button
              type="button"
              onClick={() => onNavigateTab(clampedCompleted >= 8 ? 'feedback' : 'risalah')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#F2E8FC] hover:bg-[#E7D3FA] text-[#211333] px-4 py-2.5 text-xs sm:text-sm font-bold transition-colors"
            >
              <span className="truncate">{nextStepLabel}</span>
              <ArrowRight className="h-4 w-4 text-[#541A83] shrink-0" />
            </button>
          </div>
        </div>

        {/* Ringkasan Circle Card */}
        <div className="rounded-2xl border border-[#E8E0EF] bg-white p-5 sm:p-6 shadow-2xs flex flex-col justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[#F2E8FC] text-[#7626A8] flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" />
            </div>
            <h2 className="text-base font-extrabold text-[#211333] font-heading">
              Ringkasan Circle
            </h2>
          </div>

          <div className="space-y-3.5 text-xs sm:text-sm">
            <div className="grid grid-cols-[135px_12px_minmax(0,1fr)] items-center gap-1">
              <span className="inline-flex items-center gap-2 font-medium text-[#4B4256]">
                <Tag className="h-4 w-4 text-[#7626A8] shrink-0" />
                <span>Nama Circle</span>
              </span>
              <span className="text-[#746A80] font-semibold">:</span>
              <span className="font-extrabold text-[#211333] truncate">
                {participation.circleNameSnapshot}
              </span>
            </div>

            <div className="grid grid-cols-[135px_12px_minmax(0,1fr)] items-center gap-1">
              <span className="inline-flex items-center gap-2 font-medium text-[#4B4256]">
                <Users className="h-4 w-4 text-[#7626A8] shrink-0" />
                <span>Jumlah Anggota</span>
              </span>
              <span className="text-[#746A80] font-semibold">:</span>
              <span className="font-extrabold text-[#211333]">{memberCount}</span>
            </div>

            <div className="grid grid-cols-[135px_12px_minmax(0,1fr)] items-center gap-1">
              <span className="inline-flex items-center gap-2 font-medium text-[#4B4256]">
                <Target className="h-4 w-4 text-[#7626A8] shrink-0" />
                <span>Tema Perbaikan</span>
              </span>
              <span className="text-[#746A80] font-semibold">:</span>
              <span className="font-extrabold text-[#211333] truncate">
                {project?.theme || project?.title || 'Belum ditentukan'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ROW 3: Timeline Program (5 Stage Horizontal Pipeline) */}
      <section className="rounded-2xl border border-[#E8E0EF] bg-white p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-xl bg-[#F2E8FC] text-[#7626A8] flex items-center justify-center shrink-0">
            <CalendarDays className="h-4 w-4" />
          </div>
          <h2 className="text-base font-extrabold text-[#211333] font-heading">
            Timeline Program
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:items-stretch gap-2.5">
          {timelineStages.map((stage, idx) => {
            const Icon = stage.icon;
            return (
              <React.Fragment key={stage.id}>
                <button
                  type="button"
                  onClick={() => onNavigateTab(stage.target)}
                  className={`lg:flex-1 rounded-xl border p-3.5 sm:p-4 text-center flex flex-col items-center justify-center gap-2 transition-all hover:border-[#A34BE0] hover:bg-[#FAF5FF] ${
                    stage.done
                      ? 'border-[#DFC7F7] bg-[#FAF5FF]'
                      : stage.active
                      ? 'border-[#7626A8]/45 bg-white shadow-2xs'
                      : 'border-[#E8E0EF] bg-white'
                  }`}
                >
                  <div
                    className={`h-9 w-9 rounded-xl flex items-center justify-center ${
                      stage.done || stage.active
                        ? 'bg-[#F2E8FC] text-[#541A83]'
                        : 'bg-[#F8F5FC] text-[#7626A8]'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-xs sm:text-[13px] font-extrabold text-[#211333] leading-snug">
                      {stage.title}
                    </div>
                    <div className="text-[11px] text-[#746A80] leading-tight">{stage.desc}</div>
                  </div>
                </button>

                {idx < timelineStages.length - 1 && (
                  <div
                    aria-hidden="true"
                    className="hidden lg:flex items-center justify-center text-[#746A80] shrink-0"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </section>

      {/* Panduan AICON Quick Modal */}
      {guideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#211333]/65 backdrop-blur-xs p-4"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#E8E0EF] bg-white p-6 shadow-2xl space-y-4"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#F2EBF8]">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-[#F2E8FC] text-[#7626A8] flex items-center justify-center">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#211333]">Panduan AICON 2027</h3>
                  <p className="text-xs text-[#746A80]">Alur kerja Circle Workspace (8-Step QCC)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="p-1.5 rounded-lg text-[#746A80] hover:bg-[#F2E8FC] hover:text-[#541A83]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs text-[#4B4256] list-decimal pl-5 leading-relaxed">
              <li>
                <strong className="text-[#211333]">Lengkapi Profil & Anggota Circle:</strong> Pastikan
                data organisasi, Circle Leader, Fasilitator, Department Head, dan anggota tim sudah
                benar.
              </li>
              <li>
                <strong className="text-[#211333]">Unggah Risalah Step 1 – 8:</strong> Upload dokumen
                format PDF atau PPT (maksimal 10 MB per file) pada menu{' '}
                <strong>Risalah 8-Step</strong>.
              </li>
              <li>
                <strong className="text-[#211333]">Review & Revisi:</strong> Pantau catatan dari
                Fasilitator, Department Head, dan Komite QCC di menu{' '}
                <strong>Review & Feedback</strong>, lalu unggah perbaikan jika diminta.
              </li>
            </ol>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="rounded-xl border border-[#E8E0EF] px-4 py-2 text-xs font-bold text-[#4B4256] hover:bg-[#F8F5FC]"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  setGuideOpen(false);
                  onNavigateTab('risalah');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#7626A8] hover:bg-[#5E1D87] text-white px-4 py-2 text-xs font-bold"
              >
                <span>Buka Risalah 8-Step</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OverviewTab;
