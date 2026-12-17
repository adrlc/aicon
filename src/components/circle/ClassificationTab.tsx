import React from 'react';
import { Award, ShieldAlert, CheckCircle2, Cog, Users, HelpCircle } from 'lucide-react';
import { CircleParticipation } from '../../types/circle';

interface ClassificationTabProps {
  participation: CircleParticipation;
}

export const ClassificationTab: React.FC<ClassificationTabProps> = ({ participation }) => {
  const isClassified = !!participation.classification;
  const isTechnical = participation.classification === 'Technical';

  return (
    <div className="space-y-6">
      {/* Classification Card */}
      <div className="surface-card p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E8E1EF] pb-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F1EAF8] text-[#4B1C75]">
                <Award className="h-3.5 w-3.5" />
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#241B2B] font-heading">
                Category Classification
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#756B7D]">
              Governed strictly by the AICON Committee following risalah intake and methodology audit.
            </p>
          </div>

          <div>
            {isClassified ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#8B3FC7] text-white px-4 py-1.5 text-xs font-black shadow-xs">
                <CheckCircle2 className="h-4 w-4" />
                <span>QCC {participation.classification}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 px-4 py-1.5 text-xs font-bold">
                <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                <span>Pending Committee Review</span>
              </span>
            )}
          </div>
        </div>

        {/* State 1: Classification Pending (PRD Section 45 & 80) */}
        {!isClassified && (
          <div className="mt-8 text-center py-6 sm:py-10">
            <div className="h-16 w-16 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600 mb-4">
              <ShieldAlert className="h-8 w-8" />
            </div>

            {/* PRD Exact Empty State String */}
            <h3 className="text-2xl font-black text-[#241B2B] font-heading">
              Classification Pending
            </h3>

            {/* PRD Exact Subtitle */}
            <p className="mt-2 text-sm text-[#756B7D] max-w-md mx-auto leading-relaxed">
              Your competition category will be assigned by the Committee.
            </p>

            <div className="mt-6 rounded-2xl bg-[#F8F5FD] border border-[#E8E1EF] p-5 max-w-xl mx-auto text-xs text-[#756B7D] text-left space-y-2">
              <div className="font-bold text-[#241B2B] flex items-center gap-1.5">
                <HelpCircle className="h-4 w-4 text-[#4B1C75]" />
                <span>Why is classification assigned by the Committee?</span>
              </div>
              <p className="leading-relaxed">
                To guarantee 100% objective competition integrity, circles do not self-select categories. The AICON Committee reviews your submitted 8-step risalah to determine whether project complexity and countermeasure engineering belong to the <strong>Technical</strong> or <strong>Non-Technical</strong> track.
              </p>
            </div>
          </div>
        )}

        {/* State 2: Classified (Technical or Non-Technical) */}
        {isClassified && (
          <div className="mt-6 space-y-6">
            <div
              className={`rounded-2xl p-6 border ${
                isTechnical
                  ? 'border-[#4B1C75] bg-[#F1EAF8]'
                  : 'border-[#241B2B] bg-[#F8F5FD]'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`h-12 w-12 rounded-2xl flex items-center justify-center text-white ${
                    isTechnical ? 'bg-[#8B3FC7]' : 'bg-[#241B2B]'
                  }`}
                >
                  {isTechnical ? <Cog className="h-6 w-6" /> : <Users className="h-6 w-6" />}
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#756B7D]">
                    Assigned Stream
                  </div>
                  <h3 className="text-xl font-black text-[#241B2B] font-heading">
                    QCC {participation.classification} Track
                  </h3>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-[#E8E1EF] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#756B7D]">
                <div>
                  <strong className="text-[#241B2B] block mb-1">Evaluation Scope:</strong>
                  {isTechnical
                    ? 'Evaluated under technical engineering criteria, tool modifications, machining tolerances, and physical process transformations.'
                    : 'Evaluated under transactional workflows, logistics streamlining, administrative lead times, and ergonomics improvements.'}
                </div>
                <div>
                  <strong className="text-[#241B2B] block mb-1">Leaderboard & Podiums:</strong>
                  Independent scoring matrix, separate judging panel deliberations, and dedicated trophy podium.
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-white border border-[#E8E1EF] p-4 text-xs text-[#756B7D] flex items-center justify-between">
              <span>Audited by AICON 2026 Committee Secretariat</span>
              <span className="font-bold text-[#4B1C75]">Classification Locked</span>
            </div>
          </div>
        )}
      </div>

      {/* Two Categories Educational Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="surface-card p-6 border-t-4 border-t-[#8B3FC7]">
          <div className="flex items-center justify-between text-xs mb-3">
            <span className="font-bold text-[#4B1C75] uppercase tracking-wider">Category 01</span>
            <span className="rounded-full bg-[#F1EAF8] px-2.5 py-0.5 font-bold text-[#4B1C75]">
              Track A
            </span>
          </div>
          <h4 className="text-lg font-bold text-[#241B2B] font-heading">QCC Teknis</h4>
          <p className="mt-2 text-xs text-[#756B7D] leading-relaxed">
            Focused on machinery, tooling, electrical/electronic systems, jigs, product quality parameters, and physical shopfloor automation.
          </p>
        </div>

        <div className="surface-card p-6 border-t-4 border-t-[#241B2B]">
          <div className="flex items-center justify-between text-xs mb-3">
            <span className="font-bold text-[#241B2B] uppercase tracking-wider">Category 02</span>
            <span className="rounded-full bg-[#F8F5FD] px-2.5 py-0.5 font-bold text-[#241B2B]">
              Track B
            </span>
          </div>
          <h4 className="text-lg font-bold text-[#241B2B] font-heading">QCC Non-Teknis</h4>
          <p className="mt-2 text-xs text-[#756B7D] leading-relaxed">
            Focused on logistics picking, warehouse routing, supply chain lead time, safety & 5S workplace ergonomics, and administrative productivity.
          </p>
        </div>
      </div>
    </div>
  );
};
