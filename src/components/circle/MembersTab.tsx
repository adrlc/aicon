import React, { useState } from 'react';
import {
  Users,
  UserPlus,
  Trash2,
  Building2,
  AlertCircle,
  CheckCircle2,
  Info,
  Compass,
  Lock,
  User,
  X
} from 'lucide-react';
import { CircleMember, Employee, CircleParticipation } from '../../types/circle';
import { EmployeeSearchModal } from './EmployeeSearchModal';
import { WorkspaceMockConfig } from '../../data/mockCircleWorkspace';

interface MembersTabProps {
  participation: CircleParticipation;
  members: { member: CircleMember; employee: Employee }[];
  leaderEmployee?: Employee;
  facilitatorEmployee?: Employee;
  mockConfig: WorkspaceMockConfig;
  onAddMember: (employee: Employee) => { success: boolean; message: string };
  onRemoveMember: (employeeId: string) => { success: boolean; message: string };
  onShowNotice: (msg: string) => void;
}

export const MembersTab: React.FC<MembersTabProps> = ({
  participation,
  members,
  leaderEmployee,
  facilitatorEmployee,
  mockConfig,
  onAddMember,
  onRemoveMember,
  onShowNotice
}) => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [pendingRemovalMember, setPendingRemovalMember] = useState<{ id: string; name: string } | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Roster remains editable until the final Risalah submission is completed.
  const isLocked = !mockConfig.circleDataEditableUntilFinalSubmission;

  // Separate Leader from additional members
  const leaderId = leaderEmployee?.employeeId || participation.leaderEmployeeId;
  const facilitatorId = facilitatorEmployee?.employeeId || participation.facilitatorEmployeeId;

  // Additional members list (excluding leader)
  const additionalMembers = members.filter(m => m.employee.employeeId !== leaderId);
  const totalMemberCount = 1 + additionalMembers.length; // 1 Leader + additional

  // Employee IDs to exclude in search modal
  const excludedEmployeeIds = [
    leaderId,
    facilitatorId,
    ...additionalMembers.map(m => m.employee.employeeId)
  ].filter(Boolean);

  const handleSelectEmployee = (emp: Employee) => {
    setIsAddModalOpen(false);

    // Guard duplicate or leader selection
    if (emp.employeeId === leaderId) {
      setFeedbackToast({
        type: 'error',
        message: 'The Circle Leader is already part of the circle and cannot be added again.'
      });
      return;
    }

    if (emp.employeeId === facilitatorId) {
      setFeedbackToast({
        type: 'error',
        message: 'The Facilitator serves an advisory role and is kept strictly separate from circle membership.'
      });
      return;
    }

    const res = onAddMember(emp);
    setFeedbackToast({
      type: res.success ? 'success' : 'error',
      message: res.message
    });
  };

  const handleConfirmRemoval = () => {
    if (!pendingRemovalMember) return;
    const res = onRemoveMember(pendingRemovalMember.id);
    setFeedbackToast({
      type: res.success ? 'success' : 'error',
      message: res.message
    });
    setPendingRemovalMember(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Member Quota & Status */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#F1F5F9] pb-5">
          <div>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#008FA8]" />
              <h2 className="text-xl sm:text-2xl font-black text-[#0F172A] font-heading">
                Circle Members Management
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#475569]">
              Manage circle roster. Circle Leader is designated in registration. Facilitator serves as separate advisory.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2 rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-1.5 text-xs font-bold text-[#0F172A]">
              <span>Circle Roster:</span>
              <span className="font-mono text-[#008FA8] font-black">{totalMemberCount} Active</span>
            </div>

            {!isLocked ? (
              <button
                type="button"
                onClick={() => {
                  setFeedbackToast(null);
                  setIsAddModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#008FA8] hover:bg-[#007D93] text-white py-2 px-3.5 text-xs font-semibold transition-colors shadow-xs"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Member</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-medium text-[#64748B]">
                <Lock className="h-3.5 w-3.5 text-[#94A3B8]" />
                <span>Roster Locked</span>
              </div>
            )}
          </div>
        </div>

        {/* Lock explanation if locked */}
        {isLocked && (
          <div className="mt-4 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] p-3.5 flex items-start gap-2.5 text-xs text-[#475569]">
            <Lock className="h-4 w-4 text-[#008FA8] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="font-semibold text-[#0F172A]">Final Submission Completed:</strong> Member changes are locked in this prototype after the final Risalah submission. Post-final changes must follow the Committee process defined for production.
            </p>
          </div>
        )}

        {!isLocked && (
          <div className="mt-4 rounded-xl bg-sky-50 border border-sky-200 p-3.5 flex items-start gap-2.5 text-xs text-sky-900">
            <Info className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong className="font-semibold">Roster Editable:</strong> You may add or remove Circle members until the final Risalah submission is completed. Changes in this prototype remain in memory only and are not saved permanently.
            </p>
          </div>
        )}

        {/* Feedback Toast */}
        {feedbackToast && (
          <div className={`mt-4 rounded-xl p-3 flex items-start justify-between gap-2 text-xs border ${
            feedbackToast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}>
            <span>{feedbackToast.message}</span>
            <button
              type="button"
              onClick={() => setFeedbackToast(null)}
              className="text-xs font-bold hover:opacity-80"
            >
              ✕
            </button>
          </div>
        )}

        {/* Facilitator Advisory Banner (Distinctly Separate) */}
        <div className="mt-6 p-4 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-full bg-slate-200 border border-slate-300 flex items-center justify-center text-[#475569] shrink-0 text-xs font-bold">
              <Compass className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#0F172A]">
                  {facilitatorEmployee?.namaLengkap || 'Bambang Wibowo'}
                </span>
                <span className="text-[10px] font-semibold bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded">
                  Facilitator QCC (Advisory)
                </span>
              </div>
              <div className="text-[11px] text-[#64748B] mt-0.5">
                NIP: {facilitatorEmployee?.nip || '101004'} · {facilitatorEmployee?.jabatan || 'QA Specialist'} · {facilitatorEmployee?.departemen || 'Quality Management'}
              </div>
            </div>
          </div>
          <span className="text-[11px] text-[#64748B] sm:text-right shrink-0">
            Advisory Guide · Separate from Circle Membership
          </span>
        </div>

        {/* Circle Leader Designation Card (Non-Removable) */}
        <div className="mt-4 p-4 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-full bg-white border border-[#BAE6FD] flex items-center justify-center text-[#008FA8] shrink-0 text-xs font-bold shadow-2xs">
              <User className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[#0F172A]">
                  {leaderEmployee?.namaLengkap || 'Andri Suseno'}
                </span>
                <span className="text-[10px] font-semibold bg-white border border-[#BAE6FD] text-[#008FA8] px-2 py-0.5 rounded">
                  Circle Leader [1]
                </span>
              </div>
              <div className="text-[11px] text-[#475569] mt-0.5">
                NIP: {leaderEmployee?.nip || '104821'} · {leaderEmployee?.jabatan || 'Line Leader'} · {leaderEmployee?.departemen || participation.departemen}
              </div>
            </div>
          </div>
          <span className="text-[11px] text-[#008FA8] font-medium shrink-0">
            Counted in Circle Membership · Primary Lead
          </span>
        </div>

        {/* Additional Circle Members List */}
        <div className="mt-6 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#64748B] uppercase tracking-wider">
              Additional Circle Members ({additionalMembers.length})
            </span>
            <span className="text-[#64748B]">All registered employees</span>
          </div>

          {additionalMembers.length === 0 ? (
            <div className="text-center p-8 rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC]">
              <Users className="h-8 w-8 text-[#94A3B8] mx-auto mb-2" />
              <p className="text-xs font-semibold text-[#0F172A]">No additional members added yet</p>
              <p className="text-[11px] text-[#64748B] mt-0.5 mb-3">
                Circles require active team members to drive 8-step continuous improvement.
              </p>
              {!isLocked && (
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#008FA8] text-white py-1.5 px-3 text-xs font-semibold"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Select Employee</span>
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-xl overflow-hidden bg-white">
              {additionalMembers.map(({ employee, member }, index) => (
                <div
                  key={employee.employeeId}
                  className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="text-xs font-mono text-[#94A3B8] w-5 text-center mt-0.5">
                      {index + 2}.
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#0F172A] truncate">
                          {employee.namaLengkap}
                        </span>
                        <span className="text-[10px] font-mono text-[#64748B] bg-[#F1F5F9] px-1.5 py-0.5 rounded border border-[#E2E8F0]">
                          NIP: {employee.nip}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-[#475569] mt-0.5 truncate">
                        <span>{employee.jabatan || 'Member'}</span>
                        <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                        <span>{employee.departemen}</span>
                        <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                        <span className="text-[#64748B]">{employee.divisi}</span>
                      </div>
                    </div>
                  </div>

                  {!isLocked && (
                    <button
                      type="button"
                      onClick={() => setPendingRemovalMember({ id: employee.employeeId, name: employee.namaLengkap })}
                      className="p-1.5 rounded-lg text-[#94A3B8] hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                      title={`Remove ${employee.namaLengkap}`}
                      aria-label={`Remove ${employee.namaLengkap}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Search & Add Employee Modal */}
      <EmployeeSearchModal
        isOpen={isAddModalOpen}
        title="Add Circle Member"
        subtitle="Search ADR employee directory. Circle Leader and Facilitator are excluded automatically."
        excludeEmployeeIds={excludedEmployeeIds}
        onSelect={handleSelectEmployee}
        onClose={() => setIsAddModalOpen(false)}
      />

      {/* Confirm Member Removal Dialog */}
      {pendingRemovalMember && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A192F]/60 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between pb-3 border-b border-[#F1F5F9]">
              <div className="flex items-center gap-2 text-red-600 font-bold text-base">
                <AlertCircle className="h-5 w-5" />
                <span>Remove Circle Member</span>
              </div>
              <button
                type="button"
                onClick={() => setPendingRemovalMember(null)}
                className="text-[#94A3B8] hover:text-[#0F172A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-xs sm:text-sm text-[#475569] leading-relaxed">
              Are you sure you want to remove <strong>{pendingRemovalMember.name}</strong> from the Circle member list?
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingRemovalMember(null)}
                className="px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F1F5F9] rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoval}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-xs"
              >
                Confirm Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
