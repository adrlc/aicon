import React from 'react';
import { Target, CheckCircle2, Clock, MapPin, User, DollarSign, Wrench } from 'lucide-react';
import { RisalahSlide } from './Step1SlidePreview';

export interface Slide5ActionPlanItem {
  id: string;
  rootCause: string;
  rootCauseIds?: string[];
  solutionName?: string;
  what: string;
  why: string;
  where: string;
  when: string;
  who: string;
  how: string;
  howMuch: string;
}

export interface Slide5SelectedSolutionItem {
  rootCauseId: string;
  rootCauseName: string;
  solutionName: string;
  averageScore: number;
  selectionReason: string;
  alternativesCount: number;
}

export interface Slide5ImprovementPlanProps {
  slide: RisalahSlide;
  slideIndex: number;
  totalSlides: number;
  documentTitle: string;
  documentTheme: string;
  circleName?: string;
  selectedSolutions: Slide5SelectedSolutionItem[];
  actionPlans: Slide5ActionPlanItem[];
  totalRootCausesCount: number;
}

export const Slide5ImprovementPlan: React.FC<Slide5ImprovementPlanProps> = ({
  selectedSolutions,
  actionPlans,
  totalRootCausesCount
}) => {
  return (
    <div className="h-full flex flex-col justify-between overflow-hidden text-[#1E293B]">
      {/* 2-Section Layout: Solutions Matrix (Top) and 5W2H Action Plan (Bottom) */}
      <div className="flex flex-col gap-[2%] h-full min-h-0">
        
        {/* Top Section: Ringkasan Solusi Terpilih per Akar Masalah */}
        <div className="rounded-xl border border-[#CBD5E1] bg-white p-[2%] shadow-xs shrink-0">
          <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-[1%] mb-[1%]">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[#008FA8]" />
              <h4 className="text-[clamp(10px,1.1vw,13px)] font-bold text-[#1E293B]">
                Solusi Terpilih Hasil Evaluasi Alternatif (Matriks 1–10)
              </h4>
            </div>
            <span className="text-[clamp(7px,0.7vw,9.5px)] font-semibold text-[#64748B]">
              {selectedSolutions.length} dari {totalRootCausesCount} Akar Masalah Terpilih
            </span>
          </div>

          {selectedSolutions.length === 0 ? (
            <div className="py-2 text-center text-[clamp(8px,0.8vw,11px)] text-[#94A3B8] italic">
              Belum ada solusi yang dipilih pada evaluasi alternatif Step 5.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {selectedSolutions.map((item, idx) => (
                <div
                  key={item.rootCauseId || idx}
                  className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="text-[clamp(6.5px,0.65vw,9px)] font-bold text-[#008FA8] uppercase tracking-wider truncate">
                        Akar Masalah #{idx + 1}
                      </span>
                      <span className="shrink-0 rounded bg-emerald-100 px-1 py-0.2 text-[clamp(6.5px,0.65vw,9px)] font-black text-emerald-800">
                        Skor: {item.averageScore.toFixed(1)} / 10
                      </span>
                    </div>
                    <p className="text-[clamp(7px,0.72vw,10px)] font-semibold text-[#334155] line-clamp-1 mb-1" title={item.rootCauseName}>
                      {item.rootCauseName}
                    </p>
                    <div className="rounded bg-white border border-[#E2E8F0] p-1.5 mb-1">
                      <div className="text-[clamp(6px,0.6vw,8.5px)] font-bold text-[#64748B] uppercase">Solusi Terpilih:</div>
                      <p className="text-[clamp(7.5px,0.8vw,11px)] font-bold text-[#0F172A] line-clamp-2">
                        {item.solutionName}
                      </p>
                    </div>
                  </div>
                  <p className="text-[clamp(6.5px,0.65vw,9px)] text-[#64748B] line-clamp-1 italic">
                    Alasan: {item.selectionReason || 'Berdasarkan pertimbangan kelayakan.'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Section: Rencana Tindakan 5W2H (RENANG) */}
        <div className="flex-1 min-h-0 flex flex-col rounded-xl border border-[#CBD5E1] bg-white p-[2%] shadow-xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-[1%] mb-[1%] shrink-0">
            <div className="flex items-center gap-1.5">
              <Target className="h-3.5 w-3.5 text-[#008FA8]" />
              <h4 className="text-[clamp(10px,1.1vw,13px)] font-bold text-[#1E293B]">
                Rencana Pelaksanaan Perbaikan (5W2H / RENANG)
              </h4>
            </div>
            <span className="text-[clamp(7px,0.7vw,9.5px)] font-semibold text-[#64748B]">
              {actionPlans.length} Tindakan Terjadwal
            </span>
          </div>

          {actionPlans.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-[clamp(8px,0.85vw,11px)] text-[#94A3B8] italic">
              Belum ada rencana tindakan 5W2H yang ditambahkan.
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto">
              <table className="w-full border-collapse text-left text-[clamp(6.5px,0.7vw,9.5px)]">
                <thead className="bg-[#F1F5F9] sticky top-0 z-10 text-[#475569] font-bold">
                  <tr>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0] w-6 text-center">No</th>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0] w-1/4">What (Tindakan)</th>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0] w-1/6">Why (Tujuan)</th>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0]">Where</th>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0]">When</th>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0]">Who (PIC)</th>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0] w-1/6">How (Metode)</th>
                    <th className="py-1 px-1.5 border-b border-[#E2E8F0] text-right">How Much</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {actionPlans.map((plan, i) => (
                    <tr key={plan.id || i} className="hover:bg-[#F8FAFC]">
                      <td className="py-1 px-1.5 text-center font-bold text-[#64748B]">{i + 1}</td>
                      <td className="py-1 px-1.5 font-bold text-[#1E293B]">
                        <div className="line-clamp-2">{plan.what || '—'}</div>
                        {plan.rootCause && (
                          <span className="text-[clamp(5.5px,0.58vw,8px)] font-normal text-[#008FA8] block truncate">
                            Untuk: {plan.rootCause}
                          </span>
                        )}
                      </td>
                      <td className="py-1 px-1.5 text-[#475569]">
                        <div className="line-clamp-2">{plan.why || '—'}</div>
                      </td>
                      <td className="py-1 px-1.5 text-[#475569] whitespace-nowrap">
                        <div className="flex items-center gap-0.5">
                          <MapPin className="h-2.5 w-2.5 text-[#94A3B8] shrink-0" />
                          <span className="truncate max-w-[80px]">{plan.where || '—'}</span>
                        </div>
                      </td>
                      <td className="py-1 px-1.5 text-[#475569] whitespace-nowrap">
                        <div className="flex items-center gap-0.5">
                          <Clock className="h-2.5 w-2.5 text-[#94A3B8] shrink-0" />
                          <span className="truncate max-w-[80px]">{plan.when || '—'}</span>
                        </div>
                      </td>
                      <td className="py-1 px-1.5 font-semibold text-[#1E293B] whitespace-nowrap">
                        <div className="flex items-center gap-0.5">
                          <User className="h-2.5 w-2.5 text-[#94A3B8] shrink-0" />
                          <span className="truncate max-w-[80px]">{plan.who || '—'}</span>
                        </div>
                      </td>
                      <td className="py-1 px-1.5 text-[#475569]">
                        <div className="line-clamp-2">{plan.how || '—'}</div>
                      </td>
                      <td className="py-1 px-1.5 text-right font-semibold text-emerald-700 whitespace-nowrap">
                        {plan.howMuch || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
