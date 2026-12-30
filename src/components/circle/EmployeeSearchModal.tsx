import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  X,
  User,
  Users,
  Check,
  Building2,
  ArrowRight,
  ArrowRightLeft,
  Loader2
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
  multiSelect?: boolean;
  maxSelections?: number;
  onSelect: (employee: Employee) => void;
  onSelectMultiple?: (employees: Employee[]) => void;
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
  multiSelect = false,
  maxSelections = 11,
  onSelect,
  onSelectMultiple,
  onClose
}) => {
  const [query, setQuery] = useState('');
  const [selectedCandidate, setSelectedCandidate] = useState<Employee | null>(null);
  const [selectedCandidates, setSelectedCandidates] = useState<Employee[]>([]);
  const [remoteEmployees, setRemoteEmployees] = useState<Employee[] | null>(null);
  const [remoteSource, setRemoteSource] = useState<string | null>(null);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);

  const isCloudConnected = isGasBackendConfigured();

  // Reset highlighted candidate(s) when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setSelectedCandidate(null);
      setSelectedCandidates([]);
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
    if (roleTarget === 'leader') {
      list = list.filter(emp => {
        const levelNorm = String(emp.levelJabatan || '').trim().toLowerCase();
        const isOperatorLevel =
          levelNorm.includes('operator') ||
          levelNorm.includes('pelaksana') ||
          levelNorm.includes('helper');
        return !isOperatorLevel;
      });
    } else if (roleTarget === 'facilitator') {
      list = list.filter(emp => {
        const levelNorm = String(emp.levelJabatan || '').trim().toLowerCase();
        if (!levelNorm) return false;
        const isBelowSeksi =
          levelNorm.includes('operator') ||
          levelNorm.includes('pelaksana') ||
          levelNorm.includes('helper') ||
          levelNorm.includes('sub seksi') ||
          levelNorm.includes('sub-seksi') ||
          levelNorm.includes('subseksi') ||
          levelNorm.includes('staff');
        return !isBelowSeksi;
      });
    }
    return list;
  }, [isCloudConnected, remoteEmployees, query, departmentFilter, excludeEmployeeIds, roleTarget]);

  const handleClose = () => {
    setQuery('');
    setSelectedCandidate(null);
    setSelectedCandidates([]);
    onClose();
  };

  const toggleMultiCandidate = (emp: Employee) => {
    setSelectedCandidates(prev => {
      const exists = prev.some(item => item.employeeId === emp.employeeId);
      if (exists) {
        return prev.filter(item => item.employeeId !== emp.employeeId);
      }
      if (prev.length >= maxSelections) {
        return prev;
      }
      return [...prev, emp];
    });
  };

  const handleConfirmSelection = () => {
    if (multiSelect) {
      if (selectedCandidates.length === 0) return;
      const chosenList = [...selectedCandidates];
      setQuery('');
      setSelectedCandidates([]);
      setSelectedCandidate(null);
      if (onSelectMultiple) {
        onSelectMultiple(chosenList);
      } else {
        chosenList.forEach(emp => onSelect(emp));
      }
      return;
    }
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
      : roleTarget === 'member'
      ? 'Anggota Circle'
      : 'Karyawan';

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-[#241B2B]/55"
    >
      <div className="relative w-full max-w-2xl overflow-hidden rounded-t-3xl sm:rounded-[22px] border border-[#E8E1EF] bg-white p-5 sm:p-6 shadow-[0_20px_50px_-14px_rgba(33,19,51,0.3)] max-h-[90vh] sm:max-h-[88vh] flex flex-col">
        {/* Decorative lavender accent wave (top-right, matching mockup) */}
        <div
          className="pointer-events-none hidden sm:block absolute -top-10 -right-10 h-28 w-44 rounded-full bg-[#4B1C75]/18"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none hidden sm:block absolute -top-14 -right-6 h-24 w-32 rounded-full bg-[#4B1C75]/25"
          aria-hidden="true"
        />

        {/* Header */}
        <div className="relative z-10 flex items-start justify-between gap-3 pb-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center shrink-0">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg sm:text-xl font-bold text-[#241B2B] font-heading truncate">
                {title}
              </h3>
              <p className="text-xs text-[#756B7D] mt-0.5 truncate">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors shrink-0"
            aria-label="Tutup jendela pencarian"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search Input & Department Info Row */}
        <div className="relative z-10 pt-3 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#756B7D]" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari berdasarkan nama karyawan atau NIP..."
              className="w-full rounded-xl border border-[#E8E1EF] bg-white py-2.5 pl-10 pr-4 text-xs sm:text-sm text-[#241B2B] placeholder-[#756B7D] focus:border-[#8B3FC7] focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/20"
            />
          </div>

          <div className="mt-2.5 flex items-center justify-between text-xs text-[#756B7D] px-0.5 flex-wrap gap-1.5">
            {departmentFilter ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#4B1C75]">
                <Building2 className="h-3.5 w-3.5 text-[#4B1C75]" />
                <span>
                  Departemen: <strong className="text-[#241B2B]">{departmentFilter}</strong>
                </span>
              </span>
            ) : (
              <span className="text-[#B87A0B] bg-[#FEF6E6] px-2.5 py-0.5 rounded-full text-[11px] font-medium">
                Semua Departemen
              </span>
            )}
            <span className="text-[11.5px] font-medium text-[#756B7D]">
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
            <div className="py-10 text-center text-xs text-[#756B7D] bg-[#F8F5FD] rounded-xl border border-dashed border-[#DDC9EB] p-4">
              <User className="h-8 w-8 mx-auto text-[#756B7D] mb-2" />
              <p className="font-bold text-[#241B2B]">Tidak ada karyawan yang sesuai</p>
              <p className="mt-1 text-[11px] text-[#756B7D]">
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
              const isMultiSelected =
                multiSelect &&
                selectedCandidates.some(item => item.employeeId === emp.employeeId);
              const isHighlighted = multiSelect
                ? isMultiSelected
                : selectedCandidate?.employeeId === emp.employeeId;
              const isLimitReached =
                multiSelect && !isMultiSelected && selectedCandidates.length >= maxSelections;
              const isCardDisabled = multiSelect
                ? isCurrentRole || isOtherRole || isLimitReached
                : isCurrentRole;
              const eligibility = roleTarget ? evaluateRoleEligibility(emp, roleTarget) : null;

              return (
                <button
                  key={emp.employeeId}
                  type="button"
                  disabled={isCardDisabled}
                  onClick={() => {
                    if (multiSelect) {
                      toggleMultiCandidate(emp);
                    } else {
                      setSelectedCandidate(emp);
                    }
                  }}
                  onDoubleClick={() => {
                    if (!multiSelect && !isCurrentRole) {
                      setQuery('');
                      setSelectedCandidate(null);
                      onSelect(emp);
                    }
                  }}
                  className={`w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-colors ${
                    isHighlighted
                      ? 'border-[#4B1C75] bg-[#F1EAF8]'
                      : isCardDisabled
                      ? 'border-[#DDC9EB] bg-[#F8F5FD] opacity-75 cursor-not-allowed'
                      : 'border-[#E8E1EF] bg-white hover:border-[#8B3FC7] hover:bg-[#F8F5FD]'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Initials Avatar */}
                    <div className="h-10 w-10 rounded-full bg-[#F1EAF8] text-[#4B1C75] flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                      {emp.namaPanggilan.substring(0, 2).toUpperCase()}
                    </div>

                    <div className="min-w-0">
                      {/* Name + NIP */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-[#241B2B] uppercase tracking-tight">
                          {emp.namaLengkap}
                        </span>
                        <span className="font-mono text-[10.5px] sm:text-[11px] font-semibold text-[#241B2B] bg-[#F8F5FD] px-2 py-0.5 rounded-md">
                          NIP. {emp.nip}
                        </span>
                      </div>

                      {/* Badges Row: Level + Status + Role Info */}
                      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                        {emp.levelJabatan && (
                          <span className="text-[10px] font-semibold text-[#4B1C75] bg-[#F1EAF8] px-2 py-0.5 rounded-md">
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
                          <span className="text-[10px] font-bold text-[#4B1C75] bg-[#DDC9EB] px-2 py-0.5 rounded-md">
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
                    </div>
                  </div>

                  {/* Right Selection Pill (Desktop) / Checkbox or Radio Circle (Mobile) */}
                  <div className="shrink-0">
                    {/* Desktop Pill */}
                    <span
                      className={`hidden sm:inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                        isHighlighted || isCurrentRole
                          ? 'border-[#4B1C75] bg-[#F1EAF8] text-[#4B1C75]'
                          : 'border-[#E8E1EF] bg-white text-[#241B2B]'
                      }`}
                    >
                      {multiSelect ? (
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded border ${
                            isHighlighted || isCurrentRole
                              ? 'border-[#4B1C75] bg-[#4B1C75] text-white'
                              : 'border-[#DDC9EB] bg-white'
                          }`}
                        >
                          {(isHighlighted || isCurrentRole) && <Check className="h-3 w-3" />}
                        </span>
                      ) : (
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                            isHighlighted || isCurrentRole
                              ? 'border-[#4B1C75]'
                              : 'border-[#DDC9EB]'
                          }`}
                        >
                          {(isHighlighted || isCurrentRole) && (
                            <span className="h-2 w-2 rounded-full bg-[#4B1C75]" />
                          )}
                        </span>
                      )}
                      <span>
                        {isHighlighted || isCurrentRole
                          ? 'Dipilih'
                          : isLimitReached
                          ? 'Kuota Penuh'
                          : 'Pilih Karyawan'}
                      </span>
                    </span>

                    {/* Mobile Indicator */}
                    {multiSelect ? (
                      <span
                        className={`sm:hidden flex h-5 w-5 items-center justify-center rounded border-2 ${
                          isHighlighted || isCurrentRole
                            ? 'border-[#4B1C75] bg-[#4B1C75] text-white'
                            : 'border-[#DDC9EB] bg-white'
                        }`}
                      >
                        {(isHighlighted || isCurrentRole) && <Check className="h-3.5 w-3.5" />}
                      </span>
                    ) : (
                      <span
                        className={`sm:hidden flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                          isHighlighted || isCurrentRole
                            ? 'border-[#4B1C75]'
                            : 'border-[#DDC9EB]'
                        }`}
                      >
                        {(isHighlighted || isCurrentRole) && (
                          <span className="h-2.5 w-2.5 rounded-full bg-[#4B1C75]" />
                        )}
                      </span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Confirm Action Bar (100% Mockup Match) */}
        <div className="relative z-10 pt-3.5 mt-2 border-t border-[#E8E1EF] flex flex-wrap items-center justify-between gap-3">
          {multiSelect ? (
            <div className="flex items-center gap-2 text-xs text-[#756B7D]">
              <span>
                Dipilih:{' '}
                <strong className="text-[#4B1C75]">
                  {selectedCandidates.length} / {maxSelections}
                </strong>{' '}
                slot tersisa
              </span>
              {selectedCandidates.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedCandidates([])}
                  className="text-[11px] font-semibold text-[#8B3FC7] hover:underline"
                >
                  Reset
                </button>
              )}
            </div>
          ) : (
            <span className="hidden sm:inline text-xs text-[#756B7D]">
              Pilih 1 (satu) karyawan sebagai {roleFooterLabel}.
            </span>
          )}
          <div className="flex w-full sm:w-auto items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={handleClose}
              className="flex-1 sm:flex-none rounded-xl border border-[#DDC9EB] bg-white hover:bg-[#F8F5FC] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#4B1C75] transition-colors"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={multiSelect ? selectedCandidates.length === 0 : !selectedCandidate}
              onClick={handleConfirmSelection}
              className="flex-2 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] disabled:bg-[#E8E1EF] disabled:cursor-not-allowed text-white px-5 py-2.5 text-xs sm:text-sm font-semibold transition-colors"
            >
              <span>
                {multiSelect
                  ? selectedCandidates.length > 0
                    ? `Tambahkan ${selectedCandidates.length} Anggota`
                    : `Pilih ${roleFooterLabel}`
                  : `Pilih ${roleFooterLabel}`}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmployeeSearchModal;
