import React from 'react';

export const AnnouncementsSection: React.FC = () => {
  return (
    <section id="announcements" className="relative py-20 sm:py-24 lg:py-28 bg-[var(--color-background)] border-t border-[var(--color-border)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-3xl mb-12 sm:mb-16 text-left">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-primary)] mb-3">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-primary)]" />
            <span>AICON UPDATES</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-[var(--color-text)] tracking-[-0.03em] font-heading leading-tight text-balance">
            AICON Updates
          </h2>
        </div>

        {/* Intentional Editorial Empty State */}
        <div className="border-t border-[var(--color-border)] pt-10 sm:pt-14 text-left">
          <p className="text-base sm:text-lg text-[var(--color-text-muted)] leading-relaxed max-w-xl">
            Informasi terbaru mengenai AICON akan ditampilkan di sini.
          </p>
        </div>
      </div>
    </section>
  );
};

export default AnnouncementsSection;
