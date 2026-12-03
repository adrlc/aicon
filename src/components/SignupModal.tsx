import React, { useState } from 'react';
import {
  X,
  Users,
  CheckCircle,
  ArrowRight,
  Building2,
  User,
  Compass,
  Plus,
  Trash2,
  Info,
  ShieldCheck,
  Search
} from 'lucide-react';
import { Employee, CircleUser, CircleParticipation } from '../types/circle';
import { circleService, MASTER_ORGANIZATION } from '../services/circleService';
import { EmployeeSearchModal } from './circle/EmployeeSearchModal';
import { AiconLogo } from './AiconLogo';

interface SignupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSwitchToLogin: () => void;
  onRegisterSuccess: (user: CircleUser, participation: CircleParticipation) => void;
}

export const SignupModal: React.FC<SignupModalProps> = ({
  isOpen,
  onClose,
  onSwitchToLogin,
  onRegisterSuccess,
}) => {
  // Section 1: Circle Information
  const [circleName, setCircleName] = useState('');
  const [selectedDivisi, setSelectedDivisi] = useState(MASTER_ORGANIZATION[0].divisi);
  const [selectedSubDivisi, setSelectedSubDivisi] = useState(MASTER_ORGANIZATION[0].subDivisiList[0].subDivisi);
  const [selectedDepartemen, setSelectedDepartemen] = useState(MASTER_ORGANIZATION[0].subDivisiList[0].departemenList[0]);

  // Section 2: Circle Leader (Employee lookup)
  const [leader, setLeader] = useState<Employee | null>(null);

  // Section 3: Circle Members (3 - 12 employees, including leader)
  const [additionalMembers, setAdditionalMembers] = useState<Employee[]>([]);

  // Section 4: Facilitator (Employee lookup)
  const [facilitator, setFacilitator] = useState<Employee | null>(null);

  // Section 5: Credentials
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Modals for employee selection
  const [lookupTarget, setLookupTarget] = useState<'leader' | 'member' | 'facilitator' | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [registeredData, setRegisteredData] = useState<{ user: CircleUser; participation: CircleParticipation } | null>(null);

  if (!isOpen) return null;

  // Organizational cascading select
  const currentDivObj = MASTER_ORGANIZATION.find(d => d.divisi === selectedDivisi) || MASTER_ORGANIZATION[0];
  const currentSubDivObj = currentDivObj.subDivisiList.find(s => s.subDivisi === selectedSubDivisi) || currentDivObj.subDivisiList[0];

  const handleDivisiChange = (div: string) => {
    setSelectedDivisi(div);
    const divObj = MASTER_ORGANIZATION.find(d => d.divisi === div) || MASTER_ORGANIZATION[0];
    const subObj = divObj.subDivisiList[0];
    setSelectedSubDivisi(subObj.subDivisi);
    setSelectedDepartemen(subObj.departemenList[0]);
  };

  const handleSubDivisiChange = (sub: string) => {
    setSelectedSubDivisi(sub);
    const subObj = currentDivObj.subDivisiList.find(s => s.subDivisi === sub) || currentDivObj.subDivisiList[0];
    setSelectedDepartemen(subObj.departemenList[0]);
  };

  // Total members = Leader + additional members
  const totalMemberCount = (leader ? 1 : 0) + additionalMembers.length;

  const handleSelectEmployee = (emp: Employee) => {
    if (lookupTarget === 'leader') {
      setLeader(emp);
      // If employee was in additional members, remove from additional
      setAdditionalMembers(prev => prev.filter(m => m.employeeId !== emp.employeeId));
    } else if (lookupTarget === 'facilitator') {
      setFacilitator(emp);
    } else if (lookupTarget === 'member') {
      if (leader && emp.employeeId === leader.employeeId) {
        setErrorMessage('This employee is already designated as the Circle Leader.');
        return;
      }
      if (additionalMembers.some(m => m.employeeId === emp.employeeId)) {
        setErrorMessage('This employee is already in the member list.');
        return;
      }
      setAdditionalMembers(prev => [...prev, emp]);
    }
    setLookupTarget(null);
  };

  const handleRemoveAdditionalMember = (empId: string) => {
    setAdditionalMembers(prev => prev.filter(m => m.employeeId !== empId));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Validation according to PRD Section 28 & Scenario 02
    if (!circleName.trim()) {
      setErrorMessage('Please complete the required fields. Circle Name is mandatory.');
      return;
    }
    if (!leader) {
      setErrorMessage('Please select a Circle Leader from the Employee Master.');
      return;
    }
    if (!facilitator) {
      setErrorMessage('Please select a Facilitator from the Employee Master.');
      return;
    }
    if (totalMemberCount < 3) {
      setErrorMessage('Please add at least 3 Circle members.');
      return;
    }
    if (totalMemberCount > 12) {
      setErrorMessage('A Circle can have a maximum of 12 members.');
      return;
    }

    setIsSubmitting(true);

    setTimeout(() => {
      const allMemberIds = [leader.employeeId, ...additionalMembers.map(m => m.employeeId)];
      const res = circleService.registerCircle({
        circleName: circleName.trim(),
        divisi: selectedDivisi,
        subDivisi: selectedSubDivisi,
        departemen: selectedDepartemen,
        leaderEmployeeId: leader.employeeId,
        facilitatorEmployeeId: facilitator.employeeId,
        memberEmployeeIds: allMemberIds,
        username: username.trim() || `circle_${circleName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`,
        email: email.trim(),
        password: password.trim()
      });

      setIsSubmitting(false);

      if (res.success && res.user && res.participation) {
        setRegisteredData({ user: res.user, participation: res.participation });
      } else {
        setErrorMessage(res.message);
      }
    }, 600);
  };

  const handleReset = () => {
    setCircleName('');
    setLeader(null);
    setFacilitator(null);
    setAdditionalMembers([]);
    setUsername('');
    setEmail('');
    setPassword('');
    setErrorMessage(null);
    setRegisteredData(null);
  };

  // IDs to exclude in lookup
  const excludedIds: string[] = [];
  if (leader) excludedIds.push(leader.employeeId);
  additionalMembers.forEach(m => excludedIds.push(m.employeeId));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="signup-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A192F]/65 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-2xl sm:p-8 max-h-[92vh] overflow-y-auto">
        {/* Close Button */}
        <button
          type="button"
          onClick={() => {
            handleReset();
            onClose();
          }}
          className="absolute top-5 right-5 rounded-full p-2 text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors"
          aria-label="Close dialog"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Modal Header (PRD Section 27) */}
        <div className="flex items-center justify-between mb-2">
          <span className="font-heading text-xl font-black tracking-tight text-[#0F172A]">AICON</span>
        </div>

        <h3 id="signup-dialog-title" className="mt-2.5 text-2xl font-black text-[#0F172A] font-heading">
          Register Your Circle
        </h3>
        <p className="mt-1 text-xs text-[#475569] leading-relaxed">
          Create your Circle profile to access the AICON 2026 platform.
        </p>

        {/* State: Registered Successfully */}
        {registeredData ? (
          <div className="mt-6 space-y-5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-6 text-xs text-emerald-900 space-y-3">
              <div className="flex items-center gap-2 font-black text-base text-emerald-950 font-heading">
                <CheckCircle className="h-5 w-5 text-emerald-600" />
                <span>Circle Registration Completed — ACTIVE</span>
              </div>
              <p className="text-emerald-800 leading-relaxed">
                Your circle <strong className="font-bold text-emerald-950">"{registeredData.participation.circleNameSnapshot}"</strong> is now formally registered for <strong className="font-bold">AICON 2026</strong>.
              </p>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="rounded-lg bg-white/80 p-3 border border-emerald-200/80">
                  <div className="text-[10px] text-emerald-700 font-bold uppercase">Circle ID (Permanent)</div>
                  <div className="font-mono text-sm font-black text-emerald-950">{registeredData.participation.circleId}</div>
                </div>
                <div className="rounded-lg bg-white/80 p-3 border border-emerald-200/80">
                  <div className="text-[10px] text-emerald-700 font-bold uppercase">Participation ID (AICON2026)</div>
                  <div className="font-mono text-sm font-black text-emerald-950">{registeredData.participation.participationId}</div>
                </div>
              </div>

              <div className="rounded-lg bg-white/80 p-3 text-[11px] text-emerald-900 border border-emerald-200/80 space-y-1">
                <div><strong>Assigned Role:</strong> CIRCLE (Single circle account authorization)</div>
                <div><strong>Initial Status:</strong> ACTIVE (Directly active, no approval workflow required)</div>
                <div><strong>Classification:</strong> Classification Pending (Assigned by Committee post-intake)</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onRegisterSuccess(registeredData.user, registeredData.participation);
                handleReset();
                onClose();
              }}
              className="w-full btn-pill-navy py-3.5 text-sm font-bold shadow-xs flex items-center justify-center gap-2"
            >
              <span>Proceed to Circle Dashboard</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-6">
            {/* Section 1 — Circle Information */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-4">
              <div className="text-xs font-black uppercase tracking-wider text-[#0F172A] flex items-center gap-2 pb-2 border-b border-[#E2E8F0]">
                <Building2 className="h-4 w-4 text-[#008FA8]" />
                <span>Section 1 — Circle Information</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0F172A]">Circle Name *</label>
                <input
                  type="text"
                  required
                  value={circleName}
                  onChange={(e) => setCircleName(e.target.value)}
                  placeholder="e.g. QCC Omega Kaizen"
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 px-3.5 text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] focus:border-[#008FA8] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#008FA8]/20"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0F172A]">Division *</label>
                  <select
                    value={selectedDivisi}
                    onChange={(e) => handleDivisiChange(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 px-3 text-xs text-[#0F172A] focus:border-[#008FA8] focus:bg-white focus:outline-hidden"
                  >
                    {MASTER_ORGANIZATION.map(d => (
                      <option key={d.divisi} value={d.divisi}>{d.divisi}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F172A]">Sub Division *</label>
                  <select
                    value={selectedSubDivisi}
                    onChange={(e) => handleSubDivisiChange(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 px-3 text-xs text-[#0F172A] focus:border-[#008FA8] focus:bg-white focus:outline-hidden"
                  >
                    {currentDivObj.subDivisiList.map(s => (
                      <option key={s.subDivisi} value={s.subDivisi}>{s.subDivisi}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0F172A]">Department *</label>
                  <select
                    value={selectedDepartemen}
                    onChange={(e) => setSelectedDepartemen(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 px-3 text-xs text-[#0F172A] focus:border-[#008FA8] focus:bg-white focus:outline-hidden"
                  >
                    {currentSubDivObj.departemenList.map(dept => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Section 2 — Circle Leader (PRD Section 13 & 14) */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                <div className="text-xs font-black uppercase tracking-wider text-[#0F172A] flex items-center gap-2">
                  <User className="h-4 w-4 text-[#008FA8]" />
                  <span>Section 2 — Circle Leader</span>
                </div>
                <span className="text-[10px] text-[#008FA8] font-bold">Auto-included as Member</span>
              </div>

              {leader ? (
                <div className="flex items-center justify-between p-3 rounded-lg bg-[#E0F2FE]/50 border border-[#BAE6FD]">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] flex items-center gap-2">
                      <span>{leader.namaLengkap}</span>
                      <span className="font-mono text-[10px] text-[#64748B] bg-white px-1.5 py-0.5 rounded">
                        NIP: {leader.nip}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#475569] mt-0.5">
                      {leader.departemen} · {leader.divisi}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLookupTarget('leader')}
                    className="text-xs font-bold text-[#008FA8] hover:underline"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setLookupTarget('leader')}
                  className="w-full border-2 border-dashed border-[#CBD5E1] rounded-lg p-3.5 text-xs text-[#64748B] hover:border-[#008FA8] hover:text-[#008FA8] transition-colors flex items-center justify-center gap-2"
                >
                  <Search className="h-4 w-4" />
                  <span>Select Circle Leader from Employee Master *</span>
                </button>
              )}
            </div>

            {/* Section 3 — Circle Members (PRD Section 15 & 19) */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2">
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-[#0F172A] flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#008FA8]" />
                    <span>Section 3 — Circle Members</span>
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    Add 3–12 employees, including the Circle Leader.
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#0F172A] bg-[#F1F5F9] px-2.5 py-1 rounded-full">
                    {totalMemberCount} / 12
                  </span>
                  <button
                    type="button"
                    disabled={totalMemberCount >= 12}
                    onClick={() => setLookupTarget('member')}
                    className="btn-pill-navy text-xs font-bold py-1 px-3 flex items-center gap-1 shadow-2xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Member</span>
                  </button>
                </div>
              </div>

              {/* Informational Guidance */}
              <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 text-[11px] text-[#64748B] flex items-center gap-2">
                <Info className="h-3.5 w-3.5 text-[#008FA8] shrink-0" />
                <span>QCC teams are encouraged to involve members from the same function. Cross-functional participation is permitted.</span>
              </div>

              {/* List of Current Members */}
              <div className="space-y-2 pt-1">
                {leader && (
                  <div className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-[#CBD5E1]">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#008FA8] text-white px-2 py-0.5 text-[9px] font-black uppercase">
                        LEADER
                      </span>
                      <span className="text-xs font-bold text-[#0F172A]">{leader.namaLengkap}</span>
                      <span className="text-[10px] text-[#64748B]">({leader.departemen})</span>
                    </div>
                    <span className="text-[10px] text-[#64748B] italic">Mandatory</span>
                  </div>
                )}

                {additionalMembers.map(emp => (
                  <div key={emp.employeeId} className="flex items-center justify-between p-2.5 rounded-lg bg-white border border-[#E2E8F0]">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-[#E0F2FE] text-[#008FA8] px-2 py-0.5 text-[9px] font-black uppercase">
                        MEMBER
                      </span>
                      <span className="text-xs font-bold text-[#0F172A]">{emp.namaLengkap}</span>
                      <span className="text-[10px] text-[#64748B]">({emp.departemen})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveAdditionalMember(emp.employeeId)}
                      className="text-rose-500 hover:text-rose-700 p-1"
                      title="Remove"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 4 — Facilitator (PRD Section 20 & 21) */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-2">
                <div className="text-xs font-black uppercase tracking-wider text-[#0F172A] flex items-center gap-2">
                  <Compass className="h-4 w-4 text-[#008FA8]" />
                  <span>Section 4 — Facilitator</span>
                </div>
                <span className="text-[10px] text-[#64748B]">Mentor / Reviewer / Advisor</span>
              </div>

              {facilitator ? (
                <div className="flex items-center justify-between p-3 rounded-lg bg-[#E0F2FE]/50 border border-[#BAE6FD]">
                  <div>
                    <div className="text-xs font-bold text-[#0F172A] flex items-center gap-2">
                      <span>{facilitator.namaLengkap}</span>
                      <span className="font-mono text-[10px] text-[#64748B] bg-white px-1.5 py-0.5 rounded">
                        NIP: {facilitator.nip}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#475569] mt-0.5">
                      {facilitator.departemen} · {facilitator.divisi}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLookupTarget('facilitator')}
                    className="text-xs font-bold text-[#008FA8] hover:underline"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setLookupTarget('facilitator')}
                  className="w-full border-2 border-dashed border-[#CBD5E1] rounded-lg p-3.5 text-xs text-[#64748B] hover:border-[#008FA8] hover:text-[#008FA8] transition-colors flex items-center justify-center gap-2"
                >
                  <Search className="h-4 w-4" />
                  <span>Select Facilitator from Employee Master *</span>
                </button>
              )}
            </div>

            {/* Section 5 — Circle Account Credentials */}
            <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 space-y-3">
              <div className="text-xs font-black uppercase tracking-wider text-[#0F172A] flex items-center gap-2 pb-2 border-b border-[#E2E8F0]">
                <ShieldCheck className="h-4 w-4 text-[#008FA8]" />
                <span>Section 5 — Circle Leader Credentials</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0F172A]">Circle Username *</label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. qcc_leader"
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 px-3.5 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#008FA8] focus:bg-white focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0F172A]">Password *</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create circle password"
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 px-3.5 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#008FA8] focus:bg-white focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0F172A]">Official Contact Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="circle@adr-group.com"
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-2 px-3.5 text-xs text-[#0F172A] placeholder-[#94A3B8] focus:border-[#008FA8] focus:bg-white focus:outline-hidden"
                />
              </div>
            </div>

            {/* Error Message */}
            {errorMessage && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
                {errorMessage}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full btn-pill-navy py-3.5 text-sm font-bold shadow-xs flex items-center justify-center gap-2"
            >
              <span>{isSubmitting ? 'Registering Circle in AICON 2026...' : 'Register Your Circle'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <div className="text-center text-xs text-[#475569]">
              <span>Already registered? </span>
              <button
                type="button"
                onClick={onSwitchToLogin}
                className="font-bold text-[#008FA8] hover:underline"
              >
                Sign In to Circle Workspace
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Employee Search Modal for Leader / Facilitator / Members */}
      <EmployeeSearchModal
        isOpen={lookupTarget !== null}
        title={
          lookupTarget === 'leader'
            ? 'Select Circle Leader'
            : lookupTarget === 'facilitator'
            ? 'Select Circle Facilitator'
            : 'Add Circle Member'
        }
        subtitle="Search and verify against ADR Employee Master Directory"
        excludeEmployeeIds={lookupTarget === 'member' ? excludedIds : []}
        onSelect={handleSelectEmployee}
        onClose={() => setLookupTarget(null)}
      />
    </div>
  );
};
