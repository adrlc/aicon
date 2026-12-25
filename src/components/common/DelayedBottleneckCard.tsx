import React from 'react';
import { AlertCircle, BarChart2 } from 'lucide-react';
import type { DelayedBottleneckDistribution } from '../committee/circleHealthUtils';

interface DelayedBottleneckCardProps {
  distribution: DelayedBottleneckDistribution;
  /** Point 2: CTA Bottleneck hanya muncul jika ada Circle yang terlambat. */
  hideWhenEmpty?: boolean;
}

/**
 * Shared diagnostic Posisi Bottleneck visualization for Facilitator Workspace,
 * Business Unit Committee, and Central Committee (HC).
 * Strictly analyzes Circles with timeline status = TERLAMBAT and uses
 * totalDelayed as the percentage denominator.
 */
export const DelayedBottleneckCard: React.FC<DelayedBottleneckCardProps> = ({
  distribution,
  hideWhenEmpty = true
}) => {
  const { totalDelayed, items, unclassifiedCount, unclassifiedPctLabel } = distribution;
  const isEmpty = totalDelayed === 0;

  if (hideWhenEmpty && isEmpty) {
    return null;
  }

  return (
    <section
      aria-label="Posisi Bottleneck"
      className="rounded-2xl border border-[#E8E1EF] bg-white p-5 shadow-2xs space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <BarChart2 className="h-5 w-5 text-[#4B1C75] shrink-0" />
          <div>
            <h3 className="text-[15px] font-extrabold text-[#241B2B]">
              Posisi Bottleneck
            </h3>
            <p className="text-[11px] text-[#756B7D]">
              {isEmpty
                ? 'Tidak ada Circle yang mengalami keterlambatan saat ini.'
                : `Distribusi posisi kendala dari ${totalDelayed} Circle yang berstatus Terlambat.`}
            </p>
          </div>
        </div>

        {isEmpty && (
          <span className="rounded-full border border-[#E8E1EF] bg-[#F8F5FC] px-2.5 py-1 text-[11px] font-semibold text-[#756B7D] tabular-nums">
            Total Circle Terlambat: 0
          </span>
        )}
      </div>

      <div className="space-y-3.5">
        {items.map(item => (
          <div key={item.key} className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-2 font-semibold text-[#241B2B]">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span>{item.label}</span>
                <span className="rounded-full bg-[#F8F5FC] border border-[#E8E1EF] px-2 py-0.5 text-[10px] font-semibold text-[#756B7D]">
                  {item.hint}
                </span>
              </span>
              <span className="font-extrabold text-[#241B2B] tabular-nums whitespace-nowrap">
                {item.count} Circle{' '}
                <span className="font-semibold text-[#756B7D]">({item.pctLabel})</span>
              </span>
            </div>
            <div className="h-3 rounded-full bg-[#F1EAF8] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${
                    !isEmpty && item.count > 0 ? Math.max(4, item.pct) : 0
                  }%`,
                  backgroundColor: item.color
                }}
              />
            </div>
          </div>
        ))}
      </div>

      {unclassifiedCount > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-2 font-semibold text-amber-900">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>Perlu Tinjau / Investigasi Data (belum terklasifikasi)</span>
          </span>
          <span className="font-extrabold text-amber-900 tabular-nums whitespace-nowrap">
            {unclassifiedCount} Circle{' '}
            <span className="font-semibold text-amber-700">({unclassifiedPctLabel})</span>
          </span>
        </div>
      )}
    </section>
  );
};
