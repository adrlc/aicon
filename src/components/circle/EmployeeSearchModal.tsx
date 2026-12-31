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
  RefreshCw
} from 'lucide-react';
import { Employee } from '../../types/circle';
import {
  circleService,
  CircleRoleTarget,
  evaluateRoleEligibility
} from '../../services/circleService';
import {
  getEmployeeDirectoryCached,
  isGasBackendConfigured,
  type GasResponse
} from '../../services/gasApi';
import { CACHE_KEYS, getCachedSync } from '../../services/dataCache';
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
  selectionMode?: 'single' | 'multiple';
  currentTotalCircle?: number;
  maxTotalCircle?: number;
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
  selectionMode = 'single',
  currentTotalCircle = 0,
  maxTotalCircle = 12,
  onSelect,
  onSelectMultiple,
  onClose
}) => {
  const isMulti = selectionMode === 'multiple';
  const [query, setQuery] = useState('');
  const [selectedCandidate, setSelectedCandidate] = useState<Employee | null>(null);
  const [pendingSelectedMembers, setPendingSelectedMembers] = useState<Employee[]>([]);
  const isCloudConnected = isGasBackendConfigured();

  const readCachedEmployees = (): Employee[] | null => {
    const cached = getCachedSync<GasResponse<{ source?: string; total?: number; employees: Employee[] }>>(
      CACHE_KEYS.EMPLOYEES_DIRECTORY
    );
    return cached?.ok && cached.data?.employees ? cached.data.employees : null;
  };

  const [remoteEmployees, setRemoteEmployees] = useState<Employee[] | null>(() =>
    isCloudConnected ? readCachedEmployees() : null
  );
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteRefreshing, setRemoteRefreshing] = useState(false);

  // Reset highlighted candidate & multi-select draft when modal closes
  useEffect(() => {
    if (!isOpen) {
      setSelectedCandidate(null);
      setPendingSelectedMembers([]);
      setQuery('');
    }
  }, [isOpen]);

  // Fetch-Once Personal Profile Directory: loads ONCE and caches for 15 min.
  // Subsequent opens (Leader -> Anggota -> Facilitator) & search keystrokes make ZERO network calls.
  useEffect(() => {
    if (!isOpen || !isCloudConnected) {
      return;
    }

    const syncHit = readCachedEmployees();
    if (syncHit) {
      setRemoteEmployees(syncHit);
      setRemoteLoading(false);
      return;
    }

    let cancelled = false;
    setRemoteLoading(true);
    void getEmployeeDirectoryCached().then((res) => {
      if (cancelled) return;
      setRemoteLoading(false);
      if (res.ok && res.data?.employees) {
        setRemoteEmployees(res.data.employees);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isOpen, isCloudConnected]);

  const handleManualRefreshDirectory = async () => {
    if (!isCloudConnected || remoteRefreshing) return;
    setRemoteRefreshing(true);
    try {
      const res = await getEmployeeDirectoryCached({ forceRefresh: true });
      if (res.ok && res.data?.employees) {
        setRemoteEmployees(res.data.employees);
      }
    } finally {
      setRemoteRefreshing(false);
    }
  };

  const filteredEmployees = useMemo(() => {
    let list =
      isCloudConnected && remoteEmployees !== null
        ? remoteEmployees
        : circleService.searchEmployees('', undefined);

    // 100% Client-side Department filter (fallback to all if dept has no match)
    const deptNorm = String(departmentFilter || '').trim().toLowerCase();
    if (deptNorm) {
      const deptMatches = list.filter(
        (emp) => String(emp.departemen || '').trim().toLowerCase() === deptNorm
      );
      if (deptMatches.length > 0) {
        list = deptMatches;
      }
    }

    // 100% Client-side Search query filter (Nama, Panggilan, NIP, Departemen, Jabatan)
    const qNorm = query.trim().toLowerCase();
    if (qNorm) {
      list = list.filter(
        (emp) =>
          String(emp.nip || '').toLowerCase().includes(qNorm) ||
          String(emp.namaLengkap || '').toLowerCase().includes(qNorm) ||
          String(emp.namaPanggilan || '').toLowerCase().includes(qNorm) ||
          String(emp.departemen || '').toLowerCase().includes(qNorm) ||
          String(emp.jabatan || '').toLowerCase().includes(qNorm)
      );
    }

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

  const pendingIdSet = useMemo(
    () => new Set(pendingSelectedMembers.map(e => e.employeeId)),
    [pendingSelectedMembers]
  );

  const remainingSlots = Math.max(0, maxTotalCircle - currentTotalCircle);
  const selectedCount = pendingSelectedMembers.length;
  const projectedTotal = currentTotalCircle + selectedCount;
  const isAtMaxCapacity = projectedTotal >= maxTotalCircle;

  const handleToggleMultiCandidate = (emp: Employee) => {
    if (!isMulti) return;
    if (assignedEmployees[emp.employeeId]) return;

    setPendingSelectedMembers(prev => {
      const exists = prev.some(item => item.employeeId === emp.employeeId);
      if (exists) {
        return prev.filter(item => item.employeeId !== emp.employeeId);
      }
      if (currentTotalCircle + prev.length >= maxTotalCircle) {
        return prev;
      }
      return [...prev, emp];
    });
  };

  const handleClose = () => {
    setQuery('');
    setSelectedCandidate(null);
    setPendingSelectedMembers([]);
    onClose();
  };

  const handleConfirmSelection = () => {
    if (isMulti) {
      if (pendingSelectedMembers.length === 0) return;
      const batch = [...pendingSelectedMembers];
      setQuery('');
      setPendingSelectedMembers([]);
      if (onSelectMultiple) {
        onSelectMultiple(batch);
      } else {
        batch.forEach(emp => onSelect(emp));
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
            <div className="flex items-center gap-2">
              <span className="text-[11.5px] font-medium text-[#756B7D]">
                {filteredEmployees.length} karyawan ditemukan
              </span>
              {isCloudConnected && (
                <button
                  type="button"
                  onClick={() => void handleManualRefreshDirectory()}
                  disabled={remoteRefreshing || remoteLoading}
                  title="Muat ulang daftar karyawan dari Personal Profile"
                  aria-label="Muat ulang daftar karyawan"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#D6C9E8] bg-white text-[#4A1D7E] hover:bg-[#F3EFF8] disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${remoteRefreshing ? 'animate-spin' : ''}`}
                  />
                </button>
              )}
            </div>
          </div>

          {/* Search-Safe Multi-Select Active Selection Bar */}
          {isMulti && selectedCount > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D6C9E8] bg-[#F3EFF8] px-3 py-2 text-xs">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <span className="font-bold text-[#4A1D7E]">
                  {selectedCount} karyawan dipilih
                </span>
                <span className="text-[#5B3E82]">
                  • Total Circle: <strong>{projectedTotal} / {maxTotalCircle}</strong>
                </span>
                {isAtMaxCapacity && (
                  <span className="rounded-full bg-[#4A1D7E] px-2 py-0.5 text-[10px] font-bold text-white">
                    Maks. {maxTotalCircle} tercapai
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPendingSelectedMembers([])}
                className="text-[11px] font-semibold text-[#4A1D7E] hover:underline cursor-pointer shrink-0"
              >
                Bersihkan Pilihan
              </button>
            </div>
          )}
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
              const isCheckedMulti = isMulti && pendingIdSet.has(emp.employeeId);
              const isDisabledMulti =
                isMulti && (Boolean(assigned) || (!isCheckedMulti && isAtMaxCapacity));
              const isHighlighted = isMulti
                ? isCheckedMulti
                : selectedCandidate?.employeeId === emp.employeeId;
              const isRowDisabled = isMulti ? isDisabledMulti : isCurrentRole;
              const eligibility = roleTarget ? evaluateRoleEligibility(emp, roleTarget) : null;

              const multiAssignedLabel = assigned
                ? assigned.roleKey === 'leader'
                  ? 'Leader'
                  : assigned.roleKey === 'facilitator'
                  ? 'Facilitator'
                  : 'Sudah di Tim'
                : null;

              return (
                <button
                  key={emp.employeeId}
                  type="button"
                  disabled={isRowDisabled}
                  onClick={() => {
                    if (isMulti) {
                      handleToggleMultiCandidate(emp);
                    } else {
                      setSelectedCandidate(emp);
                    }
                  }}
                  onDoubleClick={() => {
                    if (!isMulti && !isCurrentRole) {
                      setQuery('');
                      setSelectedCandidate(null);
                      onSelect(emp);
                    }
                  }}
                  className={`w-full text-left flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition-colors ${
                    isHighlighted
                      ? 'border-[#5B3E82] bg-[#FAF8FC]'
                      : isRowDisabled
                      ? 'border-slate-200 bg-slate-50/80 opacity-50 cursor-not-allowed'
                      : 'border-slate-200 bg-white hover:border-[#D6C9E8] hover:bg-[#FAF8FC] cursor-pointer'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    {/* Initials Avatar */}
                    <div className="h-10 w-10 rounded-full bg-[#F3EFF8] text-[#4A1D7E] flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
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
                          <span className="text-[10px] font-semibold text-[#4A1D7E] bg-[#F3EFF8] px-2 py-0.5 rounded-md">
                            Level: {emp.levelJabatan}
                          </span>
                        )}
                        <span className="text-[10px] font-semibold text-[#16A36A] bg-[#E6F8EE] px-2 py-0.5 rounded-md">
                          Status: Aktif
                        </span>
                        {eligibility?.isCompliant && (
                          <span className="hidden sm:inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#4A1D7E] bg-[#F3EFF8] px-2 py-0.5 rounded-md">
                            <Check className="h-2.5 w-2.5" />
                            Level Sesuai
                          </span>
                        )}
                        {isMulti && multiAssignedLabel && (
                          <span className="text-[10px] font-bold text-slate-600 bg-slate-200/80 px-2 py-0.5 rounded-md">
                            {multiAssignedLabel}
                          </span>
                        )}
                        {!isMulti && isCurrentRole && assigned && (
                          <span className="text-[10px] font-bold text-[#4A1D7E] bg-[#E6DFEE] px-2 py-0.5 rounded-md">
                            Terpilih: {assigned.roleLabel}
                          </span>
                        )}
                        {!isMulti && isOtherRole && assigned && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#5B3E82] bg-[#F3EFF8] border border-[#D6C9E8] px-2 py-0.5 rounded-md">
                            <ArrowRightLeft className="h-2.5 w-2.5" />
                            Saat ini: {assigned.roleLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Selection Control: Checkbox (Multi) vs Radio Pill (Single) */}
                  <div className="shrink-0 flex items-center gap-2">
                    {isMulti ? (
                      <>
                        {isCheckedMulti && (
                          <span className="hidden sm:inline-flex items-center rounded-full bg-[#F3EFF8] border border-[#D6C9E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#4A1D7E]">
                            Dipilih
                          </span>
                        )}
                        <span
                          aria-hidden="true"
                          className={`flex h-5 w-5 items-center justify-center rounded-md border-2 transition-colors ${
                            isCheckedMulti
                              ? 'bg-[#4A1D7E] border-[#4A1D7E] text-white'
                              : isRowDisabled
                              ? 'border-slate-300 bg-slate-100'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isCheckedMulti && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                        </span>
                      </>
                    ) : (
                      <>
                        {/* Desktop Pill */}
                        <span
                          className={`hidden sm:inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                            isHighlighted || isCurrentRole
                              ? 'border-[#4A1D7E] bg-[#F3EFF8] text-[#4A1D7E]'
                              : 'border-[#E8E1EF] bg-white text-[#241B2B]'
                          }`}
                        >
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                              isHighlighted || isCurrentRole
                                ? 'border-[#4A1D7E]'
                                : 'border-[#DDC9EB]'
                            }`}
                          >
                            {(isHighlighted || isCurrentRole) && (
                              <span className="h-2 w-2 rounded-full bg-[#4A1D7E]" />
                            )}
                          </span>
                          <span>{isHighlighted || isCurrentRole ? 'Dipilih' : 'Pilih Karyawan'}</span>
                        </span>

                        {/* Mobile Radio Circle */}
                        <span
                          className={`sm:hidden flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                            isHighlighted || isCurrentRole
                              ? 'border-[#4A1D7E]'
                              : 'border-[#DDC9EB]'
                          }`}
                        >
                          {(isHighlighted || isCurrentRole) && (
                            <span className="h-2.5 w-2.5 rounded-full bg-[#4A1D7E]" />
                          )}
                        </span>
                      </>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Confirm Action Bar */}
        <div className="relative z-10 pt-3.5 mt-2 border-t border-[#E8E1EF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {isMulti ? (
            <div className="text-xs text-[#6B6478]">
              {selectedCount === 0 ? (
                <span>
                  Pilih beberapa karyawan (tersisa{' '}
                  <strong className="text-[#4A1D7E]">{remainingSlots}</strong> slot dari maks.{' '}
                  {maxTotalCircle}).
                </span>
              ) : (
                <span>
                  <strong className="text-[#4A1D7E]">{selectedCount} karyawan dipilih</strong> • Total
                  Circle:{' '}
                  <strong className="text-[#241B2B]">
                    {projectedTotal} / {maxTotalCircle}
                  </strong>
                  {isAtMaxCapacity && (
                    <span className="ml-1.5 font-semibold text-[#5B3E82]">
                      (Maksimal {maxTotalCircle} tercapai)
                    </span>
                  )}
                </span>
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
              className="flex-1 sm:flex-none rounded-xl border border-[#D6C9E8] bg-white hover:bg-[#F3EFF8] px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#4A1D7E] transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isMulti ? selectedCount === 0 : !selectedCandidate}
              onClick={handleConfirmSelection}
              className="flex-2 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl bg-[#4A1D7E] hover:bg-[#3B1859] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white px-5 py-2.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              <span>
                {isMulti
                  ? selectedCount > 0
                    ? `Tambahkan ${selectedCount} Anggota`
                    : 'Pilih Anggota Circle'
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
