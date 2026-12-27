import { LabMarkerKey } from '../types/models';

export interface LoincInfo {
  code: string;
  system: 'LOINC';
  display: string;
}

/**
 * Standard LOINC mappings for common serum/plasma PCOS lab markers.
 * Note: Always verify against exact lab specimen/assay LOINC codes before clinical EHR/FHIR exchange.
 */
export const LOINC_MAP: Record<LabMarkerKey, LoincInfo> = {
  fasting_insulin: { code: '20448-7', system: 'LOINC', display: 'Insulin [Units/volume] in Serum or Plasma --fasting' },
  fasting_glucose: { code: '1558-6', system: 'LOINC', display: 'Fasting glucose [Mass/volume] in Serum or Plasma' },
  hba1c: { code: '4548-4', system: 'LOINC', display: 'Hemoglobin A1c/Hemoglobin.total in Blood' },
  total_testosterone: { code: '2986-8', system: 'LOINC', display: 'Testosterone [Mass/volume] in Serum or Plasma' },
  free_testosterone: { code: '2991-8', system: 'LOINC', display: 'Testosterone Free [Mass/volume] in Serum or Plasma' },
  dheas: { code: '2191-5', system: 'LOINC', display: 'Dehydroepiandrosterone sulfate (DHEA-S) [Mass/volume] in Serum or Plasma' },
  shbg: { code: '13967-5', system: 'LOINC', display: 'Sex hormone binding globulin [Moles/volume] in Serum or Plasma' },
  lh: { code: '10501-5', system: 'LOINC', display: 'Luteinizing hormone [Units/volume] in Serum or Plasma' },
  fsh: { code: '15067-2', system: 'LOINC', display: 'Follitropin [Units/volume] in Serum or Plasma' },
  amh: { code: '38476-8', system: 'LOINC', display: 'Anti-Mullerian hormone [Mass/volume] in Serum or Plasma' },
  tsh: { code: '3016-3', system: 'LOINC', display: 'Thyrotropin [Units/volume] in Serum or Plasma' },
  prolactin: { code: '2842-3', system: 'LOINC', display: 'Prolactin [Mass/volume] in Serum or Plasma' },
  vitamin_d: { code: '62292-8', system: 'LOINC', display: '25-hydroxyvitamin D [Mass/volume] in Serum or Plasma' },
};
