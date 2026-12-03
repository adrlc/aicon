import React from 'react';
import { CURRENT_EVENT } from '../data/eventConfig';

export const StatsBar: React.FC = () => {
  return (
    <section
      id="event-snapshot"
      className="relative z-20 -mt-12 sm:-mt-16 lg:-mt-20 -mb-8 sm:-mb-12 lg:-mb-16"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Floating Transition Card: One shared editorial surface overlapping Hero and About */}
        <div className="rounded-[22px] bg-[var(--color-surface)] border border-[var(--color-border)] p-6 sm:p-8 lg:p-10 shadow-sm">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Left Column: Dominant Event Identity (~5 cols) */}
            <div className="lg:col-span-5 flex flex-col items-start text-left">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-primary)] mb-3">
                EVENT SNAPSHOT
              </span>

              <div className="flex flex-wrap items-baseline gap-3">
                <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[var(--color-text)] tracking-tight font-heading">
                  {CURRENT_EVENT.edition}
                </h2>
                <span className="text-2xl sm:text-3xl lg:text-4xl font-semibold text-[var(--color-primary)] tracking-tight font-heading">
                  {CURRENT_EVENT.year}
                </span>
              </div>
            </div>

            {/* Right Column: Confirmed Programs Introduction (~7 cols) */}
            <div className="lg:col-span-7 flex flex-col pt-6 lg:pt-0 border-t border-[var(--color-border)] lg:border-t-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)] mb-4">
                PROGRAMS
              </span>

              {/* QCC & QCP: Equal visual importance, side-by-side with subtle separator on desktop */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-border)]">
                {/* QCC Program */}
                <div className="flex flex-col items-start text-left">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="h-2 w-2 rounded-full bg-[var(--color-primary)]" aria-hidden="true" />
                    <span className="text-lg sm:text-xl font-bold text-[var(--color-text)] tracking-tight font-heading">
                      QCC
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[var(--color-text-muted)] leading-snug">
                    Quality Control Circle
                  </p>
                </div>

                {/* QCP Program */}
                <div className="flex flex-col items-start text-left pt-5 sm:pt-0 sm:pl-8">
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="h-2 w-2 rounded-full bg-[var(--color-primary)]" aria-hidden="true" />
                    <span className="text-lg sm:text-xl font-bold text-[var(--color-text)] tracking-tight font-heading">
                      QCP
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[var(--color-text-muted)] leading-snug">
                    Quality Control Project
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default StatsBar;
