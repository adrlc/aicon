import React from 'react';
import { X, ArrowRight } from 'lucide-react';

interface RegistrationGatewayModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectQcc: () => void;
  onSelectQcp: () => void;
}

export const RegistrationGatewayModal: React.FC<RegistrationGatewayModalProps> = ({
  isOpen,
  onClose,
  onSelectQcc,
  onSelectQcp,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gateway-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#241B2B]/50 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog Card */}
      <div className="relative w-full max-w-2xl rounded-2xl bg-white p-6 sm:p-8 shadow-[0_12px_32px_-8px_rgba(33,19,51,0.18)] border border-[#E8E1EF] transition-all z-10">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors"
          aria-label="Tutup"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header Zone */}
        <div className="text-center max-w-lg mx-auto mb-7">
          <div className="text-xs font-bold tracking-wider text-[#4B1C75] uppercase mb-2">
            JOIN AICON 2027
          </div>

          <h2
            id="gateway-title"
            className="text-2xl sm:text-3xl font-bold text-[#241B2B] font-heading tracking-tight"
          >
            Choose Your Program
          </h2>

          <p className="mt-2 text-sm text-[#756B7D] leading-relaxed">
            Pilih program yang sesuai dengan karakter dan cakupan improvement initiative Anda.
          </p>
        </div>

        {/* Two Equal Program Choices */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
          {/* QCC Option */}
          <div className="flex flex-col justify-between rounded-xl border border-[#E8E1EF] bg-white p-5 hover:border-[#8B3FC7]/60 transition-colors group">
            <div>
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-xl font-bold text-[#241B2B] font-heading group-hover:text-[#32114E] transition-colors">
                  QCC
                </span>
                <span className="text-xs font-semibold text-[#4B1C75] bg-[#F1EAF8] px-2.5 py-0.5 rounded-full">
                  Program 01
                </span>
              </div>
              <h3 className="text-sm font-semibold text-[#241B2B]">
                Quality Control Circle
              </h3>
              <p className="mt-2 text-xs text-[#756B7D] leading-relaxed">
                Improvement berkelanjutan pada area kerja.
              </p>
            </div>

            <div className="pt-5 mt-5 border-t border-[#E8E1EF]">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSelectQcc();
                }}
                className="btn-primary w-full flex items-center justify-center gap-2"
              >
                <span>Register Circle</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* QCP Option */}
          <div className="flex flex-col justify-between rounded-xl border border-[#E8E1EF] bg-white p-5 hover:border-[#8B3FC7]/60 transition-colors group">
            <div>
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-xl font-bold text-[#241B2B] font-heading group-hover:text-[#32114E] transition-colors">
                  QCP
                </span>
                <span className="text-xs font-semibold text-[#4B1C75] bg-[#F1EAF8] px-2.5 py-0.5 rounded-full">
                  Program 02
                </span>
              </div>
              <h3 className="text-sm font-semibold text-[#241B2B]">
                Quality Control Project
              </h3>
              <p className="mt-2 text-xs text-[#756B7D] leading-relaxed">
                Menyelesaikan masalah strategic di tingkat bisnis.
              </p>
            </div>

            <div className="pt-5 mt-5 border-t border-[#E8E1EF]">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSelectQcp();
                }}
                className="btn-primary w-full flex items-center justify-center gap-2"
              >
                <span>Register Project</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegistrationGatewayModal;
