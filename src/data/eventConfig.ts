export interface AiconEventConfig {
  productName: string;
  shortName: string;
  edition: string;
  year: string;
  badgeText: string;
  headline: string;
  supportingCopy: string;
  programs: string[];
  programsShort: string;
  conventionDate?: string;
  eventStatus?: string;
}

export const CURRENT_EVENT: AiconEventConfig = {
  productName: 'ADR Innovation Convention (AICON)',
  shortName: 'AICON',
  edition: 'AICON XII',
  year: '2027',
  badgeText: 'AICON XII · 2027',
  headline: 'Driving Improvement. Creating Impact.',
  supportingCopy:
    'AICON merupakan platform konvensi improvement dan innovation yang mempertemukan berbagai inisiatif perbaikan melalui dua program utama: Quality Control Circle (QCC) dan Quality Control Project (QCP).',
  programs: ['Quality Control Circle (QCC)', 'Quality Control Project (QCP)'],
  programsShort: '2 (QCC & QCP)',
};
