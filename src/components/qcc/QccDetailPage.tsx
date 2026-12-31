import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Calendar,
} from 'lucide-react';
import { CURRENT_EVENT } from '../../data/eventConfig';

interface QccDetailPageProps {
  onBackToOverview: () => void;
  onGoToSignup: () => void;
  onGoToCompare?: () => void;
}

export const QccDetailPage: React.FC<QccDetailPageProps> = ({
  onBackToOverview,
  onGoToSignup,
  onGoToCompare,
}) => {
  const steps = [
    { num: '01', title: 'KLASIFIKASI & PEMILIHAN TEMA' },
    { num: '02', title: 'ANALISA KONDISI YANG ADA' },
    { num: '03', title: 'PENENTUAN TARGET' },
    { num: '04', title: 'ANALISA SEBAB AKIBAT' },
    { num: '05', title: 'RENCANA PENANGGULANGAN' },
    { num: '06', title: 'PELAKSANAAN PENANGGULANGAN' },
    { num: '07', title: 'EVALUASI HASIL & DAMPAK' },
    { num: '08', title: 'STANDARDISASI' },
  ];

  const journeyStages = [
    { num: '01', title: 'Registrasi' },
    { num: '02', title: 'Pengumpulan Risalah' },
    { num: '03', title: 'Penyisihan' },
    { num: '04', title: 'Penjurian Final' },
    { num: '05', title: 'Konvensi & Penghargaan / Awarding' },
  ];

  const atAGlanceItems = [
    {
      label: 'Purpose',
      value: 'Improvement berkelanjutan pada area kerja.',
    },
    {
      label: 'Team Size',
      value: '3–12 orang, termasuk Circle Leader',
    },
    {
      label: 'Character',
      value: 'Bottom-up · Rutin · Berkelanjutan · Sukarela',
    },
    {
      label: 'Scope',
      value: 'Masalah spesifik di area/proses kerja.',
    },
    {
      label: 'Category',
      value: 'QCC Technical · QCC Non-Technical',
    },
  ];

  const roles = [
    {
      role: 'Anggota',
      level: 'Operator → Sub Seksi',
    },
    {
      role: 'Circle Leader',
      level: 'Level Sub Seksi',
    },
    {
      role: 'Facilitator',
      level: 'Minimal Level Seksi',
    },
  ];

  return (
    <div className="min-h-screen bg-white text-[#241B2B] pb-24 font-sans">
      {/* ─────────────────────────────────────────────────────────────
          TOP STICKY ACTION & BREADCRUMB BAR
      ───────────────────────────────────────────────────────────── */}
      <div className="border-b border-slate-200 bg-white/95 backdrop-blur-md sticky top-20 z-30">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToOverview}
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#32114E] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali ke Beranda AICON</span>
          </button>

          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider hidden sm:inline">
              {CURRENT_EVENT.edition}
            </span>
            <button
              type="button"
              onClick={onGoToSignup}
              className="rounded-full bg-[#8B3FC7] hover:bg-[#762EAA] text-white text-xs font-bold py-2 px-4 transition-colors"
            >
              Daftarkan Circle
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 space-y-16 sm:space-y-20">
        {/* ─────────────────────────────────────────────────────────────
            PROGRAM OVERVIEW
        ───────────────────────────────────────────────────────────── */}
        <section aria-labelledby="section-overview">
          <div className="border-b border-slate-200 pb-10">
            <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-[#4B1C75] mb-3">
              <span className="h-2 w-2 rounded-full bg-[#8B3FC7]" />
              <span>QCC · {CURRENT_EVENT.edition}</span>
            </div>

            <h1
              id="section-overview"
              className="text-3xl sm:text-5xl font-black text-[#241B2B] tracking-tight font-heading leading-tight"
            >
              Quality Control Circle
            </h1>

            <div className="mt-6 max-w-4xl text-slate-700 text-base sm:text-lg leading-relaxed">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Program Overview
              </h2>
              <p>
                Quality Control Circle (QCC) adalah kelompok kecil karyawan dari
                unit kerja yang sama yang secara sukarela bertemu secara
                berkala untuk mengidentifikasi, menganalisis, dan memecahkan
                masalah terkait pekerjaan guna meningkatkan mutu, efisiensi, dan
                produktivitas.
              </p>
            </div>
          </div>
        </section>

        {/* ─────────────────────────────────────────────────────────────
            AT A GLANCE
        ───────────────────────────────────────────────────────────── */}
        <section aria-labelledby="section-glance">
          <div className="mb-6">
            <h2
              id="section-glance"
              className="text-2xl sm:text-3xl font-black text-[#241B2B] tracking-tight font-heading"
            >
              At a Glance
            </h2>
          </div>

          <div className="border-t border-slate-200">
            <dl className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 border-b border-slate-200">
              {atAGlanceItems.map((item, idx) => (
                <div
                  key={item.label}
                  className={`py-4 sm:py-5 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 ${
                    idx % 2 === 0
                      ? 'md:border-r md:border-slate-200 md:pr-8'
                      : 'md:pl-8'
                  } ${idx >= 2 ? 'md:border-t md:border-slate-200' : ''}`}
                >
                  <dt className="w-44 shrink-0 text-xs font-bold uppercase tracking-wider text-slate-500">
                    {item.label}
                  </dt>
                  <dd className="text-sm sm:text-base font-semibold text-[#241B2B]">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* ─────────────────────────────────────────────────────────────
            WHO CAN JOIN
        ───────────────────────────────────────────────────────────── */}
        <section aria-labelledby="section-who">
          <div className="mb-6">
            <h2
              id="section-who"
              className="text-2xl sm:text-3xl font-black text-[#241B2B] tracking-tight font-heading"
            >
              Who Can Join
            </h2>
          </div>

          <div className="border-t border-b border-slate-200 divide-y divide-slate-200">
            {roles.map((r) => (
              <div
                key={r.role}
                className="py-4 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-6"
              >
                <div className="w-48 shrink-0">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                    Peran
                  </span>
                  <span className="text-base sm:text-lg font-bold text-[#241B2B]">
                    {r.role}
                  </span>
                </div>

                <div className="sm:text-right">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block sm:hidden">
                    Ketentuan Level
                  </span>
                  <span className="inline-block font-semibold text-sm sm:text-base text-[#32114E] bg-[#F1EAF8] px-3 py-1 rounded-md border border-[#DDC9EB]">
                    {r.level}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ─────────────────────────────────────────────────────────────
            8-STEP RISALAH
        ───────────────────────────────────────────────────────────── */}
        <section aria-labelledby="section-steps">
          <div className="mb-6">
            <h2
              id="section-steps"
              className="text-2xl sm:text-3xl font-black text-[#241B2B] tracking-tight font-heading"
            >
              8-Step Risalah
            </h2>
          </div>

          <div className="border-t border-slate-200">
            <ol className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 border-b border-slate-200">
              {steps.map((st, idx) => (
                <li
                  key={st.num}
                  className={`py-4 sm:py-5 flex items-baseline gap-4 ${
                    idx % 2 === 0
                      ? 'md:border-r md:border-slate-200 md:pr-8'
                      : 'md:pl-8'
                  } ${idx >= 2 ? 'md:border-t md:border-slate-200' : ''}`}
                >
                  <span className="font-mono text-sm font-bold text-[#4B1C75] shrink-0 w-8">
                    {st.num}
                  </span>
                  <span className="text-sm sm:text-base font-bold text-[#241B2B] tracking-tight">
                    {st.title}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ─────────────────────────────────────────────────────────────
            PARTICIPATION JOURNEY
        ───────────────────────────────────────────────────────────── */}
        <section aria-labelledby="section-journey">
          <div className="mb-6">
            <h2
              id="section-journey"
              className="text-2xl sm:text-3xl font-black text-[#241B2B] tracking-tight font-heading"
            >
              Participation Journey
            </h2>
          </div>

          {/* Desktop & Mobile linear sequence with preserved 01–05 numbers */}
          <div className="border-t border-b border-slate-200 py-6 sm:py-8">
            <ol className="grid grid-cols-1 sm:grid-cols-5 gap-6 sm:gap-4 relative">
              {journeyStages.map((stage, idx) => (
                <li key={stage.num} className="relative flex flex-col">
                  <div className="flex items-center gap-3 sm:block">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-100 text-[#4B1C75] font-mono text-xs font-bold border border-slate-300">
                      {stage.num}
                    </div>
                    {idx < journeyStages.length - 1 && (
                      <div className="hidden sm:block absolute top-4 left-10 right-0 h-px bg-slate-200 -z-0" />
                    )}
                    <div className="sm:mt-4">
                      <span className="text-sm sm:text-base font-bold text-[#241B2B]">
                        {stage.title}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ─────────────────────────────────────────────────────────────
            SUBMISSION, JUDGING, & SCHEDULE
        ───────────────────────────────────────────────────────────── */}
        <section aria-labelledby="section-submission-judging">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 border-t border-b border-slate-200 py-8">
            {/* SUBMISSION */}
            <div>
              <span className="text-xs font-bold tracking-wider uppercase text-[#4B1C75] block mb-1">
                Submission
              </span>
              <h3 className="text-lg font-bold text-[#241B2B] mb-2 font-heading">
                Format Pengumpulan
              </h3>
              <p className="text-sm font-semibold text-[#241B2B]">
                Digital Form
              </p>
            </div>

            {/* JUDGING */}
            <div className="border-t md:border-t-0 md:border-l border-slate-200 pt-6 md:pt-0 md:pl-8">
              <span className="text-xs font-bold tracking-wider uppercase text-[#4B1C75] block mb-1">
                Judging
              </span>
              <h3 className="text-lg font-bold text-[#241B2B] mb-2 font-heading">
                Penjurian
              </h3>
              <p className="text-sm font-semibold text-[#241B2B]">
                Kriteria QCC
              </p>
            </div>

            {/* SCHEDULE */}
            <div className="border-t md:border-t-0 md:border-l border-slate-200 pt-6 md:pt-0 md:pl-8">
              <span className="text-xs font-bold tracking-wider uppercase text-[#4B1C75] block mb-1">
                Schedule
              </span>
              <h3 className="text-lg font-bold text-[#241B2B] mb-2 font-heading flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#4B1C75]" />
                <span>Jadwal Pelaksanaan</span>
              </h3>
              <p className="text-sm font-medium text-slate-600">
                Informasi jadwal belum tersedia.
              </p>
            </div>
          </div>
        </section>

        {/* ─────────────────────────────────────────────────────────────
            FAQ
        ───────────────────────────────────────────────────────────── */}
        <section aria-labelledby="section-faq">
          <div className="mb-6">
            <h2
              id="section-faq"
              className="text-2xl sm:text-3xl font-black text-[#241B2B] tracking-tight font-heading"
            >
              FAQ Singkat
            </h2>
          </div>

          <div className="border-t border-b border-slate-200 divide-y divide-slate-200">
            <div className="py-5">
              <h3 className="text-sm sm:text-base font-bold text-[#241B2B] mb-1">
                Metode apa yang digunakan?
              </h3>
              <p className="text-sm text-slate-600">
                8-Step Risalah dengan pengumpulan format Digital Form.
              </p>
            </div>

            <div className="py-5">
              <h3 className="text-sm sm:text-base font-bold text-[#241B2B] mb-1">
                Siapa yang dapat mendaftar?
              </h3>
              <p className="text-sm text-slate-600">
                Kelompok kecil karyawan dari unit kerja/departemen yang sama.
              </p>
            </div>
          </div>
        </section>

        {/* ─────────────────────────────────────────────────────────────
            REGISTRATION CTA
        ───────────────────────────────────────────────────────────── */}
        <section aria-labelledby="section-cta" className="pt-4 pb-8">
          <div className="border border-slate-200 rounded-2xl p-8 sm:p-10 bg-slate-50 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <h2
                id="section-cta"
                className="text-2xl sm:text-3xl font-black text-[#241B2B] tracking-tight font-heading"
              >
                Daftarkan Circle Anda
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onGoToSignup}
                className="inline-flex items-center gap-2 rounded-full bg-[#8B3FC7] hover:bg-[#762EAA] text-white text-sm font-bold py-3 px-6 transition-colors shadow-sm"
              >
                <span>Daftarkan Circle</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              {onGoToCompare && (
                <button
                  type="button"
                  onClick={onGoToCompare}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-300 bg-white hover:bg-slate-100 text-[#241B2B] text-sm font-bold py-3 px-5 transition-colors"
                >
                  <span>Bandingkan dengan QCP</span>
                  <ChevronRight className="h-4 w-4 text-slate-400" />
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default QccDetailPage;
