import React from 'react';
import { GitBranch, CheckCircle2, AlertTriangle, Layers, HelpCircle, FileText } from 'lucide-react';
import { RisalahSlide } from './Step1SlidePreview';

export interface FishboneCauseItem {
  id: string;
  category: 'Man' | 'Machine' | 'Method' | 'Material' | 'Environment' | string;
  cause: string;
  evidence?: string;
  sourceObservationId?: string;
  sourceObservationText?: string;
  needsWhyAnalysis?: boolean;
}

export interface WhyLevelItem {
  level: number;
  question: string;
  answer: string;
  evidence?: string;
  isReviewed?: boolean;
}

export interface WhyPathItem {
  id: string;
  pathTitle?: string;
  sourceActualId?: string;
  sourceActualText: string;
  sourceFactor?: string;
  sourceFishboneId?: string;
  sourceFishboneCause?: string;
  levels: WhyLevelItem[];
  rootCauseCandidate: string;
  isConcluded: boolean;
  needsFurtherAnalysis?: boolean;
  conclusionNotes?: string;
  needsReview?: boolean;
  reviewReason?: string;
}

export interface RootCauseItem {
  id: string;
  rootCause: string;
  sourceActual: string;
  sourceActualIds?: string[];
  sourceWhyPathId?: string;
  whyChain: string;
  verificationMethod?: string;
  verificationEvidence?: string;
  verification?: string;
  status: 'Belum diverifikasi' | 'Didukung bukti' | 'Tidak didukung bukti' | 'Perlu analisis lanjutan' | string;
  needsReview?: boolean;
  reviewReason?: string;
}

export interface Slide4CauseEffectProps {
  slide: RisalahSlide;
  slideIndex: number;
  totalSlides: number;
  documentTitle: string;
  documentTheme: string;
  circleName?: string;
  fishboneCauses: FishboneCauseItem[];
  whyPaths: WhyPathItem[];
  rootCauses: RootCauseItem[];
  influentialCount: number;
}

