import React from 'react';

interface TextRow {
  type: 'text';
  dimension: string;
  qcc: string;
  qcp: string;
}

interface RoleRow {
  type: 'role';
  dimension: string;
  qccRoles: { role: string; level: string }[];
  qcpRoles: { role: string; level: string }[];
}

type ComparisonItem = TextRow | RoleRow;

export const ComparisonSection: React.FC = () => {
  const comparisonData: ComparisonItem[] = [
    {
      type: 'text',
      dimension: 'Purpose',
      qcc: 'Improvement berkelanjutan pada area kerja.',
      qcp: 'Menyelesaikan masalah strategic di tingkat bisnis.',
    },
    {
      type: 'text',
      dimension: 'Team',
      qcc: 'Kelompok kecil dari area/departemen yang sama.',
      qcp: 'Tim lintas departemen.',
    },
    {
      type: 'text',
      dimension: 'Team Size',
      qcc: '2–11 anggota, atau 3–12 termasuk Circle Leader.',
      qcp: 'Tidak dibatasi',
    },
    {
      type: 'text',
      dimension: 'Character',
      qcc: 'Bottom-up · Rutin · Berkelanjutan · Sukarela',
      qcp: 'Project-based · Cross-functional · Strategic',
    },
    {
      type: 'text',
      dimension: 'Scope',
      qcc: 'Masalah spesifik di area/proses kerja.',
      qcp: 'Masalah strategic tingkat bisnis dan lintas fungsi',
    },
    {
      type: 'text',
      dimension: 'Method',
      qcc: '8-Step Risalah',
      qcp: 'DMAIC',
    },
    {
      type: 'role',
      dimension: 'Participant / Role Level',
      qccRoles: [
        { role: 'Anggota', level: 'Operator → Sub Seksi' },
        { role: 'Circle Leader', level: 'level Sub Seksi' },
        { role: 'Facilitator', level: 'minimal level Seksi' },
      ],
      qcpRoles: [
        { role: 'Champion', level: 'Direksi' },
        { role: 'Sponsor', level: 'Kepala Divisi / Kepala Pabrik' },
        { role: 'Project Owner', level: 'level Departemen' },
        { role: 'Project Team / Anggota', level: 'Staff ke atas' },
      ],
    },
    {
      type: 'text',
      dimension: 'Submission',
      qcc: 'Digital Form',
      qcp: 'PDF/PPT per DMAIC',
    },
  ];

  return (
    <section id="compare" className="relative py-20 sm:py-24 lg:py-28 bg-[var(--color-background)] border-t border-[var(--color-border)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-3xl mb-12 sm:mb-16 text-left">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-primary)] mb-3">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-primary)]" />
            <span>PROGRAM COMPARISON</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-[var(--color-text)] tracking-[-0.03em] font-heading leading-tight text-balance">
            QCC vs QCP
          </h2>

          <p className="mt-4 text-base sm:text-lg text-[var(--color-text-muted)] leading-relaxed text-balance">
            Two improvement approaches with different characteristics and scopes, within one AICON ecosystem.
          </p>
        </div>

        {/* Outer Single Comparison Surface */}
        <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] shadow-xs overflow-hidden">
          {/* Desktop Table View (md and up) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-background-soft)]">
                  <th scope="col" className="py-5 px-6 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] w-1/4">
                    Dimension
                  </th>
                  <th scope="col" className="py-5 px-6 w-[37.5%] border-l border-[var(--color-border)] text-left">
                    <div className="flex flex-col">
                      <span className="text-2xl font-extrabold font-heading text-[var(--color-text)] tracking-tight">QCC</span>
                      <span className="text-xs font-semibold text-[var(--color-primary)]">
                        Quality Control Circle
                      </span>
                    </div>
                  </th>
                  <th scope="col" className="py-5 px-6 w-[37.5%] border-l border-[var(--color-border)] text-left">
                    <div className="flex flex-col">
                      <span className="text-2xl font-extrabold font-heading text-[var(--color-text)] tracking-tight">QCP</span>
                      <span className="text-xs font-semibold text-[var(--color-primary)]">
                        Quality Control Project
                      </span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] text-sm">
                {comparisonData.map((row, idx) => (
                  <tr key={idx}>
                    <td className="py-5 px-6 font-bold text-[var(--color-text)] align-top text-xs sm:text-sm">
                      {row.dimension}
                    </td>

                    {row.type === 'text' ? (
                      <>
                        <td className="py-5 px-6 text-[var(--color-text)] border-l border-[var(--color-border)] align-top leading-relaxed font-medium">
                          {row.dimension === 'Method' ? (
                            <span className="font-bold text-[var(--color-primary)]">{row.qcc}</span>
                          ) : (
                            row.qcc
                          )}
                        </td>
                        <td className="py-5 px-6 text-[var(--color-text)] border-l border-[var(--color-border)] align-top leading-relaxed font-medium">
                          {row.dimension === 'Method' ? (
                            <span className="font-bold text-[var(--color-primary)]">{row.qcp}</span>
                          ) : (
                            row.qcp
                          )}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="py-5 px-6 text-[var(--color-text)] border-l border-[var(--color-border)] align-top">
                          <div className="space-y-2 text-xs sm:text-sm">
                            {row.qccRoles.map((r, rIdx) => (
                              <div key={rIdx} className="leading-snug">
                                <span className="font-bold text-[var(--color-text)]">{r.role}:</span>{' '}
                                <span className="text-[var(--color-text-muted)] font-medium">{r.level}</span>
                              </div>
                            ))}
                          </div>
                        </td>
                        <td className="py-5 px-6 text-[var(--color-text)] border-l border-[var(--color-border)] align-top">
                          <div className="space-y-2 text-xs sm:text-sm">
                            {row.qcpRoles.map((r, rIdx) => (
                              <div key={rIdx} className="leading-snug">
                                <span className="font-bold text-[var(--color-text)]">{r.role}:</span>{' '}
                                <span className="text-[var(--color-text-muted)] font-medium">{r.level}</span>
                              </div>
                            ))}
                          </div>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Editorial View (below md) */}
          <div className="block md:hidden divide-y divide-[var(--color-border)]">
            {comparisonData.map((row, idx) => (
              <div key={idx} className="p-5 sm:p-6 space-y-3.5 text-left">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {row.dimension}
                </div>

                <div className="space-y-3 pt-1">
                  {/* QCC */}
                  <div className="pl-3.5 border-l-2 border-[var(--color-primary)]">
                    <span className="text-xs font-bold tracking-wider text-[var(--color-primary)] block mb-1">
                      QCC
                    </span>
                    {row.type === 'text' ? (
                      <p className="text-sm font-medium text-[var(--color-text)] leading-relaxed">
                        {row.dimension === 'Method' ? (
                          <span className="font-bold text-[var(--color-primary)]">{row.qcc}</span>
                        ) : (
                          row.qcc
                        )}
                      </p>
                    ) : (
                      <div className="space-y-1.5 text-xs sm:text-sm text-[var(--color-text)]">
                        {row.qccRoles.map((r, rIdx) => (
                          <div key={rIdx} className="leading-snug">
                            <span className="font-bold">{r.role}:</span>{' '}
                            <span className="text-[var(--color-text-muted)]">{r.level}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* QCP */}
                  <div className="pl-3.5 border-l-2 border-[var(--color-primary)]">
                    <span className="text-xs font-bold tracking-wider text-[var(--color-primary)] block mb-1">
                      QCP
                    </span>
                    {row.type === 'text' ? (
                      <p className="text-sm font-medium text-[var(--color-text)] leading-relaxed">
                        {row.dimension === 'Method' ? (
                          <span className="font-bold text-[var(--color-primary)]">{row.qcp}</span>
                        ) : (
                          row.qcp
                        )}
                      </p>
                    ) : (
                      <div className="space-y-1.5 text-xs sm:text-sm text-[var(--color-text)]">
                        {row.qcpRoles.map((r, rIdx) => (
                          <div key={rIdx} className="leading-snug">
                            <span className="font-bold">{r.role}:</span>{' '}
                            <span className="text-[var(--color-text-muted)]">{r.level}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

export default ComparisonSection;
