import React, { useState } from 'react';
import {
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldAlert,
  FileText,
  Filter,
  Info
} from 'lucide-react';
import { CircleParticipation } from '../../types/circle';
import { WorkspaceMockConfig } from '../../data/mockCircleWorkspace';

interface ReviewFeedbackTabProps {
  participation: CircleParticipation;
  mockConfig: WorkspaceMockConfig;
  onNavigateRisalah: (stepNumber?: number) => void;
  onShowNotice: (msg: string) => void;
}

export const ReviewFeedbackTab: React.FC<ReviewFeedbackTabProps> = ({
  participation,
  mockConfig,
  onNavigateRisalah,
  onShowNotice
}) => {
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'Facilitator QCC' | 'Department Head QCC' | 'Committee QCC'>('ALL');

  const feedbacks = mockConfig.reviewFeedbacks;
  const filteredFeedbacks = roleFilter === 'ALL'
    ? feedbacks
    : feedbacks.filter(f => f.reviewerRole === roleFilter);

  return (
    <div className="space-y-6">
      {/* Top Banner: Review & Feedback Header */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F1F5F9] pb-5">
          <div>
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-[#008FA8]" />
              <h2 className="text-xl sm:text-2xl font-black text-[#0F172A] font-heading">
                Review & Feedback
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#475569]">
              Official feedback and revision notes from your assigned Facilitator, Department Head, and Convention Committee.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-[#64748B] bg-[#F8FAFC] border border-[#CBD5E1] px-3 py-1.5 rounded-full">
              {feedbacks.length} Feedback {feedbacks.length === 1 ? 'Record' : 'Records'}
            </span>
          </div>
        </div>

        {/* Clean Filter Control (Buttons, NOT pills) */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-[#64748B] mr-1 flex items-center gap-1">
            <Filter className="h-3.5 w-3.5 text-[#94A3B8]" />
            <span>Filter by Reviewer:</span>
          </span>

          <button
            type="button"
            onClick={() => setRoleFilter('ALL')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              roleFilter === 'ALL'
                ? 'bg-[#008FA8] text-white shadow-2xs'
                : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
            }`}
          >
            All Feedback ({feedbacks.length})
          </button>

          <button
            type="button"
            onClick={() => setRoleFilter('Facilitator QCC')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              roleFilter === 'Facilitator QCC'
                ? 'bg-[#008FA8] text-white shadow-2xs'
                : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
            }`}
          >
            Facilitator QCC
          </button>

          <button
            type="button"
            onClick={() => setRoleFilter('Department Head QCC')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              roleFilter === 'Department Head QCC'
                ? 'bg-[#008FA8] text-white shadow-2xs'
                : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
            }`}
          >
            Department Head QCC
          </button>

          <button
            type="button"
            onClick={() => setRoleFilter('Committee QCC')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              roleFilter === 'Committee QCC'
                ? 'bg-[#008FA8] text-white shadow-2xs'
                : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
            }`}
          >
            Committee QCC
          </button>
        </div>

        {/* Privacy & Governance Policy Reminder (PRD-QCC-CW-01 Section 8) */}
        <div className="mt-5 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] p-3.5 text-xs text-[#0369A1] flex items-start gap-2.5">
          <Info className="h-4 w-4 text-[#008FA8] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="font-bold text-[#0C4A6E]">Review Scope:</strong> This view contains supervisory notes and methodology endorsements. Internal committee discussions, judging scores, and competition rankings are restricted and strictly excluded.
          </p>
        </div>
      </div>

      {/* Feedbacks List / Empty State */}
      {filteredFeedbacks.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-12 text-center shadow-xs">
          <Clock className="h-10 w-10 text-[#CBD5E1] mx-auto mb-3" />
          <h3 className="text-base font-bold text-[#0F172A] font-heading">
            No Review Feedback Found
          </h3>
          <p className="mt-1 text-xs text-[#64748B] max-w-sm mx-auto leading-relaxed">
            {roleFilter === 'ALL'
              ? 'Your circle has no pending review notes or revision requests at this stage. Keep working on your Risalah.'
              : `No feedback currently available from ${roleFilter}.`}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredFeedbacks.map((item) => (
            <div
              key={item.id}
              className={`rounded-2xl border p-5 sm:p-6 bg-white shadow-xs transition-colors ${
                item.status === 'REVISION_REQUIRED'
                  ? 'border-amber-300'
                  : item.status === 'APPROVED'
                  ? 'border-emerald-200'
                  : 'border-[#E2E8F0]'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[#0F172A]">
                    {item.reviewerRole}
                  </span>
                  <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                  <span className="text-xs text-[#475569]">{item.reviewerName}</span>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#64748B]">{item.date}</span>
                  <span className={`px-2.5 py-0.5 rounded-md font-semibold text-[10px] ${
                    item.status === 'REVISION_REQUIRED'
                      ? 'bg-amber-100 text-amber-900 border border-amber-300'
                      : item.status === 'APPROVED'
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-slate-100 text-slate-700 border border-slate-200'
                  }`}>
                    {item.status.replace('_', ' ')}
                  </span>
                </div>
              </div>

              {/* Related document / step link */}
              <div className="mt-3 flex items-center gap-2 text-xs text-[#64748B]">
                <FileText className="h-3.5 w-3.5 text-[#008FA8]" />
                <span>Related Step: <strong className="text-[#0F172A]">{item.relatedStep}</strong></span>
              </div>

              {/* Feedback text */}
              <div className="mt-2.5 p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs sm:text-sm text-[#0F172A] leading-relaxed">
                "{item.message}"
              </div>

              {/* Contextual Link */}
              <div className="mt-4 pt-3 border-t border-[#F1F5F9] flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onNavigateRisalah(item.stepNumber)}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-[#008FA8] hover:text-[#007D93] group"
                >
                  <span>Open Related Step in Risalah</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </button>

                <span className="text-[11px] text-[#94A3B8]">
                  Circle Participant View Only
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Prototype Demo Data & Boundary Disclaimer */}
      <div className="p-4 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] text-center text-xs text-[#64748B]">
        <Info className="h-4 w-4 text-[#008FA8] mx-auto mb-1" />
        <p className="font-semibold text-[#0F172A]">Prototype Demonstration Records</p>
        <p className="text-[11px] mt-0.5">
          Reviews and feedback notes displayed here are mock simulation data for testing workflow interactions.
          Judge evaluations, scores, and rankings are strictly excluded from the Circle Workspace as specified in the platform architecture.
        </p>
      </div>
    </div>
  );
};
