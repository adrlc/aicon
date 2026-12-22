import React, { useEffect } from 'react';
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
  onSelectQcp
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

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
        className="fixed inset-0 bg-[#241B2B]/55 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog Card */}
      <div className="relative z-10 my-auto w-full max-w-[680px] max-h-[90vh] overflow-y-auto rounded-[22px] bg-white p-6 sm:p-8 shadow-[0_18px_48px_-14px_rgba(33,19,51,0.28)] border border-[#E8E1EF]">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-xl text-[#756B7D] hover:bg-[#F8F5FC] hover:text-[#32114E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] cursor-pointer"
          aria-label="Tutup modal pendaftaran"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Compact Centered Header Zone */}
        <div className="mx-auto max-w-md text-center pt-0.5 pb-6">
          <div className="text-[11.5px] font-bold tracking-[0.12em] text-[#4B1C75] uppercase">
            JOIN AICON 2027
          </div>

          <h2
            id="gateway-title"
            className="mt-1.5 text-[24px] sm:text-[28px] font-bold text-[#241B2B] font-heading tracking-[-0.02em] leading-tight"
          >
            Choose Your Program
          </h2>

          <p className="mt-2 text-[13.5px] sm:text-sm font-normal text-[#6B6175] leading-relaxed">
            Pilih program yang sesuai dengan karakter dan cakupan improvement initiative Anda.
          </p>
        </div>

        {/* Two Equal-Height Vertical-Centered Program Registration Cards (Mirrors Landing Page Pattern) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5 items-stretch">
          {/* Card 1: QCC */}
          <article className="flex flex-col justify-between rounded-[20px] border border-[#E8E1EF] bg-[#FCF9FF] p-6 sm:p-7 text-center transition-colors hover:border-[#C5A4DD]">
            <div className="flex flex-col items-center pt-1">
              <h3 className="text-[32px] sm:text-[36px] font-bold tracking-[-0.025em] text-[#241B2B] font-heading leading-[1.1]">
                QCC
              </h3>
              <p className="mt-2 text-[15px] sm:text-[16px] font-semibold text-[#4B1C75] leading-[1.35]">
                Quality Control Circle
              </p>
              <p className="mt-3.5 max-w-[260px] text-[13.5px] sm:text-[14px] font-normal text-[#6B6175] leading-[1.55] text-pretty">
                Improvement berkelanjutan pada area kerja.
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-[#E8E1EF]">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSelectQcc();
                }}
                className="group w-full min-h-[46px] inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] active:bg-[#4B1C75] px-5 py-2.5 text-[14.5px] sm:text-[15px] font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2 cursor-pointer"
              >
                <span>Daftarkan Circle</span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                  strokeWidth={2.25}
                />
              </button>
            </div>
          </article>

          {/* Card 2: QCP */}
          <article className="flex flex-col justify-between rounded-[20px] border border-[#E8E1EF] bg-[#FCF9FF] p-6 sm:p-7 text-center transition-colors hover:border-[#C5A4DD]">
            <div className="flex flex-col items-center pt-1">
              <h3 className="text-[32px] sm:text-[36px] font-bold tracking-[-0.025em] text-[#241B2B] font-heading leading-[1.1]">
                QCP
              </h3>
              <p className="mt-2 text-[15px] sm:text-[16px] font-semibold text-[#4B1C75] leading-[1.35]">
                Quality Control Project
              </p>
              <p className="mt-3.5 max-w-[260px] text-[13.5px] sm:text-[14px] font-normal text-[#6B6175] leading-[1.55] text-pretty">
                Menyelesaikan masalah strategis di tingkat bisnis.
              </p>
            </div>

            <div className="mt-6 pt-5 border-t border-[#E8E1EF]">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSelectQcp();
                }}
                className="group w-full min-h-[46px] inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#8B3FC7] hover:bg-[#762EAA] active:bg-[#4B1C75] px-5 py-2.5 text-[14.5px] sm:text-[15px] font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B3FC7] focus-visible:ring-offset-2 cursor-pointer"
              >
                <span>Daftarkan Project</span>
                <ArrowRight
                  className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                  strokeWidth={2.25}
                />
              </button>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};

export default RegistrationGatewayModal;
