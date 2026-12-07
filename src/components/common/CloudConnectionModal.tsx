// src/components/common/CloudConnectionModal.tsx
// Modal to configure and test the Google Apps Script (Sheets + Drive) Web App URL.

import React, { useState } from 'react';
import { Cloud, CheckCircle2, AlertCircle, Loader2, X, ExternalLink, RefreshCw } from 'lucide-react';
import {
  checkGasHealth,
  getGasApiUrl,
  setGasApiUrlOverride,
  type GasHealthResult
} from '../../services/gasApi';

interface CloudConnectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConnectionChanged?: () => void;
}

export const CloudConnectionModal: React.FC<CloudConnectionModalProps> = ({
  isOpen,
  onClose,
  onConnectionChanged
}) => {
  const [urlInput, setUrlInput] = useState<string>(() => getGasApiUrl());
  const [testing, setTesting] = useState(false);
  const [health, setHealth] = useState<GasHealthResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSaveAndTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setHealth(null);
    setGasApiUrlOverride(urlInput);

    if (!urlInput.trim()) {
      onConnectionChanged?.();
      return;
    }

    setTesting(true);
    const res = await checkGasHealth();
    setTesting(false);

    if (res.ok && res.data) {
      setHealth(res.data);
      onConnectionChanged?.();
    } else {
      setError(res.error || 'Gagal terhubung ke Google Apps Script Web App.');
    }
  };

  const handleDisconnect = () => {
    setUrlInput('');
    setGasApiUrlOverride('');
    setHealth(null);
    setError(null);
    onConnectionChanged?.();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#211333]/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E8E0EF] shadow-[0_14px_38px_-10px_rgba(33,19,51,0.2)] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E8E0EF] bg-[#F8F5FC]">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#F2E8FC] text-[#541A83] flex items-center justify-center">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#211333]">Koneksi Google Sheets & Drive</h3>
              <p className="text-[11px] text-[#746A80]">Backend Google Apps Script Web App (Opsi A)</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#746A80] hover:text-[#541A83] hover:bg-[#F2E8FC]"
            aria-label="Tutup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSaveAndTest} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#211333] mb-1.5">
              Google Apps Script Web App URL
            </label>
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              className="w-full rounded-xl border border-[#E8E0EF] bg-[#F8F5FC] px-3.5 py-2.5 text-xs font-mono text-[#211333] focus:border-[#7626A8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#A34BE0]/20"
            />
            <p className="mt-1.5 text-[11px] text-[#746A80] leading-relaxed">
              Deploy file <code className="bg-[#F2E8FC] text-[#541A83] px-1 py-0.5 rounded">gas/Code.gs</code> di Google Sheets Anda sebagai Web App (akses: <strong>Anyone</strong>), lalu tempel URL-nya di sini atau di file <code className="bg-[#F2E8FC] text-[#541A83] px-1 py-0.5 rounded">.env</code> (<code className="bg-[#F2E8FC] text-[#541A83] px-1 py-0.5 rounded">VITE_GAS_API_URL</code>).
            </p>
          </div>

          {health && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold">Terhubung ke Google Sheets & Drive!</div>
                {health.spreadsheetName && (
                  <div className="text-[11px]">Spreadsheet: <strong>{health.spreadsheetName}</strong></div>
                )}
                {health.driveRootFolder && (
                  <div className="text-[11px]">Folder Drive: <strong>{health.driveRootFolder}</strong></div>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">{error}</div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleDisconnect}
              className="text-xs font-semibold text-slate-500 hover:text-rose-600 px-2 py-1.5"
            >
              Gunakan Mode Lokal
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={testing}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#541A83] hover:bg-[#7626A8] text-white px-4 py-2 text-xs font-semibold disabled:opacity-60"
              >
                {testing ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Menguji Koneksi...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Simpan & Uji Koneksi</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 flex items-center justify-between gap-2">
            <span>Panduan lengkap setup Spreadsheet & Apps Script ada di <code className="font-mono font-semibold">gas/README_DEPLOY.md</code></span>
            <ExternalLink className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          </div>
        </form>
      </div>
    </div>
  );
};
