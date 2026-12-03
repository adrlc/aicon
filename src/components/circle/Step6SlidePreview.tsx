// src/components/circle/Step6SlidePreview.tsx
// 16:9 Presentation Slide Preview for Step 6 — Pelaksanaan Perbaikan

import React from 'react';
import {
  Wrench,
  CheckCircle2,
  Clock,
  User,
  AlertCircle,
  FileText,
  Calendar,
  HelpCircle,
  ExternalLink,
  ImageIcon
} from 'lucide-react';
import { RisalahSlide } from './Step1SlidePreview';
import {
  Step6BeforeData,
  Step6ImplementationItem,
  Step6AfterData,
  getImplementationStatusBadge
} from './step6Utils';

export interface Slide6ImplementationProps {
  slide: RisalahSlide;
  slideIndex: number;
  totalSlides: number;
  documentTitle: string;
  documentTheme: string;
  circleName?: string;
  beforeData: Step6BeforeData;
  implementations: Step6ImplementationItem[];
  afterData: Step6AfterData;
}

export const Slide6Implementation: React.FC<Slide6ImplementationProps> = ({
  beforeData,
  implementations,
  afterData
}) => {
  const doneCount = implementations.filter(i => i.status === 'Selesai').length;
  const inProgressCount = implementations.filter(i => i.status === 'Dalam Proses').length;

  return (
    <div className="h-full flex flex-col justify-between overflow-hidden text-[#1E293B]">
      {/* 2-Section Layout: Before-After Comparison (Top) and Execution Matrix (Bottom) */}
      <div className="flex flex-col gap-[2%] h-full min-h-0">

        {/* Top Section: Perbandingan Before vs After */}
        <div className="rounded-xl border border-[#CBD5E1] bg-white p-[2%] shadow-xs shrink-0">
          <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-[1%] mb-[1%]">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#008FA8]" />
              <h4 className="text-[clamp(10px,1.1vw,13px)] font-bold text-[#1E293B]">
                Perbandingan Kondisi Sebelum (Before) vs Sesudah (After)
              </h4>
            </div>
            <span className="text-[clamp(7px,0.7vw,9.5px)] font-semibold text-[#64748B]">
              Indikator: {beforeData.indicator || 'Indikator Utama Step 3'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {/* Left Card: Before Condition */}
            <div className="rounded-lg border border-[#E2E8F0] bg-[#FFFBEB] p-2 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-[clamp(6.5px,0.65vw,9px)] font-bold text-amber-800 uppercase tracking-wider">
                    Kondisi Sebelum (Baseline Step 3)
                  </span>
                  <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[clamp(7px,0.7vw,9.5px)] font-black text-amber-900">
                    Baseline: {beforeData.baseline || '—'} {beforeData.unit || ''}
                  </span>
                </div>
                <p className="text-[clamp(7px,0.72vw,10px)] text-[#475569] line-clamp-2 mb-1">
                  {beforeData.description || 'Kondisi awal masalah operasional yang teramati sebelum perbaikan.'}
                </p>
              </div>
              <div className="flex items-center justify-between text-[clamp(6px,0.6vw,8.5px)] text-[#64748B] pt-1 border-t border-amber-200/60">
                <span>Target: {beforeData.target || '—'} {beforeData.unit || ''}</span>
                {beforeData.evidenceUrl && (
                  <span className="truncate max-w-[50%] text-[#008FA8] font-medium flex items-center gap-0.5">
                    <ImageIcon className="h-2 w-2 shrink-0" /> Bukti Sebelum
                  </span>
                )}
              </div>
            </div>

            {/* Right Card: After Condition */}
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F0FDF4] p-2 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-[clamp(6.5px,0.65vw,9px)] font-bold text-emerald-800 uppercase tracking-wider">
                    Kondisi Sesudah (Realisasi Pengukuran)
                  </span>
                  {afterData.afterValue ? (
                    <span className="shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[clamp(7px,0.7vw,9.5px)] font-black text-emerald-900">
                      Realisasi: {afterData.afterValue} {afterData.unit || ''}
                    </span>
                  ) : (
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[clamp(6.5px,0.65vw,9px)] font-semibold text-slate-600">
                      Dalam Pengukuran
                    </span>
                  )}
                </div>
                <p className="text-[clamp(7px,0.72vw,10px)] text-[#475569] line-clamp-2 mb-1">
                  {afterData.notes || 'Pengukuran kondisi aktual di lapangan setelah tindakan perbaikan diterapkan.'}
                </p>
              </div>
              <div className="flex items-center justify-between text-[clamp(6px,0.6vw,8.5px)] text-[#64748B] pt-1 border-t border-emerald-200/60">
                <span className="truncate max-w-[60%]">
                  Sumber: {afterData.source || 'Laporan Pengukuran Lapangan'}
                </span>
                <span className="text-[clamp(6px,0.6vw,8.5px)] text-[#64748B]">
                  Periode: {afterData.period || '—'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Section: Matriks Pelaksanaan Tindakan & Trial */}
        <div className="flex-1 min-h-0 flex flex-col rounded-xl border border-[#CBD5E1] bg-white p-[2%] shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-[1%] mb-[1%] shrink-0">
            <div className="flex items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5 text-[#008FA8]" />
              <h4 className="text-[clamp(10px,1.1vw,13px)] font-bold text-[#1E293B]">
                Matriks Pelaksanaan Tindakan Perbaikan & Uji Coba (Trial)
              </h4>
            </div>
            <div className="flex items-center gap-2 text-[clamp(7px,0.7vw,9.5px)] font-semibold">
              <span className="rounded bg-emerald-100 text-emerald-800 px-1.5 py-0.5">
                {doneCount} Selesai
              </span>
              <span className="rounded bg-blue-100 text-blue-800 px-1.5 py-0.5">
                {inProgressCount} Proses
              </span>
              <span className="text-[#64748B]">
                Total: {implementations.length} Tindakan
              </span>
            </div>
          </div>

          {implementations.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-[clamp(8px,0.85vw,11px)] text-[#94A3B8] italic">
              Belum ada tindakan perbaikan dari Step 5 yang dicatat.
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto">
              <table className="w-full border-collapse text-left text-[clamp(6.5px,0.7vw,9.5px)]">
                <thead className="bg-[#F1F5F9] sticky top-0 z-10 text-[#475569] font-bold">
                  <tr>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0] w-6 text-center">No</th>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0] w-1/4">Tindakan Terkait (Step 5)</th>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0]">PIC & Tanggal</th>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0] text-center w-24">Status</th>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0] w-1/3">Hasil Pelaksanaan Aktual</th>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0]">Uji Coba / Trial</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {implementations.map((item, i) => {
                    const badge = getImplementationStatusBadge(item.status);
                    return (
                      <tr key={item.id || i} className="hover:bg-[#F8FAFC]">
                        <td className="py-1 px-1.5 text-center font-bold text-[#64748B]">{i + 1}</td>
                        <td className="py-1 px-1.5 font-bold text-[#1E293B]">
                          <div className="line-clamp-2">{item.actionName || '—'}</div>
                          {item.rootCauseNames && item.rootCauseNames.length > 0 && (
                            <span className="text-[clamp(5.5px,0.58vw,8px)] font-normal text-[#008FA8] block truncate">
                              Akar: {item.rootCauseNames.join(', ')}
                            </span>
                          )}
                        </td>
                        <td className="py-1 px-1.5 text-[#475569] whitespace-nowrap">
                          <div className="flex items-center gap-0.5">
                            <User className="h-2.5 w-2.5 text-[#94A3B8] shrink-0" />
                            <span className="truncate max-w-[85px] font-medium text-[#1E293B]">
                              {item.actualPic || item.plannedPic || '—'}
                            </span>
                          </div>
                          <div className="flex items-center gap-0.5 text-[clamp(5.5px,0.58vw,8px)] text-[#64748B]">
                            <Calendar className="h-2 w-2 text-[#94A3B8] shrink-0" />
                            <span className="truncate max-w-[85px]">
                              {item.actualDate || item.plannedDate || '—'}
                            </span>
                          </div>
                        </td>
                        <td className="py-1 px-1.5 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[clamp(6px,0.62vw,8.5px)] font-bold border ${badge.bg} ${badge.text} ${badge.border}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-1 px-1.5 text-[#475569]">
                          <div className="line-clamp-2">
                            {item.actualResult || (
                              <span className="text-[#94A3B8] italic">Belum ada catatan hasil.</span>
                            )}
                          </div>
                          {item.obstacles && (
                            <div className="text-[clamp(5.5px,0.58vw,8px)] text-rose-600 truncate mt-0.5">
                              Kendala: {item.obstacles}
                            </div>
                          )}
                        </td>
                        <td className="py-1 px-1.5 text-[#475569]">
                          {item.trial.hasTrial ? (
                            <div className="line-clamp-2 text-[clamp(6px,0.62vw,8.5px)]">
                              <span className="font-semibold text-[#008FA8]">Trial: </span>
                              {item.trial.trialResult || 'Uji coba berjalan'}
                            </div>
                          ) : (
                            <span className="text-[#94A3B8] text-[clamp(6px,0.6vw,8px)] italic">
                              Tanpa trial
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
