import React, { useState, useMemo, useEffect } from 'react';
import { Search, X, User, Check, Building2, Briefcase, Info, ArrowRightLeft, Loader2, Database } from 'lucide-react';
import { Employee } from '../../types/circle';
import {
  circleService,
  CircleRoleTarget,
  evaluateRoleEligibility
} from '../../services/circleService';
import { gasSearchEmployees, isGasBackendConfigured } from '../../services/gasApi';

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
  const [remoteEmployees, setRemoteEmployees] = useState<Employee[] | null>(null);
  const [remoteSource, setRemoteSource] = useState<string | null>(null);
  const [remoteLoading, setRemoteLoading] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);

  const isCloudConnected = isGasBackendConfigured();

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
    onClose();
  };

  const handleSelect = (emp: Employee) => {
    setQuery('');
    onSelect(emp);
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0A192F]/60 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-2xl sm:p-7 max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between pb-3 border-b border-[#E2E8F0]">
          <div>
            <h3 className="text-xl font-bold text-[#0F172A] font-heading">{title}</h3>
            <p className="text-xs text-[#475569] mt-0.5">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-full p-2 text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors"
            aria-label="Tutup jendela pencarian"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* PRD Role Policy Guidance Note (Advisory in Prototype) */}
        <div className="mt-3 rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3 text-xs text-[#0369A1] space-y-1">
          <div className="flex items-center gap-2 font-bold text-[#0C4A6E]">
            <Info className="h-4 w-4 text-[#008FA8] shrink-0" />
            <span>
              {roleTarget === 'leader' && 'Panduan Peran: Circle Leader disarankan level Sub Seksi'}
              {roleTarget === 'facilitator' && 'Panduan Peran: Facilitator disarankan minimal level Seksi (bersifat penasihat/advisory)'}
              {roleTarget === 'deptHead' && 'Panduan Peran: Department Head dipilih manual (otorisasi persetujuan departemen)'}
              {roleTarget === 'member' && 'Panduan Peran: Anggota Circle disarankan tingkat pelaksana/operator hingga Sub Seksi'}
              {!roleTarget && 'Pencarian Karyawan Sesuai Departemen'}
            </span>
          </div>
          <p className="text-[11px] text-[#0369A1]/90 leading-relaxed flex items-center gap-1.5 flex-wrap">
            {isCloudConnected ? (
              <>
                <Database className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>
                  Sumber data langsung dari sheet <strong>{remoteSource || 'Personal Profile'}</strong> (Google Sheets Live).
                </span>
                {remoteLoading && <Loader2 className="h-3 w-3 animate-spin text-[#008FA8]" />}
              </>
            ) : (
              <span>
                Data karyawan bersumber dari data master lokal. Hubungkan Google Sheets untuk mencari langsung dari sheet <strong>Personal Profile</strong>.
              </span>
            )}
          </p>
          {remoteError && (
            <p className="text-[11px] text-rose-700 font-medium">{remoteError}</p>
          )}
        </div>

        {/* Search Input & Department Filter Info */}
        <div className="pt-3 pb-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#94A3B8]" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari berdasarkan nama karyawan atau NIP..."
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] py-2.5 pl-10 pr-4 text-xs sm:text-sm text-[#0F172A] placeholder-[#94A3B8] focus:border-[#008FA8] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#008FA8]/20"
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-[11px] text-[#64748B] px-1 flex-wrap gap-1">
            {departmentFilter ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#008FA8] bg-[#F0F9FF] px-2 py-0.5 rounded-md border border-[#BAE6FD]">
                <Building2 className="h-3 w-3" />
                <span>Penyaringan Departemen: <strong>{departmentFilter}</strong></span>
              </span>
            ) : (
              <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                Departemen belum dipilih (menampilkan semua karyawan master)
              </span>
            )}
            <span>{filteredEmployees.length} karyawan tersedia</span>
          </div>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto space-y-2 py-2 pr-1">
          {filteredEmployees.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B] bg-[#F8FAFC] rounded-xl border border-dashed border-[#CBD5E1] p-4">
              <User className="h-8 w-8 mx-auto text-[#94A3B8] mb-2" />
              <p className="font-semibold text-[#0F172A]">Tidak ada karyawan yang sesuai</p>
              <p className="mt-1 text-[11px] text-[#64748B]">
                {departmentFilter
                  ? `Tidak ada karyawan pada Departemen "${departmentFilter}" yang cocok dengan pencarian.`
                  : 'Coba gunakan kata kunci nama atau NIP yang lain.'}
              </p>
            </div>
          ) : (
            filteredEmployees.map((emp) => {
              const assigned = assignedEmployees[emp.employeeId];
              const isCurrentRole = assigned && assigned.roleKey === roleTarget;
              const isOtherRole = assigned && assigned.roleKey !== roleTarget;
              const eligibility = roleTarget ? evaluateRoleEligibility(emp, roleTarget) : null;

              return (
                <div
                  key={emp.employeeId}
                  className={`group flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border transition-all ${
                    isCurrentRole
                      ? 'border-[#008FA8]/40 bg-[#F0F9FF]/40'
                      : isOtherRole
                      ? 'border-amber-200 bg-amber-50/20 hover:border-amber-400'
                      : 'border-[#E2E8F0] hover:border-[#008FA8] hover:bg-[#F0F9FF]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="h-10 w-10 rounded-full bg-[#E0F2FE] border border-[#BAE6FD] flex items-center justify-center text-xs font-bold text-[#008FA8] shrink-0 mt-0.5">
                      {emp.namaPanggilan.substring(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-[#0F172A] group-hover:text-[#008FA8] transition-colors">
                          {emp.namaLengkap}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#0F172A] bg-white border border-[#CBD5E1] px-1.5 py-0.5 rounded-md">
                          NIP: {emp.nip}
                        </span>
                        {emp.levelJabatan && (
                          <span className="text-[10px] font-semibold text-[#0369A1] bg-[#E0F2FE] border border-[#BAE6FD] px-1.5 py-0.5 rounded">
                            Level: {emp.levelJabatan}
                          </span>
                        )}

                        {/* Advisory Role Assessment Chip */}
                        {eligibility && (
                          <span
                            className={`text-[10px] px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${
                              eligibility.isCompliant
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 font-medium'
                                : 'bg-slate-50 text-slate-700 border-slate-200'
                            }`}
                            title={eligibility.message}
                          >
                            {eligibility.isCompliant ? (
                              <>
                                <Check className="h-2.5 w-2.5 text-emerald-600" />
                                <span>Level Sesuai</span>
                              </>
                            ) : (
                              <span>Saran: {eligibility.recommendedLevel}</span>
                            )}
                          </span>
                        )}

                        {/* Already Assigned Status Chip */}
                        {isCurrentRole && (
                          <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100/70 border border-emerald-300 px-2 py-0.5 rounded-md">
                            Dipilih sebagai {assigned.roleLabel}
                          </span>
                        )}
                        {isOtherRole && (
                          <span className="text-[10px] font-semibold text-amber-800 bg-amber-100/70 border border-amber-300 px-2 py-0.5 rounded-md flex items-center gap-1">
                            <span>Sudah dipilih: {assigned.roleLabel}</span>
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#475569]">
                        <span className="flex items-center gap-1 font-semibold text-[#0C4A6E]">
                          <Building2 className="h-3 w-3 text-[#008FA8]" />
                          Dept: {emp.departemen}
                        </span>
                        <span className="text-[#CBD5E1]">·</span>
                        <span className="text-[#64748B]">Sub Div: {emp.subDivisi}</span>
                        <span className="text-[#CBD5E1]">·</span>
                        <span className="flex items-center gap-1 text-[#64748B]">
                          <Briefcase className="h-3 w-3 text-[#64748B]" />
                          Div: {emp.divisi}
                        </span>
                        {emp.jabatan && (
                          <>
                            <span className="text-[#CBD5E1]">·</span>
                            <span className="text-[#008FA8] font-medium">{emp.jabatan}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {isCurrentRole ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full">
                        <Check className="h-3.5 w-3.5" />
                        <span>Terpilih</span>
                      </span>
                    ) : isOtherRole ? (
                      <button
                        type="button"
                        onClick={() => handleSelect(emp)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white px-3.5 py-1.5 text-xs font-bold transition-all shadow-xs"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" />
                        <span>Pindahkan Peran</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelect(emp)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-white border border-[#CBD5E1] group-hover:bg-[#008FA8] group-hover:border-[#008FA8] group-hover:text-white px-3.5 py-1.5 text-xs font-bold text-[#0F172A] transition-all shadow-xs"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Pilih Karyawan</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-[11px] text-[#64748B]">
          <span>Direktori Master Karyawan (Data Contoh Prototype)</span>
          <button
            type="button"
            onClick={handleClose}
            className="text-xs font-semibold text-[#475569] hover:text-[#0F172A]"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
