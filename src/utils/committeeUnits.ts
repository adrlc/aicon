// src/utils/committeeUnits.ts
// Official Komite QCC PIC Unit resolution:
// - Special SS location codes map from the "Lokasi" column:
//     SS-E/T -> SSF ELEMENT
//     SS-P5  -> SSF P5
//     SS-TGR -> SSF SPIN ON
// - All other units derive directly from "Sub Divisi".

export const SS_LOKASI_TO_PIC_UNIT: Record<string, string> = {
  'SS-E/T': 'SSF ELEMENT',
  'SS-P5': 'SSF P5',
  'SS-TGR': 'SSF SPIN ON'
};

export const SS_PIC_UNITS: string[] = ['SSF ELEMENT', 'SSF P5', 'SSF SPIN ON'];

export const SUB_DIVISI_TO_PIC_UNIT: Record<string, string> = {
  'PT PANATA JAYA MANDIRI': 'PJM',
  'PJM': 'PJM',
  'PT SELAMAT SEMPURNA TBK OTHERS PRODUCT': 'SSO',
  'SSO': 'SSO',
  'PT SELAMAT SEMPURNA TBK, HEAT EXCHANGES PRODUCT': 'SS HEP',
  'SS HEP': 'SS HEP',
  'PT HYDRAXLE PERKASA KAROSERI': 'HPK / HPSC',
  'HPK': 'HPK / HPSC',
  'HPSC': 'HPK / HPSC',
  'HPK / HPSC': 'HPK / HPSC',
  'PT HYDRAXLE PERKASA MANUFACTURING ENGINEERING': 'HPME',
  'HPME': 'HPME',
  'PT DINAMIKAJAYA BUMIPERSADA': 'DB',
  'DB': 'DB',
  'PT RUBBERINDO UNGGUL PERKASA': 'RUP',
  'RUP': 'RUP',
  'PT PRIMA HONEYCOMB INTERNATIONAL': 'PHI',
  'PHI': 'PHI',
  'PT PRAPAT TUNGGAL CIPTA': 'PTC',
  'PTC': 'PTC',
  'PT MANGATUR DHARMA': 'MD',
  'MD': 'MD',
  'HC & GA': 'HC & GA',
  'HC&GA': 'HC & GA'
};

/**
 * Resolves the canonical PIC Unit from a raw Lokasi code and Sub Divisi.
 */
export function resolvePicUnit(lokasiRaw?: string | null, subDivisiRaw?: string | null): string {
  const sub = String(subDivisiRaw || '').trim();
  const subUpper = sub.toUpperCase();
  if (subUpper === 'ALL' || subUpper === 'SEMUA UNIT' || subUpper === 'SEMUA UNIT QCC') {
    return '';
  }

  // If someone passed an SS location code inside subDivisi/explicit field
  if (subUpper && SS_LOKASI_TO_PIC_UNIT[subUpper]) {
    return SS_LOKASI_TO_PIC_UNIT[subUpper];
  }

  const loc = String(lokasiRaw || '').trim().toUpperCase();
  const mappedLoc = loc ? SS_LOKASI_TO_PIC_UNIT[loc] || '' : '';

  // Only map Coy/Lokasi -> SSF unit when Sub Divisi is empty, generic (PT Selamat Sempurna / SSF),
  // or itself an SSF unit; if Sub Divisi is distinct (e.g. HC & GA), keep Sub Divisi.
  const isSsfOrGenericSub =
    !subUpper ||
    subUpper === 'SSF' ||
    (subUpper.includes('SELAMAT SEMPURNA') &&
      !subUpper.includes('OTHERS') &&
      !subUpper.includes('HEAT EXCHANGES')) ||
    subUpper === 'SSF ELEMENT' ||
    subUpper === 'SSF P5' ||
    subUpper === 'SSF SPIN ON';

  if (mappedLoc && isSsfOrGenericSub) {
    return mappedLoc;
  }

  if (subUpper && SUB_DIVISI_TO_PIC_UNIT[subUpper]) {
    return SUB_DIVISI_TO_PIC_UNIT[subUpper];
  }

  return sub;
}

export type CommitteeRoleType = 'HC' | 'UNIT';

/**
 * Returns true if the resolved PIC Unit is empty (''), meaning the user is
 * Committee HC (Pusat) with cross-unit access and Read & Write rights for SLA/schedule settings.
 */
export function isCommitteeHcRole(
  lokasiRaw?: string | null,
  picUnitOrSubDivisiRaw?: string | null
): boolean {
  return resolvePicUnit(lokasiRaw, picUnitOrSubDivisiRaw) === '';
}

/**
 * Classifies a Committee user into 'HC' (Pusat) or 'UNIT' (Unit Usaha).
 */
export function getCommitteeRoleType(
  lokasiRaw?: string | null,
  picUnitOrSubDivisiRaw?: string | null
): CommitteeRoleType {
  return isCommitteeHcRole(lokasiRaw, picUnitOrSubDivisiRaw) ? 'HC' : 'UNIT';
}