export const Slide4CauseEffect: React.FC<Slide4CauseEffectProps> = ({
  fishboneCauses,
  whyPaths,
  rootCauses,
  influentialCount
}) => {
  const categories = ['Man', 'Machine', 'Method', 'Material', 'Environment'] as const;

  const categoryCounts = categories.map(cat => ({
    cat,
    causes: fishboneCauses.filter(c => c.category === cat),
    needsWhy: fishboneCauses.filter(c => c.category === cat && c.needsWhyAnalysis).length
  }));

  const verifiedRoots = rootCauses.filter(r => r.status === 'Didukung bukti');

  return (
    <div className="h-full flex flex-col justify-between overflow-hidden text-[#1E293B]">
      {/* 2-Column Presentation Grid */}
      <div className="grid grid-cols-12 gap-[2%] h-full min-h-0 items-stretch">
        {/* Left Column (5 Cols): Fishbone 4M+1E Mapping */}
        <div className="col-span-5 flex flex-col justify-between rounded-xl border border-[#CBD5E1] bg-white p-[2.5%] shadow-xs min-h-0">
          <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-[1.5%]">
            <div className="flex items-center gap-1.5">
              <Layers className="h-3.5 w-3.5 text-[#008FA8]" />
              <h4 className="text-[clamp(10px,1.1vw,14px)] font-bold text-[#1E293B]">
                Pemetaan Fishbone (4M+1E)
              </h4>
            </div>
            <span className="text-[clamp(7px,0.75vw,10px)] font-semibold text-[#64748B]">
              {fishboneCauses.length} Dugaan Penyebab
            </span>
          </div>

          <div className="flex-1 min-h-0 py-[1.5%] overflow-y-auto space-y-[2%]">
            {categoryCounts.map(({ cat, causes, needsWhy }) => (
              <div
                key={cat}
                className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-[2%] text-[clamp(7px,0.75vw,10px)]"
              >
                <div className="flex items-center justify-between font-bold text-[#334155] mb-[1%]">
                  <span className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#008FA8]" />
                    {cat}
                  </span>
                  <span className="text-[clamp(6.5px,0.7vw,9px)] text-[#64748B]">
                    {causes.length} penyebab · {needsWhy} ke Why Analysis
                  </span>
                </div>
                {causes.length === 0 ? (
                  <p className="text-[#94A3B8] italic text-[clamp(6.5px,0.7vw,9px)]">Tidak ada dugaan penyebab</p>
                ) : (
                  <ul className="space-y-[1%]">
                    {causes.slice(0, 3).map((c, i) => (
                      <li key={c.id || i} className="flex items-start gap-1 text-[#475569]">
                        <span className="text-[#008FA8]">•</span>
                        <span className="truncate">{c.cause}</span>
                        {c.needsWhyAnalysis && (
                          <span className="shrink-0 text-[clamp(6px,0.6vw,8px)] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1 rounded">
                            Why
                          </span>
                        )}
                      </li>
                    ))}
                    {causes.length > 3 && (
                      <li className="text-[clamp(6px,0.6vw,8px)] text-[#94A3B8] italic">
                        +{causes.length - 3} penyebab lainnya...
                      </li>
                    )}
                  </ul>
                )}
              </div>
            ))}
          </div>

          <div className="border-t border-[#F1F5F9] pt-[1.5%] flex items-center justify-between text-[clamp(6.5px,0.7vw,9px)] text-[#64748B]">
            <span>Kondisi Berpengaruh Step 2: <strong>{influentialCount}</strong></span>
            <span>Perlu Why Analysis: <strong>{fishboneCauses.filter(c => c.needsWhyAnalysis).length}</strong></span>
          </div>
        </div>

        {/* Right Column (7 Cols): Why Analysis Chains & Verified Root Causes */}
        <div className="col-span-7 flex flex-col justify-between rounded-xl border border-[#CBD5E1] bg-white p-[2.5%] shadow-xs min-h-0 space-y-[2%]">
          {/* Top Half: Why Analysis Paths Summary */}
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-[1%] mb-[1%]">
              <div className="flex items-center gap-1.5">
                <GitBranch className="h-3.5 w-3.5 text-[#008FA8]" />
                <h4 className="text-[clamp(9.5px,1vw,13px)] font-bold text-[#1E293B]">
                  Penelusuran Why Analysis per Kondisi Aktual
                </h4>
              </div>
              <span className="text-[clamp(6.5px,0.7vw,9px)] font-semibold text-[#008FA8]">
                {whyPaths.length} Jalur Analisis
              </span>
            </div>

            <div className="flex-1 overflow-y-auto space-y-[1.5%] pr-1">
              {whyPaths.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center p-3 text-[clamp(7px,0.8vw,10.5px)] text-[#94A3B8]">
                  Belum ada jalur Why Analysis yang dicatat.
                </div>
              ) : (
                whyPaths.map((p, idx) => (
                  <div
                    key={p.id || idx}
                    className="rounded-lg border border-[#E2E8F0] bg-white p-[2%] shadow-2xs space-y-[1%]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#006F80] text-[clamp(7px,0.8vw,10.5px)] truncate max-w-[70%]">
                        {p.pathTitle || `Jalur #${idx + 1}`}
                      </span>
                      <span className={`px-1.5 py-0.2 rounded text-[clamp(6px,0.65vw,8.5px)] font-bold ${
                        p.isConcluded ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {p.isConcluded ? 'Selesai' : 'Dalam Proses'}
                      </span>
                    </div>

                    <div className="text-[clamp(6.5px,0.7vw,9.5px)] text-[#475569] leading-snug">
                      <span className="font-semibold text-[#1E293B]">Kondisi:</span> {p.sourceActualText}
                    </div>

                    {/* Chain snippet */}
                    <div className="flex flex-wrap items-center gap-1 text-[clamp(6px,0.65vw,8.5px)] text-[#64748B]">
                      {p.levels.map((lvl, lIdx) => (
                        <React.Fragment key={lIdx}>
                          <span className="rounded bg-[#F1F5F9] px-1 py-0.2 font-medium text-[#334155]">
                            W{lvl.level}: {lvl.answer.slice(0, 18)}..
                          </span>
                          {lIdx < p.levels.length - 1 && <span>→</span>}
                        </React.Fragment>
                      ))}
                    </div>

                    {p.rootCauseCandidate && (
                      <div className="text-[clamp(6.5px,0.7vw,9.5px)] font-semibold text-rose-700">
                        ↳ Akar: {p.rootCauseCandidate}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Bottom Half: Root Causes & Verification Table */}
          <div className="flex-1 min-h-0 flex flex-col border-t border-[#F1F5F9] pt-[1.5%]">
            <div className="flex items-center justify-between pb-[1%] mb-[1%]">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <h4 className="text-[clamp(9.5px,1vw,13px)] font-bold text-[#1E293B]">
                  Daftar Akar Penyebab & Hasil Verifikasi (Step 4 → Step 5)
                </h4>
              </div>
              <span className="text-[clamp(6.5px,0.7vw,9px)] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full">
                {verifiedRoots.length}/{rootCauses.length} Terverifikasi
              </span>
            </div>

            <div className="flex-1 overflow-y-auto">
              {rootCauses.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center p-3 text-[clamp(7px,0.8vw,10.5px)] text-[#94A3B8]">
                  Belum ada akar penyebab yang didaftarkan.
                </div>
              ) : (
                <table className="w-full text-left text-[clamp(6.5px,0.7vw,9.5px)] border-collapse">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[clamp(6px,0.65vw,8.5px)] font-bold text-[#475569]">
                      <th className="py-1 px-1.5 w-6 text-center">No</th>
                      <th className="py-1 px-1.5 min-w-[120px]">Uraian Akar Penyebab</th>
                      <th className="py-1 px-1.5 min-w-[100px]">Rujukan Kondisi Aktual</th>
                      <th className="py-1 px-1.5 min-w-[90px]">Metode & Bukti</th>
                      <th className="py-1 px-1.5 w-24 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F6]">
                    {rootCauses.map((rc, idx) => (
                      <tr key={rc.id || idx} className="hover:bg-[#F8FAFC]/60">
                        <td className="py-1 px-1.5 text-center text-[#94A3B8] font-bold">{idx + 1}</td>
                        <td className="py-1 px-1.5 font-bold text-[#1E293B]">{rc.rootCause}</td>
                        <td className="py-1 px-1.5 text-[#64748B] truncate max-w-[120px]">{rc.sourceActual || '—'}</td>
                        <td className="py-1 px-1.5 text-[#475569]">
                          <div className="truncate">{rc.verificationMethod || rc.verification || '—'}</div>
                          {rc.verificationEvidence && (
                            <div className="text-[clamp(5.5px,0.6vw,8px)] text-[#64748B] italic truncate">
                              Bukti: {rc.verificationEvidence}
                            </div>
                          )}
                        </td>
                        <td className="py-1 px-1.5 text-center">
                          <span className={`inline-flex px-1.5 py-0.2 rounded-full font-bold text-[clamp(6px,0.65vw,8.5px)] ${
                            rc.status === 'Didukung bukti'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : rc.status === 'Tidak didukung bukti'
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : rc.status === 'Perlu analisis lanjutan'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-slate-100 text-slate-600 border border-slate-200'
                          }`}>
                            {rc.status || 'Belum diverifikasi'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
