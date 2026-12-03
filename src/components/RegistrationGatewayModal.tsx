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
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog Card */}
      <div className="relative w-full max-w-2xl rounded-xl bg-white p-6 sm:p-8 shadow-xl border border-slate-200 transition-all z-10 animate-in fade-in zoom-in-95 duration-150">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          aria-label="Tutup"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header Zone */}
        <div className="text-center max-w-lg mx-auto mb-8">
          <div className="text-xs font-semibold tracking-wider text-[#008FA8] uppercase mb-2">
            JOIN AICON
          </div>

          <h2
            id="gateway-title"
            className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-heading tracking-tight"
          >
            Choose Your Program
          </h2>

          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Pilih program yang sesuai dengan karakter dan cakupan improvement initiative Anda.
          </p>
        </div>

        {/* Two Equal Program Choices */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
          {/* QCC Option */}
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 hover:border-slate-300 transition-colors group">
            <div>
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-xl font-bold text-slate-900 font-heading group-hover:text-[#008FA8] transition-colors">
                  QCC
                </span>
                <span className="text-xs font-medium text-slate-500">
                  Program 01
                </span>
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                Quality Control Circle
              </h3>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Improvement berkelanjutan pada area kerja.
              </p>
            </div>

            <div className="pt-5 mt-5 border-t border-slate-100">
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
          <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 hover:border-slate-300 transition-colors group">
            <div>
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-xl font-bold text-slate-900 font-heading group-hover:text-[#008FA8] transition-colors">
                  QCP
                </span>
                <span className="text-xs font-medium text-slate-500">
                  Program 02
                </span>
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                Quality Control Project
              </h3>
              <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                Menyelesaikan masalah strategic di tingkat bisnis.
              </p>
            </div>

            <div className="pt-5 mt-5 border-t border-slate-100">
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
