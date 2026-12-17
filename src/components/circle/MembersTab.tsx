import React, { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Trash2,
  AlertCircle,
  Info,
  Lock,
  Search,
  ExternalLink,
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
  onNavigateProfile?: () => void;
  onShowNotice: (msg: string) => void;
}

const getInitials = (name?: string, nickname?: string): string => {
  if (nickname && nickname.trim().length >= 2) return nickname.trim().substring(0, 2).toUpperCase();
  const clean = (name || 'AN').trim();
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.substring(0, 2).toUpperCase();
};

export const MembersTab: React.FC<MembersTabProps> = ({
  participation,
  members,
  leaderEmployee,
  facilitatorEmployee,
  mockConfig,
  onAddMember,
  onRemoveMember,
  onNavigateProfile,
}) => {
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingRemovalMember, setPendingRemovalMember] = useState<{ id: string; name: string } | null>(null);
  const [feedbackToast, setFeedbackToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Roster remains editable until the final Risalah submission is completed.
  const isLocked = !mockConfig.circleDataEditableUntilFinalSubmission;

  // Separate Leader from additional members (Existing business rules preserved 100%)
  const leaderId = leaderEmployee?.employeeId || participation.leaderEmployeeId;
  const facilitatorId = facilitatorEmployee?.employeeId || participation.facilitatorEmployeeId;

  const additionalMembers = members.filter(m => m.employee.employeeId !== leaderId);
  const totalMemberCount = 1 + additionalMembers.length; // 1 Leader + additional

  const filteredAdditionalMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return additionalMembers;
    return additionalMembers.filter(({ employee }) => {
      return (
        employee.namaLengkap.toLowerCase().includes(q) ||
        employee.nip.toLowerCase().includes(q) ||
        (employee.jabatan || '').toLowerCase().includes(q) ||
        employee.departemen.toLowerCase().includes(q)
      );
    });
  }, [additionalMembers, searchQuery]);

  const excludedEmployeeIds = [
    leaderId,
    facilitatorId,
    ...additionalMembers.map(m => m.employee.employeeId)
  ].filter(Boolean);

  const handleSelectEmployee = (emp: Employee) => {
    setIsAddModalOpen(false);

    if (emp.employeeId === leaderId) {
      setFeedbackToast({
        type: 'error',
        message: 'Circle Leader sudah termasuk dalam anggota Circle dan tidak dapat ditambahkan kembali.'
      });
      return;
    }

    if (emp.employeeId === facilitatorId) {
      setFeedbackToast({
        type: 'error',
        message: 'Facilitator berperan sebagai pembimbing (advisory) dan dipisahkan dari keanggotaan Circle.'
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
    <div className="space-y-5 text-[#241B2B]">
      {/* Main Unified Members Card */}
      <div className="rounded-2xl border border-[#E8E1EF] bg-white p-5 sm:p-7">
        {/* Card Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#E8E1EF]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="h-11 w-11 rounded-xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-2xl font-bold text-[#241B2B] font-heading truncate">
                Circle Members Management
              </h2>
              <p className="mt-0.5 text-xs text-[#756B7D]">
                Kelola anggota Circle, tetapkan peran, dan pantau kelengkapan data.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center rounded-full border border-[#E8E1EF] bg-[#F8F5FD] px-3.5 py-1.5 text-xs font-bold text-[#241B2B]">
              Total Anggota: {totalMemberCount}
            </span>

            {!isLocked ? (
              <button
                type="button"
                onClick={() => {
                  setFeedbackToast(null);
                  setIsAddModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#8B3FC7] hover:bg-[#762EAA] text-white py-2 px-4 text-xs font-semibold transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Member</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F8F5FC] border border-[#E8E1EF] text-xs font-semibold text-[#756B7D]">
                <Lock className="h-3.5 w-3.5 text-[#4B1C75]" />
                <span>Roster Terkunci</span>
              </span>
            )}
          </div>
        </div>

        {/* Governance Note Banner (Ube Purple) */}
        {isLocked && (
          <div className="mt-4 rounded-xl bg-[#F1EAF8] border border-[#E8E1EF] p-3.5 flex items-start gap-2.5 text-xs text-[#4B1C75]">
            <Lock className="h-4 w-4 text-[#4B1C75] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Final Submission Selesai:</strong> Perubahan anggota Circle kini terkunci. Perubahan pasca-final dilakukan melalui Komite AICON.
            </p>
          </div>
        )}

        {/* Feedback Toast */}
        {feedbackToast && (
          <div
            className={`mt-4 rounded-xl p-3 flex items-start justify-between gap-2 text-xs border ${
              feedbackToast.type === 'success'
                ? 'bg-[#E6F8EE] border-[#C6F0D8] text-[#14532D]'
                : 'bg-[#FDECEF] border-[#F5C6CB] text-[#DC4C5A]'
            }`}
          >
            <span className="font-medium">{feedbackToast.message}</span>
            <button
              type="button"
              onClick={() => setFeedbackToast(null)}
              className="text-xs font-bold hover:opacity-80 shrink-0"
              aria-label="Tutup pesan"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Designated Leadership Roles (Facilitator & Circle Leader — Managed in Circle Profile) */}
        <div className="mt-5 space-y-2.5">
          {/* Facilitator Card */}
          <div className="p-3.5 sm:p-4 rounded-xl border border-[#E8E1EF] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-full bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center text-xs font-bold shrink-0">
                {getInitials(facilitatorEmployee?.namaLengkap, facilitatorEmployee?.namaPanggilan)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs sm:text-sm font-bold text-[#241B2B] uppercase truncate">
                    {facilitatorEmployee?.namaLengkap || 'Belum ditetapkan'}
                  </span>
                  <span className="rounded-full bg-[#F1EAF8] text-[#4B1C75] px-2.5 py-0.5 text-[10.5px] font-semibold">
                    Facilitator
                  </span>
                </div>
                <div className="text-[11px] text-[#756B7D] mt-0.5 truncate">
                  <span className="font-mono">NIP: {facilitatorEmployee?.nip || '-'}</span>
                  <span className="mx-1.5 text-[#DDC9EB]">|</span>
                  <span className="uppercase">{facilitatorEmployee?.jabatan || 'Facilitator QCC'}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onNavigateProfile}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#756B7D] hover:text-[#32114E] transition-colors shrink-0 self-end sm:self-center"
            >
              <span>Dikelola di Circle Profile</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Circle Leader Card */}
          <div className="p-3.5 sm:p-4 rounded-xl border border-[#E8E1EF] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-full bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center text-xs font-bold shrink-0">
                {getInitials(leaderEmployee?.namaLengkap, leaderEmployee?.namaPanggilan)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs sm:text-sm font-bold text-[#241B2B] uppercase truncate">
                    {leaderEmployee?.namaLengkap || 'Belum ditetapkan'}
                  </span>
                  <span className="rounded-full bg-[#F1EAF8] text-[#4B1C75] px-2.5 py-0.5 text-[10.5px] font-semibold">
                    Circle Leader
                  </span>
                </div>
                <div className="text-[11px] text-[#756B7D] mt-0.5 truncate">
                  <span className="font-mono">NIP: {leaderEmployee?.nip || '-'}</span>
                  <span className="mx-1.5 text-[#DDC9EB]">|</span>
                  <span className="uppercase">{leaderEmployee?.jabatan || 'Circle Leader'}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onNavigateProfile}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#756B7D] hover:text-[#32114E] transition-colors shrink-0 self-end sm:self-center"
            >
              <span>Dikelola di Circle Profile</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Additional Circle Members Header + Search */}
        <div className="mt-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3.5">
            <h3 className="text-sm font-bold text-[#241B2B] font-heading">
              Additional Circle Members ({additionalMembers.length})
            </h3>

            {additionalMembers.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#756B7D]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari anggota..."
                  className="w-full rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] py-2 pl-9 pr-3 text-xs text-[#241B2B] placeholder-[#756B7D] focus:border-[#8B3FC7] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/20"
                />
              </div>
            )}
          </div>

          {additionalMembers.length === 0 ? (
            <div className="text-center p-8 rounded-xl border border-dashed border-[#DDC9EB] bg-[#F8F5FD]">
              <Users className="h-8 w-8 text-[#756B7D] mx-auto mb-2" />
              <p className="text-xs font-bold text-[#241B2B]">Belum ada anggota tambahan</p>
              <p className="text-[11.5px] text-[#756B7D] mt-0.5 mb-3">
                Tambahkan rekan kerja satu departemen untuk melengkapi roster Circle Anda.
              </p>
              {!isLocked && (
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#8B3FC7] hover:bg-[#762EAA] text-white py-2 px-4 text-xs font-semibold transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Pilih Karyawan</span>
                </button>
              )}
            </div>
          ) : filteredAdditionalMembers.length === 0 ? (
            <div className="text-center p-6 rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] text-xs text-[#756B7D]">
              Tidak ada anggota yang cocok dengan kata kunci &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <>
              {/* Desktop Table View (matching AICON 2027 Members Mockup) */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-[#E8E1EF]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8F5FC] border-b border-[#E8E1EF] text-[11.5px] font-bold text-[#756B7D]">
                      <th className="py-3 px-4 w-14">No.</th>
                      <th className="py-3 px-4">Nama Anggota</th>
                      <th className="py-3 px-4">NIP</th>
                      <th className="py-3 px-4">Unit Organisasi</th>
                      {!isLocked && <th className="py-3 px-4 text-right w-20">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E1EF] text-xs bg-white">
                    {filteredAdditionalMembers.map(({ employee }, index) => (
                      <tr key={employee.employeeId} className="hover:bg-[#F8F5FD] transition-colors">
                        <td className="py-3.5 px-4 font-mono text-[#756B7D]">{index + 1}.</td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="h-8 w-8 rounded-full bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center text-[11px] font-bold shrink-0">
                              {getInitials(employee.namaLengkap, employee.namaPanggilan)}
                            </div>
                            <span className="font-bold text-[#241B2B] uppercase">
                              {employee.namaLengkap}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-[#756B7D]">
                          NIP: {employee.nip}
                        </td>
                        <td className="py-3.5 px-4 text-[#756B7D] uppercase">
                          <span>{employee.jabatan || 'ANGGOTA'}</span>
                          <span className="mx-1.5 text-[#DDC9EB]">|</span>
                          <span className="font-medium text-[#241B2B]">{employee.departemen}</span>
                        </td>
                        {!isLocked && (
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setPendingRemovalMember({
                                  id: employee.employeeId,
                                  name: employee.namaLengkap
                                })
                              }
                              className="inline-flex items-center justify-center p-1.5 rounded-lg text-[#DC4C5A] hover:bg-[#FDECEF] transition-colors"
                              title={`Hapus ${employee.namaLengkap}`}
                              aria-label={`Hapus ${employee.namaLengkap}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List View (matching Mobile App Members Mockup) */}
              <div className="md:hidden space-y-2.5">
                {filteredAdditionalMembers.map(({ employee }) => (
                  <div
                    key={employee.employeeId}
                    className="p-3.5 rounded-xl border border-[#E8E1EF] bg-white flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-full bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center text-xs font-bold shrink-0">
                        {getInitials(employee.namaLengkap, employee.namaPanggilan)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#241B2B] uppercase truncate">
                          {employee.namaLengkap}
                        </p>
                        <p className="text-[11px] font-mono text-[#756B7D] mt-0.5">
                          NIP: {employee.nip}
                        </p>
                        <p className="text-[10.5px] text-[#756B7D] uppercase truncate mt-0.5">
                          {employee.jabatan || 'Anggota'} · {employee.departemen}
                        </p>
                      </div>
                    </div>

                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() =>
                          setPendingRemovalMember({
                            id: employee.employeeId,
                            name: employee.namaLengkap
                          })
                        }
                        className="p-2 rounded-lg text-[#DC4C5A] hover:bg-[#FDECEF] transition-colors shrink-0"
                        title={`Hapus ${employee.namaLengkap}`}
                        aria-label={`Hapus ${employee.namaLengkap}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Search & Add Employee Modal */}
      <EmployeeSearchModal
        isOpen={isAddModalOpen}
        title="Tambah Anggota Circle"
        subtitle="Pilih karyawan dari master SDM. Circle Leader dan Facilitator otomatis dikecualikan."
        departmentFilter={participation.departemen}
        roleTarget="member"
        excludeEmployeeIds={excludedEmployeeIds}
        onSelect={handleSelectEmployee}
        onClose={() => setIsAddModalOpen(false)}
      />

      {/* Confirm Member Removal Dialog */}
      {pendingRemovalMember && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#241B2B]/55"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E8E1EF] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between pb-3 border-b border-[#E8E1EF]">
              <div className="flex items-center gap-2 text-[#DC4C5A] font-bold text-base">
                <AlertCircle className="h-5 w-5" />
                <span>Hapus Anggota Circle</span>
              </div>
              <button
                type="button"
                onClick={() => setPendingRemovalMember(null)}
                className="text-[#756B7D] hover:text-[#241B2B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-4 text-xs sm:text-sm text-[#756B7D] leading-relaxed">
              Apakah Anda yakin ingin menghapus <strong className="text-[#241B2B]">{pendingRemovalMember.name}</strong> dari daftar anggota Circle?
            </p>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPendingRemovalMember(null)}
                className="px-4 py-2 text-xs font-semibold text-[#4B1C75] border border-[#DDC9EB] hover:bg-[#F8F5FC] rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmRemoval}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#DC4C5A] hover:bg-[#C13947] rounded-xl"
              >
                Konfirmasi Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MembersTab;
