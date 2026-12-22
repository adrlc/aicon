import React from 'react';
import { AiconHeroBackdrop } from './AiconHeroBackdrop';

export interface WorkspaceCompactHeroProps {
  /** Top convention/workspace eyebrow label (e.g. ADR INNOVATION CONVENTION 2027) */
  eyebrow: string;
  /** Optional inline badge shown beside the eyebrow label (e.g. Committee HC SLA badge) */
  badge?: React.ReactNode;
  /** Main dashboard / workspace title */
  title: React.ReactNode;
  /** Heading semantic level to preserve each workspace's existing document outline */
  headingAs?: 'h1' | 'h2';
  /** Concise role-specific description */
  description: React.ReactNode;
  /** Optional contextual action (e.g. Panduan AICON button in Circle Workspace) */
  action?: React.ReactNode;
}

/**
 * Shared Compact Hero Section for all authenticated AICON 2027 workspaces:
 * - Circle Workspace
 * - Facilitator Workspace
 * - Komite QCC – Monitoring Unit / Committee QCC Unit
 * - Committee HC (Pusat)
 *
 * Preserves the official AICON 2027 purple gradient, typography hierarchy, and
 * geometric parallelogram visual identity while keeping desktop height compact
 * (~150–180px adaptive, no fixed min-height) so KPI cards, charts, and tables
 * appear immediately inside the initial viewport.
 */
export const WorkspaceCompactHero: React.FC<WorkspaceCompactHeroProps> = ({
  eyebrow,
  badge,
  title,
  headingAs = 'h2',
  description,
  action
}) => {
  const HeadingTag = headingAs;

  return (
    <section className="relative rounded-2xl overflow-hidden shadow-md shadow-[#4B1C75]/15 bg-gradient-to-r from-[#32114E] via-[#4B1C75] to-[#3D155F] text-white px-5 py-5 sm:px-8 sm:py-6 lg:px-9 lg:py-7">
      <AiconHeroBackdrop variant="compact" />

      <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4 md:gap-6 min-w-0">
        <div className="min-w-0 max-w-2xl">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <div className="inline-flex items-center gap-2 text-[11px] sm:text-[12px] font-bold uppercase tracking-[0.14em] text-white/85 leading-snug">
              <span className="h-[1.5px] w-5 rounded-full bg-white/80 shrink-0" aria-hidden="true" />
              <span>{eyebrow}</span>
            </div>
            {badge}
          </div>

          <HeadingTag className="mt-1.5 text-[22px] sm:text-[28px] lg:text-[30px] font-extrabold tracking-tight text-white font-heading leading-[1.2] break-words">
            {title}
          </HeadingTag>

          <p className="mt-1.5 text-[13.5px] sm:text-[14.5px] font-normal leading-[1.5] text-white/90 max-w-2xl">
            {description}
          </p>
        </div>

        {action ? (
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {action}
          </div>
        ) : null}
      </div>
    </section>
  );
};

export default WorkspaceCompactHero;
