import React from 'react';
import { Calendar, Clock, MapPin, AlertCircle, CheckCircle2, ShieldCheck, Presentation } from 'lucide-react';
import { JudgingAssignment, CircleParticipation } from '../../types/circle';

interface JudgingTabProps {
  participation: CircleParticipation;
  judging: JudgingAssignment | null;
}

export const JudgingTab: React.FC<JudgingTabProps> = ({ participation, judging }) => {
  return (
    <div className="space-y-6">
      <div className="surface-card p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2E8F0] pb-5">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E0F2FE] text-[#008FA8]">
                <Calendar className="h-3.5 w-3.5" />
              </span>
              <h2 className="text-xl sm:text-2xl font-black text-[#0F172A] font-heading">
                Convention Judging Schedule
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#475569]">
              Official presentation slot scheduled by the AICON Committee Secretariat.
            </p>
          </div>

          <div>
            {judging ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 px-3.5 py-1 text-xs font-bold">
                <CheckCircle2 className="h-4 w-4" />
                <span>Slot Confirmed</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F5F9] text-[#64748B] border border-[#CBD5E1] px-3.5 py-1 text-xs font-bold">
                <span>Scheduling In Progress</span>
              </span>
            )}
          </div>
        </div>

        {/* State 1: Schedule Not Assigned (PRD Section 45) */}
        {!judging && (
          <div className="mt-8 text-center py-8 sm:py-12">
            <div className="h-16 w-16 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] flex items-center justify-center mx-auto text-[#64748B] mb-4">
              <Clock className="h-8 w-8" />
            </div>

            {/* PRD Exact Empty State String */}
            <h3 className="text-2xl font-black text-[#0F172A] font-heading">
              Schedule Not Assigned
            </h3>

            {/* PRD Exact Subtitle String */}
            <p className="mt-2 text-sm text-[#475569] max-w-md mx-auto leading-relaxed">
              Your judging schedule has not been assigned yet.
            </p>

            <div className="mt-6 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-5 max-w-xl mx-auto text-xs text-[#475569] text-left">
              <strong className="font-bold text-[#0F172A] block mb-1">Schedule Protocol:</strong>
              The Committee finalizes judging order, rooms, and stream allocations after risalah submissions close. You will receive an official circular notification as soon as your slot is ratified.
            </div>
          </div>
        )}

        {/* State 2: Judging Assigned (PRD Section 41 & 81) */}
        {judging && (
          <div className="mt-6 space-y-6">
            <div className="rounded-[24px] bg-[#0A192F] p-6 sm:p-8 text-white shadow-xl border border-[#008FA8]/30">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#008FA8] px-3 py-0.5 text-xs font-black uppercase tracking-wider text-white">
                    {judging.hari}
                  </span>
                  <span className="text-xs text-[#94A3B8]">·</span>
                  <span className="text-xs font-bold text-white">{judging.stream}</span>
                </div>
                <div className="font-mono text-xs text-[#38BDF8] font-bold">
                  Sequence / Urutan: #{judging.urutan}
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                    Date of Presentation
                  </div>
                  <div className="mt-1 text-lg font-black text-white font-heading">
                    {judging.tanggal}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                    Session Time
                  </div>
                  <div className="mt-1 text-lg font-black text-[#38BDF8] font-heading">
                    {judging.sessionTime || '09:00 - 09:40 WIB'}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8]">
                    Hall / Stage
                  </div>
                  <div className="mt-1 text-lg font-black text-white font-heading">
                    {judging.room || 'Auditorium Alpha'}
                  </div>
                </div>
              </div>
            </div>

            {/* Presentation Structure Guidelines */}
            <div className="surface-card p-6">
              <h4 className="text-sm font-bold text-[#0F172A] font-heading flex items-center gap-2 mb-4">
                <Presentation className="h-4 w-4 text-[#008FA8]" />
                <span>Presentation Time Breakdown (40 Minutes Total)</span>
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="font-bold text-[#0F172A]">15 Minutes</div>
                  <div className="text-[#008FA8] font-semibold mt-0.5">Circle Presentation</div>
                  <div className="text-[#64748B] mt-1 text-[11px]">8-step PDCA demonstration & video evidence.</div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="font-bold text-[#0F172A]">15 Minutes</div>
                  <div className="text-[#008FA8] font-semibold mt-0.5">Q&A by Judge Panel</div>
                  <div className="text-[#64748B] mt-1 text-[11px]">Root-cause clarification and verification audit.</div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="font-bold text-[#0F172A]">10 Minutes</div>
                  <div className="text-[#008FA8] font-semibold mt-0.5">Judges Deliberation</div>
                  <div className="text-[#64748B] mt-1 text-[11px]">Individual scoring and feedback entry.</div>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 text-xs text-[#64748B] flex items-center justify-between">
              <span>Read-only convention schedule governed by AICON Secretariat</span>
              <span className="font-bold text-[#0F172A]">Schedule Finalized</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
