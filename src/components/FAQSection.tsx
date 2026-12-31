import React, { useState } from 'react';
import { Plus, Minus } from 'lucide-react';

interface FAQItem {
  id: string;
  num: string;
  question: string;
  answer: string;
}

export const FAQSection: React.FC = () => {
  const [openId, setOpenId] = useState<string | null>('faq-1');

  const faqs: FAQItem[] = [
    {
      id: 'faq-1',
      num: '01',
      question: 'Apa itu AICON?',
      answer:
        'ADR Innovation Convention (AICON) merupakan platform konvensi improvement dan innovation yang mempertemukan berbagai inisiatif perbaikan melalui dua program utama: Quality Control Circle (QCC) dan Quality Control Project (QCP).',
    },
    {
      id: 'faq-2',
      num: '02',
      question: 'Apa saja program dalam AICON?',
      answer:
        'AICON memiliki dua program utama:\n- Quality Control Circle (QCC)\n- Quality Control Project (QCP)',
    },
    {
      id: 'faq-3',
      num: '03',
      question: 'Apa perbedaan QCC dan QCP?',
      answer:
        'QCC berfokus pada improvement berkelanjutan pada area kerja dengan metode 8-Step Risalah.\n\nQCP berfokus pada penyelesaian masalah strategic di tingkat bisnis dengan metode DMAIC.',
    },
    {
      id: 'faq-4',
      num: '04',
      question: 'Siapa yang dapat mengikuti QCC?',
      answer:
        'Anggota: Operator → Sub Seksi\nCircle Leader: level Sub Seksi\nFacilitator: minimal level Seksi',
    },
    {
      id: 'faq-5',
      num: '05',
      question: 'Siapa yang dapat mengikuti QCP?',
      answer:
        'Champion: Direksi\nSponsor: Kepala Divisi / Kepala Pabrik\nProject Owner: level Departemen\nProject Team / Anggota: Staff ke atas',
    },
    {
      id: 'faq-6',
      num: '06',
      question: 'Apa metode yang digunakan?',
      answer:
        'QCC menggunakan metode 8-Step Risalah.\nQCP menggunakan metode DMAIC.',
    },
    {
      id: 'faq-7',
      num: '07',
      question: 'Bagaimana tahapan AICON?',
      answer:
        '01 Registrasi\n02 Pengumpulan Risalah\n03 Penyisihan\n04 Penjurian Final\n05 Konvensi & Penghargaan / Awarding',
    },
    {
      id: 'faq-8',
      num: '08',
      question: 'Bagaimana cara mengikuti AICON?',
      answer:
        'Pengguna dapat memilih program yang sesuai dengan karakter dan cakupan inisiatif:\n- QCC → Pelajari QCC\n- QCP → Pelajari QCP',
    },
  ];

  const toggleFAQ = (id: string) => {
    setOpenId(openId === id ? null : id);
  };

  return (
    <section id="faq" className="relative pt-28 pb-20 sm:py-24 lg:py-28 bg-[var(--color-background-soft)] border-t border-[var(--color-border)]">
      <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-3xl mb-12 sm:mb-16 text-left">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-primary)] mb-3">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-primary)]" />
            <span>FAQ</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-[var(--color-text)] tracking-[-0.03em] font-heading leading-tight text-balance">
            Frequently Asked Questions
          </h2>
        </div>

        {/* Clean Editorial Accordion with Horizontal Dividers */}
        <div className="border-t border-b border-[var(--color-border)] divide-y divide-[var(--color-border)]">
          {faqs.map((faq) => {
            const isOpen = openId === faq.id;
            return (
              <div key={faq.id} className="py-1">
                <button
                  type="button"
                  id={`faq-btn-${faq.id}`}
                  aria-controls={`faq-answer-${faq.id}`}
                  onClick={() => toggleFAQ(faq.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-start justify-between py-5 text-left cursor-pointer transition-colors group focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-md"
                >
                  <div className="flex items-baseline gap-4 sm:gap-6 pr-6">
                    <span className="font-mono text-xs sm:text-sm font-bold text-[var(--color-primary)] tracking-wider shrink-0">
                      {faq.num}
                    </span>
                    <span className="text-base sm:text-lg font-bold text-[var(--color-text)] group-hover:text-[var(--color-primary)] transition-colors font-heading leading-snug">
                      {faq.question}
                    </span>
                  </div>

                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--color-background)] border border-[var(--color-border)] text-[var(--color-text-muted)] group-hover:border-[var(--color-primary)] group-hover:text-[var(--color-primary)] transition-colors mt-0.5">
                    {isOpen ? (
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    )}
                  </div>
                </button>

                {isOpen && (
                  <div
                    id={`faq-answer-${faq.id}`}
                    role="region"
                    aria-labelledby={`faq-btn-${faq.id}`}
                    className="pb-6 pl-9 sm:pl-12 pr-6 text-sm sm:text-base leading-relaxed text-[var(--color-text-muted)]"
                  >
                    <p className="whitespace-pre-line font-normal">{faq.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default FAQSection;
