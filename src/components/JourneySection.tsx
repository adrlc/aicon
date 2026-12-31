import React from 'react';

export const JourneySection: React.FC = () => {
  return (
    <section id="journey" className="relative py-20 sm:py-24 lg:py-28 bg-[var(--color-background-soft)] border-t border-[var(--color-border)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-3xl mb-14 sm:mb-18 text-left">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-primary)] mb-3">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-primary)]" />
            <span>AICON JOURNEY</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-[var(--color-text)] tracking-[-0.03em] font-heading leading-tight text-balance">
            From Improvement to Impact.
          </h2>
        </div>

        {/* Desktop Horizontal Progression (lg and up) */}
        <div className="hidden lg:block">
          <div className="relative">
            {/* Subtle Horizontal Connector Line */}
            <div 
              className="absolute top-5 left-5 right-5 h-px bg-[var(--color-border)] -z-0" 
              aria-hidden="true" 
            />

            <ol className="grid grid-cols-12 gap-6 relative z-10 items-start list-none p-0 m-0">
              {/* 01 — Registrasi */}
              <li className="col-span-2 flex flex-col items-start text-left min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-primary)] mb-4 font-mono shadow-2xs">
                  01
                </div>
                <div className="min-h-[62px] flex items-start">
                  <h3 className="text-base font-bold text-[var(--color-text)] font-heading leading-snug break-words">
                    Registrasi
                  </h3>
                </div>
              </li>

              {/* 02 — Pengumpulan Risalah */}
              <li className="col-span-4 flex flex-col items-start text-left pr-4 min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[var(--color-primary)] text-white text-xs font-bold mb-4 font-mono shadow-xs">
                  02
                </div>
                <div className="min-h-[62px] flex items-start">
                  <h3 className="text-base font-bold text-[var(--color-text)] font-heading leading-snug break-words">
                    Pengumpulan Risalah
                  </h3>
                </div>

                {/* Editorial Method Typography */}
                <div className="mt-3 pt-3 border-t border-[var(--color-border)] w-full text-left space-y-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block">
                    Method
                  </span>
                  <div className="flex flex-col gap-1 text-xs text-[var(--color-text)]">
                    <div>
                      <span className="font-bold text-[var(--color-primary)]">QCC</span>
                      <span className="text-[var(--color-text-muted)]"> · </span>
                      <span className="font-medium text-[var(--color-text)]">8-Step Risalah</span>
                    </div>
                    <div>
                      <span className="font-bold text-[var(--color-primary)]">QCP</span>
                      <span className="text-[var(--color-text-muted)]"> · </span>
                      <span className="font-medium text-[var(--color-text)]">DMAIC</span>
                    </div>
                  </div>
                </div>
              </li>

              {/* 03 — Penyisihan */}
              <li className="col-span-2 flex flex-col items-start text-left min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-primary)] mb-4 font-mono shadow-2xs">
                  03
                </div>
                <div className="min-h-[62px] flex items-start">
                  <h3 className="text-base font-bold text-[var(--color-text)] font-heading leading-snug break-words">
                    Penyisihan
                  </h3>
                </div>
              </li>

              {/* 04 — Penjurian Final */}
              <li className="col-span-2 flex flex-col items-start text-left min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-bold text-[var(--color-primary)] mb-4 font-mono shadow-2xs">
                  04
                </div>
                <div className="min-h-[62px] flex items-start">
                  <h3 className="text-base font-bold text-[var(--color-text)] font-heading leading-snug break-words">
                    Penjurian Final
                  </h3>
                </div>
              </li>

              {/* 05 — Konvensi & Penghargaan / Awarding */}
              <li className="col-span-2 flex flex-col items-start text-left min-w-0">
                <div className="flex items-center justify-center w-10 h-10 rounded-full bg-[var(--color-text)] text-white text-xs font-bold mb-4 font-mono shadow-xs">
                  05
                </div>
                <div className="min-h-[62px] flex items-start">
                  <h3 className="text-base font-bold text-[var(--color-text)] font-heading leading-snug break-words">
                    Konvensi &amp; Penghargaan / Awarding
                  </h3>
                </div>
              </li>
            </ol>
          </div>
        </div>

        {/* Mobile Vertical Timeline (below lg) */}
        <div className="block lg:hidden">
          <ol className="relative pl-10 space-y-9 list-none p-0 m-0 before:absolute before:left-4 before:top-3 before:bottom-3 before:w-px before:bg-[var(--color-border)]">
            {/* 01 — Registrasi */}
            <li className="relative flex flex-col items-start text-left">
              <div className="absolute -left-10 top-0 flex items-center justify-center w-8 h-8 rounded-full bg-[var(--color-surface)] text-[var(--color-primary)] border border-[var(--color-border)] font-mono text-xs font-bold shadow-2xs">
                01
              </div>
              <h3 className="text-base font-bold text-[var(--color-text)] font-heading leading-snug break-words">
                Registrasi
              </h3>
            </li>

            {/* 02 — Pengumpulan Risalah */}
            <li className="relative flex flex-col items-start text-left">
              <div className="absolute -left-10 top-0 flex items-center justify-center w-8 h-8 rounded-full bg-[var(--color-primary)] text-white font-mono text-xs font-bold shadow-xs">
                02
              </div>
              <h3 className="text-base font-bold text-[var(--color-text)] font-heading leading-snug break-words">
                Pengumpulan Risalah
              </h3>

              {/* Editorial Method Typography */}
              <div className="mt-3 pt-2.5 border-t border-[var(--color-border)] w-full text-left space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] block">
                  Method
                </span>
                <div className="flex flex-col gap-1 text-xs text-[var(--color-text)]">
                  <div>
                    <span className="font-bold text-[var(--color-primary)]">QCC</span>
                    <span className="text-[var(--color-text-muted)]"> · </span>
                    <span className="font-medium text-[var(--color-text)]">8-Step Risalah</span>
                  </div>
                  <div>
                    <span className="font-bold text-[var(--color-primary)]">QCP</span>
                    <span className="text-[var(--color-text-muted)]"> · </span>
                    <span className="font-medium text-[var(--color-text)]">DMAIC</span>
                  </div>
                </div>
              </div>
            </li>

            {/* 03 — Penyisihan */}
            <li className="relative flex flex-col items-start text-left">
              <div className="absolute -left-10 top-0 flex items-center justify-center w-8 h-8 rounded-full bg-[var(--color-surface)] text-[var(--color-primary)] border border-[var(--color-border)] font-mono text-xs font-bold shadow-2xs">
                03
              </div>
              <h3 className="text-base font-bold text-[var(--color-text)] font-heading leading-snug break-words">
                Penyisihan
              </h3>
            </li>

            {/* 04 — Penjurian Final */}
            <li className="relative flex flex-col items-start text-left">
              <div className="absolute -left-10 top-0 flex items-center justify-center w-8 h-8 rounded-full bg-[var(--color-surface)] text-[var(--color-primary)] border border-[var(--color-border)] font-mono text-xs font-bold shadow-2xs">
                04
              </div>
              <h3 className="text-base font-bold text-[var(--color-text)] font-heading leading-snug break-words">
                Penjurian Final
              </h3>
            </li>

            {/* 05 — Konvensi & Penghargaan / Awarding */}
            <li className="relative flex flex-col items-start text-left">
              <div className="absolute -left-10 top-0 flex items-center justify-center w-8 h-8 rounded-full bg-[var(--color-text)] text-white font-mono text-xs font-bold shadow-xs">
                05
              </div>
              <h3 className="text-base font-bold text-[var(--color-text)] font-heading leading-snug break-words">
                Konvensi &amp; Penghargaan / Awarding
              </h3>
            </li>
          </ol>
        </div>
      </div>
    </section>
  );
};

export default JourneySection;
