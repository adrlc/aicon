// src/components/common/DriveEvidenceUploader.tsx
// Reusable button/widget to upload evidence files directly to Google Drive via GAS Backend.

import React, { useRef, useState } from 'react';
import { CloudUpload, ExternalLink, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { gasUploadEvidence, isGasBackendConfigured, type GasEvidenceFile } from '../../services/gasApi';

interface DriveEvidenceUploaderProps {
  participationId: string;
  step: number;
  label?: string;
  uploadedBy?: string;
  currentUrl?: string;
  onUploaded: (file: GasEvidenceFile) => void;
  compact?: boolean;
}

export const DriveEvidenceUploader: React.FC<DriveEvidenceUploaderProps> = ({
  participationId,
  step,
  label,
  uploadedBy,
  currentUrl,
  onUploaded,
  compact = false
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFile, setLastFile] = useState<GasEvidenceFile | null>(null);

  const isConnected = isGasBackendConfigured();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);

    try {
      const res = await gasUploadEvidence({
        participationId,
        step,
        label: label || `Step ${step} Evidence`,
        file,
        uploadedBy
      });
      if (!res.ok || !res.data) {
        setError(res.error || 'Gagal mengunggah file ke Google Drive.');
      } else {
        setLastFile(res.data);
        onUploaded(res.data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Terjadi kesalahan saat upload.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="inline-flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept="image/*,.pdf,.xlsx,.xls,.csv,.doc,.docx,.ppt,.pptx"
          onChange={handleFileChange}
          disabled={!isConnected || uploading}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={!isConnected || uploading}
          title={
            isConnected
              ? 'Unggah file bukti langsung ke Google Drive'
              : 'Hubungkan Google Apps Script (VITE_GAS_API_URL) untuk mengaktifkan upload Google Drive'
          }
          className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold transition-colors ${
            compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
          } ${
            isConnected
              ? 'border-[#4B1C75]/40 bg-[#F1EAF8] text-[#4B1C75] hover:bg-[#F8F5FC]'
              : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
          }`}
        >
          {uploading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Mengunggah ke Drive...</span>
            </>
          ) : (
            <>
              <CloudUpload className="h-3.5 w-3.5" />
              <span>Upload ke Google Drive</span>
            </>
          )}
        </button>

        {(lastFile?.viewUrl || currentUrl) && (
          <a
            href={lastFile?.viewUrl || currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Lihat di Drive</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-1 text-[11px] text-rose-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
