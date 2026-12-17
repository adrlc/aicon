import React from 'react';
import { User, Shield, Building, X, Mail, Hash, Calendar, Award } from 'lucide-react';
import { CircleUser, CircleParticipation, Employee } from '../../types/circle';

interface ProfileModalProps {
  user: CircleUser;
  participation: CircleParticipation;
  leaderEmployee?: Employee;
  isOpen: boolean;
  onClose: () => void;
  onOpenPasswordSettings: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  user,
  participation,
  leaderEmployee,
  isOpen,
  onClose,
  onOpenPasswordSettings
}) => {
  if (!isOpen) return null;

  const initials = leaderEmployee?.namaPanggilan
    ? leaderEmployee.namaPanggilan.substring(0, 2).toUpperCase()
    : user.circleName.substring(0, 2).toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1B092C]/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-[#E8E1EF] overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-[#E8E1EF] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#4B1C75] text-white text-sm font-black shadow-xs">
              {initials}
            </div>
            <div>
              <h3 className="font-heading font-black text-lg text-[#241B2B]">
                {leaderEmployee?.namaLengkap || user.circleName}
              </h3>
              <p className="text-xs text-[#4B1C75] font-semibold">
                Circle Leader · {user.circleName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#241B2B] transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5">
          {/* Identity Cards */}
          <div className="rounded-2xl bg-[#F8F5FD] border border-[#E8E1EF] p-4 space-y-3">
            <div className="text-[11px] font-black uppercase tracking-wider text-[#756B7D]">
              Informasi Leader
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[#756B7D] block text-[11px]">Nama Lengkap:</span>
                <span className="font-bold text-[#241B2B]">{leaderEmployee?.namaLengkap || '-'}</span>
              </div>
              <div>
                <span className="text-[#756B7D] block text-[11px]">NIP Karyawan:</span>
                <span className="font-mono font-bold text-[#4B1C75]">{leaderEmployee?.nip || '-'}</span>
              </div>
              <div>
                <span className="text-[#756B7D] block text-[11px]">Jabatan:</span>
                <span className="font-bold text-[#241B2B]">{leaderEmployee?.jabatan || 'Line Leader'}</span>
              </div>
              <div>
                <span className="text-[#756B7D] block text-[11px]">Email Resmi:</span>
                <span className="font-medium text-[#241B2B] truncate block">{user.email}</span>
              </div>
            </div>
          </div>

          {/* Circle Organization */}
          <div className="rounded-2xl border border-[#E8E1EF] p-4 space-y-3">
            <div className="text-[11px] font-black uppercase tracking-wider text-[#756B7D]">
              Struktur & Konvensi
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[#756B7D] block text-[11px]">Nama Circle:</span>
                <span className="font-bold text-[#241B2B]">{participation.circleNameSnapshot}</span>
              </div>
              <div>
                <span className="text-[#756B7D] block text-[11px]">Circle ID:</span>
                <span className="font-mono font-bold text-[#4B1C75]">{participation.circleId}</span>
              </div>
              <div>
                <span className="text-[#756B7D] block text-[11px]">Departemen:</span>
                <span className="font-semibold text-[#241B2B]">{participation.departemen}</span>
              </div>
              <div>
                <span className="text-[#756B7D] block text-[11px]">Divisi:</span>
                <span className="font-semibold text-[#241B2B]">{participation.divisi}</span>
              </div>
              <div>
                <span className="text-[#756B7D] block text-[11px]">Participation ID:</span>
                <span className="font-mono font-bold text-[#241B2B]">{participation.participationId}</span>
              </div>
              <div>
                <span className="text-[#756B7D] block text-[11px]">Konvensi:</span>
                <span className="font-bold text-[#4B1C75]">AICON 2026</span>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPasswordSettings();
              }}
              className="text-xs font-bold text-[#4B1C75] hover:underline flex items-center gap-1.5"
            >
              <span>Setting Lupa Password / Keamanan</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-full bg-[#8B3FC7] px-5 py-2 text-xs font-bold text-white hover:bg-[#762EAA]"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
