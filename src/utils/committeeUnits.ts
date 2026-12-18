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

/**
 * Resolves the canonical PIC Unit from a raw Lokasi code and Sub Divisi.
 */
export function resolvePicUnit(lokasiRaw?: string | null, subDivisiRaw?: string | null): string {
  const loc = String(lokasiRaw || '').trim().toUpperCase();
  if (loc && SS_LOKASI_TO_PIC_UNIT[loc]) {
    return SS_LOKASI_TO_PIC_UNIT[loc];
  }

  const sub = String(subDivisiRaw || '').trim();
  const subUpper = sub.toUpperCase();
  if (
    !sub ||
    subUpper === 'ALL' ||
    subUpper === 'SEMUA UNIT' ||
    subUpper === 'SEMUA UNIT QCC'
  ) {
    return '';
  }

  // If someone passed an SS location code inside subDivisi/explicit field
  if (SS_LOKASI_TO_PIC_UNIT[subUpper]) {
    return SS_LOKASI_TO_PIC_UNIT[subUpper];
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

