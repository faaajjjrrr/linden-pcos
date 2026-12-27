import { LAB_MARKER_MAP } from '../constants/clinical';
import { LabMarkerKey, LabResult } from '../types/models';

type LinearRule = {
  canonicalUnit: string;
  toCanonical: Record<string, (v: number) => number>;
};

function normUnitKey(unit: string): string {
  return unit
    .trim()
    .toLowerCase()
    .replace(/μ/g, 'µ')
    .replace(/^u(?=iu)/, 'µ')
    .replace(/^u(?=g\/)/, 'µ')
    .replace(/^u(?=mol\/)/, 'µ')
    .replace(/\s+/g, '');
}

const CONVERSION_RULES: Partial<Record<LabMarkerKey, LinearRule>> = {
  fasting_glucose: {
    canonicalUnit: 'mg/dL',
    toCanonical: {
      'mg/dl': (v) => v,
      'mmol/l': (v) => v * 18.0182,
    },
  },
  fasting_insulin: {
    canonicalUnit: 'µIU/mL',
    toCanonical: {
      'µiu/ml': (v) => v,
      'miu/l': (v) => v, // 1 µIU/mL === 1 mIU/L
      'pmol/l': (v) => v / 6.945,
    },
  },
  hba1c: {
    canonicalUnit: '%',
    toCanonical: {
      '%': (v) => v,
      'mmol/mol': (v) => v / 10.929 + 2.15, // IFCC -> NGSP %
    },
  },
  total_testosterone: {
    canonicalUnit: 'ng/dL',
    toCanonical: {
      'ng/dl': (v) => v,
      'nmol/l': (v) => v / 0.03467,
      'ng/ml': (v) => v * 100,
    },
  },
  free_testosterone: {
    canonicalUnit: 'pg/mL',
    toCanonical: {
      'pg/ml': (v) => v,
      'pmol/l': (v) => v / 3.467,
      'ng/dl': (v) => v * 10,
    },
  },
  dheas: {
    canonicalUnit: 'µg/dL',
    toCanonical: {
      'µg/dl': (v) => v,
      'µmol/l': (v) => v / 0.02714,
      'ng/ml': (v) => v / 10,
    },
  },
  vitamin_d: {
    canonicalUnit: 'ng/mL',
    toCanonical: {
      'ng/ml': (v) => v,
      'nmol/l': (v) => v / 2.496,
    },
  },
  amh: {
    canonicalUnit: 'ng/mL',
    toCanonical: {
      'ng/ml': (v) => v,
      'pmol/l': (v) => v / 7.1429,
    },
  },
  prolactin: {
    canonicalUnit: 'ng/mL',
    toCanonical: {
      'ng/ml': (v) => v,
      'miu/l': (v) => v / 21.2,
      'µg/l': (v) => v,
    },
  },
};

export interface NormalizedLabValue {
  value: number;
  unit: string;
  converted: boolean;
}

export function normalizeLabValue(
  marker: LabMarkerKey,
  value: number,
  unit: string,
): NormalizedLabValue {
  const rule = CONVERSION_RULES[marker];
  if (!rule) {
    return { value, unit: unit || LAB_MARKER_MAP[marker].defaultUnit, converted: false };
  }
  const key = normUnitKey(unit || rule.canonicalUnit);
  const fn = rule.toCanonical[key];
  if (!fn) {
    return { value, unit, converted: false };
  }
  const raw = fn(value);
  const rounded = Math.round(raw * 100) / 100;
  return {
    value: rounded,
    unit: rule.canonicalUnit,
    converted: normUnitKey(rule.canonicalUnit) !== key,
  };
}

export function normalizeLabResult(entry: LabResult): LabResult & { wasConverted: boolean; originalLabel?: string } {
  const norm = normalizeLabValue(entry.marker, entry.value, entry.unit);
  const refMin =
    entry.refMin !== undefined
      ? normalizeLabValue(entry.marker, entry.refMin, entry.unit).value
      : undefined;
  const refMax =
    entry.refMax !== undefined
      ? normalizeLabValue(entry.marker, entry.refMax, entry.unit).value
      : undefined;

  return {
    ...entry,
    value: norm.value,
    unit: norm.unit,
    refMin,
    refMax,
    wasConverted: norm.converted,
    originalLabel: norm.converted ? `${entry.value} ${entry.unit}` : undefined,
  };
}

export function getCanonicalUnit(marker: LabMarkerKey): string {
  return CONVERSION_RULES[marker]?.canonicalUnit ?? LAB_MARKER_MAP[marker].defaultUnit;
}
