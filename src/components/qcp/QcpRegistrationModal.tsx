import React from 'react';
import { X, ArrowLeft } from 'lucide-react';

interface QcpRegistrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBackToGateway?: () => void;
}

export const QcpRegistrationModal: React.FC<QcpRegistrationModalProps> = ({
  isOpen,
  onClose,
  onBackToGateway,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qcp-reg-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog Card */}
      <div className="relative w-full max-w-md rounded-xl bg-white p-6 sm:p-8 shadow-xl border border-slate-200 transition-all z-10 animate-in fade-in zoom-in-95 duration-150 text-center">
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          aria-label="Tutup"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Eyebrow */}
        <div className="text-xs font-semibold tracking-wider text-[#008FA8] uppercase mb-2">
          Quality Control Project
        </div>

        {/* Title */}
        <h2
          id="qcp-reg-title"
          className="text-xl sm:text-2xl font-bold text-slate-900 font-heading tracking-tight"
        >
          QCP Project Registration
        </h2>

        {/* Content */}
        <div className="mt-4 rounded-lg bg-slate-50 border border-slate-200 p-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            Project registration will be available here.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          {onBackToGateway && (
            <button
              type="button"
              onClick={onBackToGateway}
              className="btn-secondary w-full sm:w-auto flex items-center justify-center gap-1.5 text-xs py-2 px-4"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Pilih Program Lain</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="btn-primary w-full sm:w-auto text-xs py-2 px-5"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

export default QcpRegistrationModal;
