import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  X,
  User,
  Users,
  Check,
  Building2,
  Briefcase,
  ArrowRight,
  ArrowRightLeft,
  Loader2,
  Database,
  CheckSquare
} from 'lucide-react';
import { Employee } from '../../types/circle';
import {
  circleService,
  CircleRoleTarget,
  evaluateRoleEligibility
} from '../../services/circleService';
import { gasSearchEmployees, isGasBackendConfigured } from '../../services/gasApi';
import { UbeLoadingState } from '../common/UbeLoadingState';

export interface AssignedRoleInfo {
  roleKey: CircleRoleTarget;
  roleLabel: string;
}

interface EmployeeSearchModalProps {
  isOpen: boolean;
  title: string;
  subtitle: string;
  departmentFilter?: string;
  roleTarget?: CircleRoleTarget;
  assignedEmployees?: Record<string, AssignedRoleInfo>;
  excludeEmployeeIds?: string[];
  onSelect: (employee: Employee) => void;
  onClose: () => void;
}

export const EmployeeSearchModal: React.FC<EmployeeSearchModalProps> = ({
  isOpen,
  title,
  subtitle,
  departmentFilter,
  roleTarget,
  assignedEmployees = {},
  excludeEmployeeIds = [],
  onSelect,
  onClose
}) => {
  const [query, setQuery] = useState('');
  const [selectedCandidate, setSelectedCandidate] = useState<Employee | null>(null);
  const [remoteEmployees, setRemoteEmployees] = useState<Employee[] | null>(null);
  const [remoteSource, setRemoteSource] = useState<string | null>(null);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);

  const isCloudConnected = isGasBackendConfigured();

  // Reset highlighted candidate when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setSelectedCandidate(null);
      setQuery('');
    }
  }, [isOpen]);

  // Jika Google Sheets Backend aktif, cari langsung ke sheet "Personal Profile"
  useEffect(() => {
    if (!isOpen || !isCloudConnected) {
      setRemoteEmployees(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setRemoteLoading(true);
      setRemoteError(null);
      const res = await gasSearchEmployees({
        query,
        departemen: departmentFilter,
        limit: 60
      });
      if (cancelled) return;
      setRemoteLoading(false);
      if (res.ok && res.data) {
        setRemoteEmployees(res.data.employees);
        setRemoteSource(res.data.source || 'Personal Profile');
      } else {
        setRemoteError(res.error || 'Gagal memuat data karyawan dari Personal Profile.');
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, isCloudConnected, query, departmentFilter]);

  const filteredEmployees = useMemo(() => {
    let list = isCloudConnected && remoteEmployees !== null
      ? remoteEmployees
      : circleService.searchEmployees(query, departmentFilter);
    if (excludeEmployeeIds && excludeEmployeeIds.length > 0) {
      list = list.filter(emp => !excludeEmployeeIds.includes(emp.employeeId));
    }
    return list;
  }, [isCloudConnected, remoteEmployees, query, departmentFilter, excludeEmployeeIds]);

  const handleClose = () => {
    setQuery('');
    setSelectedCandidate(null);
    onClose();
  };

  const handleConfirmSelection = () => {
    if (!selectedCandidate) return;
    const chosen = selectedCandidate;
    setQuery('');
    setSelectedCandidate(null);
    onSelect(chosen);
  };

  const roleFooterLabel =
    roleTarget === 'leader'
      ? 'Circle Leader'
      : roleTarget === 'facilitator'
      ? 'Facilitator'
      : roleTarget === 'deptHead'
      ? 'Department Head'
      : roleTarget === 'member'
      ? 'Anggota Circle'
      : 'Karyawan';

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-[#211333]/55"
    >
      <div className="relative w-full max-w-2xl overflow-hidden rounded-t-3xl sm:rounded-[22px] border border-[#E8E0EF] bg-white p-5 sm:p-6 shadow-[0_20px_50px_-14px_rgba(33,19,51,0.3)] max-h-[90vh] sm:max-h-[88vh] flex flex-col">
        {/* Decorative lavender accent wave (top-right, matching mockup) */}
        <div
          className="pointer-events-none hidden sm:block absolute -top-10 -right-10 h-28 w-44 rounded-full bg-[#A34BE0]/18"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none hidden sm:block absolute -top-14 -right-6 h-24 w-32 rounded-full bg-[#7626A8]/25"
          aria-hidden="true"
        />

        {/* Header */}
        <div className="relative z-10 flex items-start justify-between gap-3 pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-[#F2E8FC] text-[#541A83] flex items-center justify-center shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg sm:text-xl font-bold text-[#211333] font-heading truncate">
                {title}
              </h3>
              <p className="text-xs text-[#746A80] mt-0.5 truncate">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-[#746A80] hover:bg-[#F2E8FC] hover:text-[#541A83] transition-colors shrink-0"
            aria-label="Tutup jendela pencarian"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Soft Lavender SDM Policy Banner */}
        <div className="relative z-10 rounded-xl bg-[#F4ECFD] border border-[#E8E0EF] px-3.5 py-2.5 text-xs space-y-1">
          <div className="flex items-center gap-2 font-bold text-[#211333]">
            <CheckSquare className="h-4 w-4 text-[#541A83] shrink-0" />
            <span>
              Pastikan nama {roleFooterLabel} ditetapkan sesuai data SDM.
            </span>
          </div>
          <p className="text-[11px] text-[#746A80] leading-relaxed flex items-center gap-1.5 flex-wrap">
            <Database className="h-3.5 w-3.5 text-[#7626A8] shrink-0" />
            {isCloudConnected ? (
              <>
                <span>
                  Sumber data: Master Karyawan (<strong className="text-[#211333]">{remoteSource || 'Personal Profile'}</strong>) yang terhubung dengan sistem.
                </span>
                {remoteLoading && <Loader2 className="h-3 w-3 animate-spin text-[#7626A8]" />}
              </>
            ) : (
              <span>
                Sumber data: Master Karyawan (<strong className="text-[#211333]">Personal Profile</strong>) lokal.
              </span>
            )}
          </p>
          {remoteError && (
            <p className="text-[11px] text-[#DC4C5A] font-medium">{remoteError}</p>
          )}
        </div>

        {/* Search Input & Department Info Row */}
        <div className="relative z-10 pt-3 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9B90A8]" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari berdasarkan nama karyawan atau NIP..."
              className="w-full rounded-xl border border-[#E8E0EF] bg-white py-2.5 pl-10 pr-4 text-xs sm:text-sm text-[#211333] placeholder-[#9B90A8] focus:border-[#7626A8] focus:outline-none focus:ring-2 focus:ring-[#A34BE0]/20"
            />
          </div>

          <div className="mt-2.5 flex items-center justify-between text-xs text-[#746A80] px-0.5 flex-wrap gap-1.5">
            {departmentFilter ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#541A83]">
                <Building2 className="h-3.5 w-3.5 text-[#7626A8]" />
                <span>
                  Departemen: <strong className="text-[#211333]">{departmentFilter}</strong>
                </span>
              </span>
            ) : (
              <span className="text-[#B87A0B] bg-[#FEF6E6] px-2.5 py-0.5 rounded-full text-[11px] font-medium">
                Semua Departemen
              </span>
            )}
            <span className="text-[11.5px] font-medium text-[#746A80]">
              {filteredEmployees.length} karyawan ditemukan
            </span>
          </div>
        </div>

        {/* Employee Cards List */}
        <div className="relative z-10 flex-1 overflow-y-auto space-y-2 py-1.5 pr-1">
          {remoteLoading ? (
            <UbeLoadingState
              variant="inline"
              title="Memuat Data Karyawan..."
              subtitle="Mengambil direktori terbaru dari sheet Personal Profile"
            />
          ) : filteredEmployees.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#746A80] bg-[#FAF8FC] rounded-xl border border-dashed border-[#D8CCE6] p-4">
              <User className="h-8 w-8 mx-auto text-[#9B90A8] mb-2" />
              <p className="font-bold text-[#211333]">Tidak ada karyawan yang sesuai</p>
              <p className="mt-1 text-[11px] text-[#746A80]">
                {departmentFilter
                  ? `Tidak ada karyawan pada Departemen "${departmentFilter}" yang cocok dengan pencarian.`
                  : 'Coba gunakan kata kunci nama atau NIP yang lain.'}
              </p>
            </div>
          ) : (
            filteredEmployees.map((emp) => {
              const assigned = assignedEmployees[emp.employeeId];
              const isCurrentRole = Boolean(assigned && assigned.roleKey === roleTarget);
              const isOtherRole = Boolean(assigned && assigned.roleKey !== roleTarget);
              const isHighlighted = selectedCandidate?.employeeId === emp.employeeId;
              const eligibility = roleTarget ? evaluateRoleEligibility(emp, roleTarget) : null;

              return (
                <button
                  key={emp.employeeId}
                  type="button"
                  disabled={isCurrentRole}
                  onClick={() => setSelectedCandidate(emp)}
                  onDoubleClick={() => {
                    if (!isCurrentRole) {
                      setQuery('');
                      setSelectedCandidate(null);
                      onSelect(emp);
                    }
                  }}
                  className={`w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-colors ${
                    isHighlighted
                      ? 'border-[#A34BE0] bg-[#F8F2FD]'
                      : isCurrentRole
                      ? 'border-[#D5BBEF] bg-[#FAF8FC] opacity-80 cursor-not-allowed'
                      : 'border-[#E8E0EF] bg-white hover:border-[#C8B1E4] hover:bg-[#FCF9FE]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Initials Avatar */}
                    <div className="h-10 w-10 rounded-full bg-[#EFE5FB] text-[#541A83] flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                      {emp.namaPanggilan.substring(0, 2).toUpperCase()}
                    </div>

                    <div className="min-w-0">
                      {/* Name + NIP */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-[#211333] uppercase tracking-tight">
                          {emp.namaLengkap}
                        </span>
                        <span className="font-mono text-[10.5px] sm:text-[11px] font-semibold text-[#211333] bg-[#F5F1FA] px-2 py-0.5 rounded-md">
                          NIP. {emp.nip}
                        </span>
                      </div>

                      {/* Badges Row: Level + Status + Role Info */}
                      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                        {emp.levelJabatan && (
                          <span className="text-[10px] font-semibold text-[#541A83] bg-[#F2E8FC] px-2 py-0.5 rounded-md">
                            Level: {emp.levelJabatan}
                          </span>
                        )}
                        <span className="text-[10px] font-semibold text-[#16A36A] bg-[#E6F8EE] px-2 py-0.5 rounded-md">
                          Status: Aktif
                        </span>
                        {eligibility?.isCompliant && (
                          <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#16A36A] bg-[#E6F8EE] px-2 py-0.5 rounded-md">
                            <Check className="h-2.5 w-2.5" />
                            Level Sesuai
                          </span>
                        )}
                        {isCurrentRole && assigned && (
                          <span className="text-[10px] font-bold text-[#541A83] bg-[#E8D2FA] px-2 py-0.5 rounded-md">
                            Terpilih: {assigned.roleLabel}
                          </span>
                        )}
                        {isOtherRole && assigned && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#B87A0B] bg-[#FEF6E6] px-2 py-0.5 rounded-md">
                            <ArrowRightLeft className="h-2.5 w-2.5" />
                            Saat ini: {assigned.roleLabel}
                          </span>
                        )}
                      </div>

                      {/* Org & Position Details (Desktop) */}
                      <div className="hidden sm:flex mt-1.5 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#746A80]">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#211333]">
                          <Building2 className="h-3 w-3 text-[#7626A8]" />
                          Dept: {emp.departemen}
                        </span>
                        <span>Div: {emp.divisi}</span>
                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="h-3 w-3 text-[#9B90A8]" />
                          Sub Div: {emp.subDivisi}
                        </span>
                      </div>
                      {emp.jabatan && (
                        <div className="hidden sm:block mt-0.5 text-[10.5px] font-medium text-[#746A80] uppercase truncate">
                          {emp.jabatan}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Selection Pill (Desktop) / Radio Circle (Mobile) */}
                  <div className="shrink-0">
                    {/* Desktop Pill */}
                    <span
                      className={`hidden sm:inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                        isHighlighted || isCurrentRole
                          ? 'border-[#A34BE0] bg-[#EFE5FB] text-[#541A83]'
                          : 'border-[#E8E0EF] bg-white text-[#211333]'
                      }`}
                    >
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                          isHighlighted || isCurrentRole
                            ? 'border-[#541A83]'
                            : 'border-[#C8BBD6]'
                        }`}
                      >
                        {(isHighlighted || isCurrentRole) && (
                          <span className="h-2 w-2 rounded-full bg-[#541A83]" />
                        )}
                      </span>
                      <span>{isHighlighted || isCurrentRole ? 'Dipilih' : 'Pilih Karyawan'}</span>
                    </span>

                    {/* Mobile Radio Circle */}
                    <span
                      className={`sm:hidden flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                        isHighlighted || isCurrentRole
                          ? 'border-[#541A83]'
                          : 'border-[#C8BBD6]'
                      }`}
                    >
                      {(isHighlighted || isCurrentRole) && (
                        <span className="h-2.5 w-2.5 rounded-full bg-[#541A83]" />
                      )}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Confirm Action Bar (100% Mockup Match) */}
        <div className="relative z-10 pt-3.5 mt-2 border-t border-[#EFEBF5] flex items-center justify-between gap-3">
          <span className="hidden sm:inline text-xs text-[#746A80]">
            Pilih 1 (satu) karyawan sebagai {roleFooterLabel}.
          </span>
          <div className="flex w-full sm:w-auto items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 sm:flex-none rounded-xl border border-[#D8CCE6] bg-white hover:bg-[#F8F5FC] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#541A83] transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!selectedCandidate}
              onClick={handleConfirmSelection}
              className="flex-2 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-[#6A1B9A] hover:bg-[#541A83] disabled:bg-[#D8CCE6] disabled:cursor-not-allowed text-white px-5 py-2.5 text-xs sm:text-sm font-semibold transition-colors"
            >
              <span>Pilih {roleFooterLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmployeeSearchModal;
