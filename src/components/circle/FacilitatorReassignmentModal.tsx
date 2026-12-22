import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Database,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  X
} from 'lucide-react';
import type { CircleParticipation, CircleUser, Employee } from '../../types/circle';
import type {
  GasFacilitatorCandidate,
  GasReassignFacilitatorResponse
} from '../../services/gasApi';
import {
  executeFacilitatorReassignment,
  loadFacilitatorCandidatesForCircle
} from '../../services/facilitatorReassignmentService';

interface FacilitatorReassignmentModalProps {
  isOpen: boolean;
  participation: CircleParticipation;
  currentFacilitatorEmployee?: Employee;
  memberEmployeeIds: string[];
  actorUser: CircleUser;
  isLocked: boolean;
  onClose: () => void;
  onSuccess: (result: GasReassignFacilitatorResponse) => void;
}

function getInitials(name?: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'FC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const FacilitatorReassignmentModal: React.FC<FacilitatorReassignmentModalProps> = ({
  isOpen,
  participation,
  currentFacilitatorEmployee,
  memberEmployeeIds,
  actorUser,
  isLocked,
  onClose,
  onSuccess
}) => {
  const [step, setStep] = useState<'SELECT' | 'CONFIRM'>('SELECT');
  const [candidates, setCandidates] = useState<GasFacilitatorCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const currentFacilitatorName =
    currentFacilitatorEmployee?.namaLengkap ||
    participation.facilitatorEmployeeId ||
    'Belum ditetapkan';

  const fetchCandidates = async (forceRefresh = false) => {
    setLoadingCandidates(true);
    setLoadError(null);
    try {
      const res = await loadFacilitatorCandidatesForCircle({
        participation,
        memberEmployeeIds,
        forceRefresh
      });
      if (!res.ok) {
        setCandidates([]);
        setLoadError(
          res.error ||
            'Gagal memuat daftar kandidat Facilitator dari Master Data Spreadsheet (Personal Profile).'
        );
      } else {
        setCandidates(res.candidates);
      }
    } catch {
      setCandidates([]);
      setLoadError(
        'Terjadi kesalahan koneksi saat memuat Master Data Spreadsheet (Personal Profile).'
      );
    } finally {
      setLoadingCandidates(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setStep('SELECT');
    setSearchQuery('');
    setSelectedCandidateId('');
    setSubmitError(null);
    setLoadError(null);
    void fetchCandidates(false);
  }, [
    isOpen,
    participation.participationId,
    participation.facilitatorEmployeeId,
    participation.departemen
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, submitting, onClose]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter((c) => {
      return (
        c.namaLengkap.toLowerCase().includes(q) ||
        c.nip.toLowerCase().includes(q) ||
        c.jabatan.toLowerCase().includes(q) ||
        c.divisi.toLowerCase().includes(q) ||
        c.subDivisi.toLowerCase().includes(q) ||
        c.departemen.toLowerCase().includes(q) ||
        (c.levelJabatan || '').toLowerCase().includes(q)
      );
    });
  }, [candidates, searchQuery]);

  const selectedCandidate = useMemo(
    () => candidates.find((c) => c.employeeId === selectedCandidateId) || null,
    [candidates, selectedCandidateId]
  );

  if (!isOpen) return null;

  const handleProceedToConfirm = () => {
    setSubmitError(null);
    if (!selectedCandidate) {
      setSubmitError('Silakan pilih Facilitator pengganti terlebih dahulu.');
      return;
    }
    if (!selectedCandidate.isActive) {
      setSubmitError('Akun Facilitator yang dipilih saat ini tidak aktif.');
      return;
    }
    if (selectedCandidate.isAtCapacity) {
      setSubmitError(
        `Facilitator ini telah mencapai batas kapasitas penugasan (${selectedCandidate.maxCapacity} Circle).`
      );
      return;
    }
    setStep('CONFIRM');
  };

  const handleConfirmReassignment = async () => {
    if (!selectedCandidate || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await executeFacilitatorReassignment({
        participation,
        currentFacilitatorEmployee,
        candidate: selectedCandidate,
        memberEmployeeIds,
        actorUser,
        isLocked
      });

      if (!res.ok || !res.data) {
        setSubmitError(
          res.error ||
            'Gagal memproses pergantian Facilitator. Facilitator sebelumnya tetap dipertahankan.'
        );
        return;
      }

      onSuccess(res.data);
      onClose();
    } catch {
      setSubmitError(
        'Koneksi ke database gagal saat mengganti Facilitator. Data Circle tetap utuh, silakan coba lagi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="facilitator-reassignment-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#241B2B]/55 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#E8E1EF] bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#E8E1EF] flex items-start justify-between gap-3 bg-[#FAF8FC]">
          <div className="min-w-0">
            <h3
              id="facilitator-reassignment-title"
              className="text-base sm:text-lg font-bold text-[#241B2B] font-heading"
            >
              {step === 'SELECT' ? 'Ganti Facilitator' : 'Konfirmasi Pergantian Facilitator'}
            </h3>
            {step === 'SELECT' && (
              <p className="mt-1 text-xs text-[#756B7D] leading-relaxed">
                Pilih Facilitator baru yang akan bertanggung jawab atas pendampingan Circle Anda.
                Pergantian Facilitator tidak akan menghapus atau mengatur ulang progres dan riwayat
                Circle.
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup dialog"
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#756B7D] hover:text-[#241B2B] hover:bg-[#F1EAF8] transition-colors shrink-0 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Modal Body */}
        {step === 'SELECT' ? (
          <div className="px-6 py-5 space-y-5 overflow-y-auto flex-1">
            {/* A. Facilitator Saat Ini */}
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#4B1C75] mb-2">
                Facilitator Saat Ini
              </div>
              <div className="p-3.5 rounded-xl border border-[#E8E1EF] bg-[#F8F5FD] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="h-10 w-10 rounded-full bg-[#4B1C75] text-white text-xs font-bold flex items-center justify-center shrink-0"
                    aria-hidden="true"
                  >
                    {getInitials(currentFacilitatorName)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#241B2B] truncate uppercase">
                      {currentFacilitatorName}
                    </div>
                    <div className="text-[11px] text-[#756B7D] truncate">
                      {currentFacilitatorEmployee?.nip ? `NIP: ${currentFacilitatorEmployee.nip} · ` : ''}
                      {currentFacilitatorEmployee?.jabatan || 'Facilitator'}
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E8F8F0] border border-[#BBF7D0] px-2.5 py-0.5 text-[10.5px] font-semibold text-[#15803D] shrink-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#16A36A]" />
                  <span>Penugasan Aktif</span>
                </span>
              </div>
            </div>

            {/* B. Facilitator Pengganti */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="facilitator-search-input"
                  className="text-[11px] font-bold uppercase tracking-wider text-[#4B1C75]"
                >
                  Facilitator Pengganti
                </label>
                {!loadingCandidates && !loadError && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[#756B7D]">
                      {searchQuery.trim()
                        ? `${filteredCandidates.length} dari ${candidates.length} Facilitator cocok`
                        : `${candidates.length} Facilitator tersedia`}
                    </span>
                    <button
                      type="button"
                      onClick={() => void fetchCandidates(true)}
                      title="Muat ulang data dari Master Data Spreadsheet"
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold text-[#4B1C75] hover:bg-[#F1EAF8] transition-colors"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Muat Ulang</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="mb-2.5 flex items-start gap-1.5 text-[11px] text-[#756B7D]">
                <Database className="h-3.5 w-3.5 text-[#4B1C75] shrink-0 mt-0.5" />
                <span className="leading-relaxed">
                  Sumber data: Master Data Karyawan (
                  <strong className="text-[#241B2B]">Personal Profile</strong>) · Kriteria: Minimal
                  level Sub Seksi dan wajib berasal dari departemen yang sama dengan Circle.
                </span>
              </div>

              {/* Search Input (instant client-side filtering on cached Master Data Spreadsheet) */}
              <div className="relative mb-2.5">
                <Search className="h-4 w-4 text-[#756B7D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="facilitator-search-input"
                  type="text"
                  disabled={Boolean(loadError)}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, NIP, jabatan, divisi, sub divisi, atau departemen..."
                  className="w-full rounded-xl border border-[#DDC9EB] bg-white pl-9 pr-3 py-2 text-xs sm:text-sm text-[#241B2B] placeholder:text-[#9A8FA3] focus:border-[#8B3FC7] focus:outline-none focus:ring-2 focus:ring-[#8B3FC7]/20 disabled:bg-[#FAF8FC] disabled:cursor-not-allowed"
                />
              </div>

              {/* Candidate List — strictly separates Loading, Integration Error, Empty, and Loaded states */}
              {loadingCandidates ? (
                <div className="rounded-xl border border-[#E8E1EF] bg-[#FAF8FC] p-6 text-center space-y-2">
                  <Loader2 className="h-5 w-5 text-[#8B3FC7] animate-spin mx-auto" />
                  <p className="text-xs text-[#756B7D]">
                    Memuat kandidat Facilitator dari Master Data Spreadsheet...
                  </p>
                </div>
              ) : loadError ? (
                <div className="rounded-xl border border-[#F5C6CB] bg-[#FDECEF] p-4 space-y-2.5">
                  <div className="flex items-start gap-2 text-xs text-[#BE123C]">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-semibold">
                        Gagal memuat daftar kandidat dari Master Data Spreadsheet
                      </p>
                      <p className="leading-relaxed">{loadError}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void fetchCandidates(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#F5C6CB] px-3 py-1.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFF5F7]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Muat Ulang Daftar</span>
                  </button>
                </div>
              ) : filteredCandidates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#DDC9EB] bg-[#FAF8FC] p-5 text-center space-y-1.5">
                  {candidates.length === 0 ? (
                    <>
                      <p className="text-xs font-semibold text-[#241B2B]">
                        Tidak ada Facilitator yang memenuhi kriteria pada departemen ini.
                      </p>
                      <p className="text-[11px] text-[#756B7D] leading-relaxed">
                        Kandidat harus memiliki level jabatan minimal Sub Seksi dan berasal dari
                        departemen yang sama dengan Circle.
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[#756B7D]">
                      Tidak ada kandidat Facilitator yang cocok dengan kata kunci pencarian Anda.
                    </p>
                  )}
                </div>
              ) : (
                <div
                  role="listbox"
                  aria-label="Daftar Facilitator Pengganti"
                  className="max-h-64 overflow-y-auto rounded-xl border border-[#E8E1EF] divide-y divide-[#F1EAF8]"
                >
                  {filteredCandidates.map((cand) => {
                    const isSelected = cand.employeeId === selectedCandidateId;
                    const disabled = !cand.isActive || cand.isAtCapacity;
                    return (
                      <button
                        key={cand.employeeId}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={disabled}
                        onClick={() => {
                          setSelectedCandidateId(cand.employeeId);
                          setSubmitError(null);
                        }}
                        className={`w-full px-3.5 py-3 text-left flex items-start justify-between gap-3 transition-colors ${
                          disabled
                            ? 'bg-[#FAFAFC] opacity-60 cursor-not-allowed'
                            : isSelected
                            ? 'bg-[#F1EAF8]'
                            : 'bg-white hover:bg-[#FAF8FC] cursor-pointer'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <div
                            className={`h-9 w-9 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                              isSelected
                                ? 'bg-[#8B3FC7] text-white'
                                : 'bg-[#F1EAF8] text-[#4B1C75]'
                            }`}
                            aria-hidden="true"
                          >
                            {getInitials(cand.namaLengkap)}
                          </div>
                          <div className="min-w-0 space-y-1">
                            {/* Nama Lengkap + NIP */}
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs sm:text-sm font-bold text-[#241B2B] uppercase">
                                {cand.namaLengkap}
                              </span>
                              <span className="font-mono text-[10.5px] font-semibold text-[#4B1C75] bg-[#F8F5FD] border border-[#E8E1EF] px-1.5 py-0.5 rounded">
                                NIP: {cand.nip}
                              </span>
                              {cand.levelJabatan && (
                                <span className="text-[10px] font-semibold text-[#15803D] bg-[#E8F8F0] border border-[#BBF7D0] px-1.5 py-0.5 rounded">
                                  {cand.levelJabatan}
                                </span>
                              )}
                            </div>

                            {/* Jabatan */}
                            <div className="text-[11px] font-medium text-[#241B2B] truncate">
                              {cand.jabatan || 'Facilitator'}
                            </div>

                            {/* Divisi · Sub Divisi · Departemen */}
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10.5px] text-[#756B7D]">
                              {cand.divisi && (
                                <span className="inline-flex items-center gap-1">
                                  <Building2 className="h-3 w-3 text-[#4B1C75] shrink-0" />
                                  <span>Div: {cand.divisi}</span>
                                </span>
                              )}
                              {cand.subDivisi && <span>· Sub Div: {cand.subDivisi}</span>}
                              {cand.departemen && (
                                <span className="font-medium text-[#241B2B]">
                                  · Dept: {cand.departemen}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 mt-1">
                          {cand.isAtCapacity ? (
                            <span className="rounded-full bg-[#FDECEF] border border-[#F5C6CB] px-2 py-0.5 text-[10px] font-semibold text-[#BE123C]">
                              Kapasitas Penuh
                            </span>
                          ) : cand.maxCapacity > 0 ? (
                            <span className="rounded-full bg-[#F8F5FD] border border-[#E8E1EF] px-2 py-0.5 text-[10px] font-medium text-[#756B7D]">
                              {cand.activeCirclesCount}/{cand.maxCapacity} Circle
                            </span>
                          ) : cand.activeCirclesCount > 0 ? (
                            <span className="rounded-full bg-[#F8F5FD] border border-[#E8E1EF] px-2 py-0.5 text-[10px] font-medium text-[#756B7D]">
                              {cand.activeCirclesCount} Circle
                            </span>
                          ) : null}

                          <span
                            className={`h-5 w-5 rounded-full border flex items-center justify-center ${
                              isSelected
                                ? 'border-[#8B3FC7] bg-[#8B3FC7] text-white'
                                : 'border-[#DDC9EB] bg-white'
                            }`}
                          >
                            {isSelected && <Check className="h-3 w-3" />}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {submitError && (
                <div className="mt-3 p-3 rounded-xl bg-[#FDECEF] border border-[#F5C6CB] text-xs text-[#BE123C] flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Step 2: Konfirmasi Pergantian Facilitator */
          <div className="px-6 py-5 space-y-4 overflow-y-auto flex-1">
            <p className="text-xs sm:text-sm text-[#241B2B] leading-relaxed">
              Anda akan mengganti Facilitator yang bertanggung jawab atas Circle ini.
            </p>

            {/* Previous -> New Comparison Box */}
            <div className="rounded-xl border border-[#E8E1EF] bg-[#FAF8FC] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#756B7D]">Facilitator sebelumnya:</span>
                <span className="font-bold text-[#241B2B] uppercase text-right">
                  {currentFacilitatorName}
                </span>
              </div>
              <div className="border-t border-[#E8E1EF]" />
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#756B7D]">Facilitator baru:</span>
                <span className="font-bold text-[#4B1C75] uppercase text-right">
                  {selectedCandidate?.namaLengkap || '-'}
                </span>
              </div>
            </div>

            {/* Progress Preservation Assurance */}
            <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 flex items-start gap-2.5 text-xs text-[#166534]">
              <ShieldCheck className="h-4 w-4 text-[#16A36A] shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                Seluruh progres Risalah 8-Step, dokumen, status review, dan riwayat aktivitas Circle
                akan tetap dipertahankan.
              </p>
            </div>

            <p className="text-xs sm:text-sm font-semibold text-[#241B2B]">
              Apakah Anda yakin ingin melanjutkan pergantian Facilitator?
            </p>

            {submitError && (
              <div className="p-3 rounded-xl bg-[#FDECEF] border border-[#F5C6CB] text-xs text-[#BE123C] flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}
          </div>
        )}

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-[#E8E1EF] bg-[#FAF8FC] flex items-center justify-end gap-2.5">
          {step === 'SELECT' ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-[#4B1C75] bg-white border border-[#DDC9EB] hover:bg-[#F8F5FC] rounded-xl transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!selectedCandidate || loadingCandidates}
                onClick={handleProceedToConfirm}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8B3FC7] hover:bg-[#762EAA] rounded-xl transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <span>Konfirmasi Pergantian</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setSubmitError(null);
                  setStep('SELECT');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#4B1C75] bg-white border border-[#DDC9EB] hover:bg-[#F8F5FC] rounded-xl transition-colors disabled:opacity-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmReassignment()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#8B3FC7] hover:bg-[#762EAA] rounded-xl transition-colors disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Memproses...</span>
                  </>
                ) : (
                  <>
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Ya, Ganti Facilitator</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default FacilitatorReassignmentModal;
