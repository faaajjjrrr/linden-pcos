import { LAB_MARKERS, LAB_MARKER_MAP } from '../constants/clinical';
import { LabMarkerKey, LabResult } from '../types/models';
import { getTodayIso } from './dates';

export interface ParsedLabCandidate {
  id: string;
  marker: LabMarkerKey;
  value: number;
  unit: string;
  refMin?: number;
  refMax?: number;
  panelDate: string;
  sourceLine: string;
  selected: boolean;
}

const MARKER_ALIASES: { marker: LabMarkerKey; patterns: RegExp[] }[] = [
  {
    marker: 'fasting_insulin',
    patterns: [/fasting\s*insulin/i, /insulin[,\s]*fasting/i, /\binsulin\b/i],
  },
  {
    marker: 'fasting_glucose',
    patterns: [/fasting\s*(blood\s*)?glucose/i, /glucose[,\s]*fasting/i, /\bfbg\b/i, /\bfbs\b/i],
  },
  {
    marker: 'hba1c',
    patterns: [/hb\s*a1c/i, /hemoglobin\s*a1c/i, /\ba1c\b/i, /glycated\s*h/i],
  },
  {
    marker: 'free_testosterone',
    patterns: [/free\s*testosterone/i, /testosterone[,\s]*free/i, /\bfree\s*t\b/i],
  },
  {
    marker: 'total_testosterone',
    patterns: [/total\s*testosterone/i, /testosterone[,\s]*total/i, /\btestosterone\b/i],
  },
  {
    marker: 'dheas',
    patterns: [/dhea[\s-]*s/i, /dhea[\s-]*sulfate/i, /dehydroepiandrosterone/i],
  },
  {
    marker: 'shbg',
    patterns: [/\bshbg\b/i, /sex\s*hormone[\s-]*binding/i],
  },
  {
    marker: 'lh',
    patterns: [/\blh\b/i, /luteinizing\s*hormone/i],
  },
  {
    marker: 'fsh',
    patterns: [/\bfsh\b/i, /follicle[\s-]*stimulating/i],
  },
  {
    marker: 'amh',
    patterns: [/\bamh\b/i, /anti[\s-]*m[uü]llerian/i],
  },
  {
    marker: 'tsh',
    patterns: [/\btsh\b/i, /thyroid[\s-]*stimulating/i],
  },
  {
    marker: 'prolactin',
    patterns: [/prolactin/i, /\bprl\b/i],
  },
  {
    marker: 'vitamin_d',
    patterns: [/vitamin\s*d/i, /25[\s-]*oh[\s-]*d/i, /25[\s-]*hydroxy/i, /\bvit\s*d\b/i],
  },
];

const MONTHS_LOOKUP: Record<string, string> = {
  jan: '01', january: '01',
  feb: '02', february: '02',
  mar: '03', march: '03',
  apr: '04', april: '04',
  may: '05',
  jun: '06', june: '06',
  jul: '07', july: '07',
  aug: '08', august: '08',
  sep: '09', sept: '09', september: '09',
  oct: '10', october: '10',
  nov: '11', november: '11',
  dec: '12', december: '12',
};

const KNOWN_UNITS = [
  'µIU/mL',
  'uIU/mL',
  'mIU/mL',
  'mIU/L',
  'ng/dL',
  'ng/mL',
  'pg/mL',
  'mg/dL',
  'mmol/L',
  'mmol/mol',
  'nmol/L',
  'pmol/L',
  'µmol/L',
  'µg/dL',
  'ug/dL',
  'µg/L',
  '%',
];

function extractDateFromText(text: string): string {
  // 1. YYYY-MM-DD
  const isoMatch = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  // 2. YYYY/MM/DD or YYYY.MM.DD
  const ymdSlash = text.match(/\b(20\d{2})[\/.](\d{1,2})[\/.](\d{1,2})\b/);
  if (ymdSlash) {
    return `${ymdSlash[1]}-${ymdSlash[2].padStart(2, '0')}-${ymdSlash[3].padStart(2, '0')}`;
  }

  // 3. D Mon YYYY (e.g. "20 Dec 2026" or "20 December 2026")
  const dmyWord = text.match(/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*[,\s]+(20\d{2})\b/i);
  if (dmyWord) {
    const m = MONTHS_LOOKUP[dmyWord[2].toLowerCase()];
    if (m) return `${dmyWord[3]}-${m}-${dmyWord[1].padStart(2, '0')}`;
  }

  // 4. Mon D, YYYY (e.g. "Dec 20, 2026")
  const mdyWord = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+(\d{1,2})[,\s]+(20\d{2})\b/i);
  if (mdyWord) {
    const m = MONTHS_LOOKUP[mdyWord[1].toLowerCase()];
    if (m) return `${mdyWord[3]}-${m}-${mdyWord[2].padStart(2, '0')}`;
  }

  // 5. DD/MM/YYYY or MM/DD/YYYY (default DD/MM when ambiguous, swap if second > 12)
  const dmySlash = text.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})\b/);
  if (dmySlash) {
    const a = Number(dmySlash[1]);
    const b = Number(dmySlash[2]);
    const year = dmySlash[3];
    if (b > 12 && a <= 12) {
      return `${year}-${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')}`;
    }
    if (a >= 1 && a <= 31 && b >= 1 && b <= 12) {
      return `${year}-${String(b).padStart(2, '0')}-${String(a).padStart(2, '0')}`;
    }
  }

  return getTodayIso();
}

function normalizeUnit(raw: string | undefined, fallback: string): string {
  if (!raw) return fallback;
  const cleaned = raw
    .trim()
    .replace(/μ/g, 'µ')
    .replace(/^u(?=iu|g|mol)/i, 'µ')
    .replace(/\s+/g, '');
  const matched = KNOWN_UNITS.find(
    (u) => u.toLowerCase() === cleaned.toLowerCase() || u.toLowerCase() === raw.trim().toLowerCase(),
  );
  return matched ?? raw.trim();
}

export function parseLabText(rawText: string, overrideDate?: string): ParsedLabCandidate[] {
  const text = rawText.trim();
  if (!text) return [];

  const detectedDate =
    overrideDate && /^\d{4}-\d{2}-\d{2}$/.test(overrideDate)
      ? overrideDate
      : extractDateFromText(text);

  const lines = text
    .split(/\r?\n|;/)
    .map((l) => l.replace(/[|\t]+/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const seen = new Set<LabMarkerKey>();
  const out: ParsedLabCandidate[] = [];

  for (const line of lines) {
    const aliasHit = MARKER_ALIASES.find((a) => a.patterns.some((p) => p.test(line)));
    if (!aliasHit || seen.has(aliasHit.marker)) continue;

    const sanitized = line
      .replace(/25[\s-]*oh[\s-]*d[23]?/gi, 'vitd')
      .replace(/hb\s*a1c/gi, 'hba1c')
      .replace(/\ba1c\b/gi, 'hba1c')
      .replace(/\bd[23]\b/gi, 'd');

    const numMatch = sanitized.match(/[:=\s](\d+(?:\.\d+)?)\s*([µμu]?[a-zA-Z%]+(?:\/[a-zA-Z]+)?)?/);
    if (!numMatch) continue;

    const value = Number(numMatch[1]);
    if (Number.isNaN(value) || value < 0 || value > 5000) continue;

    const def = LAB_MARKER_MAP[aliasHit.marker];
    const unit = normalizeUnit(numMatch[2], def.defaultUnit);

    const afterVal = sanitized.slice((numMatch.index ?? 0) + numMatch[0].length);
    const refMatch = afterVal.match(/(\d+(?:\.\d+)?)\s*[-–to]+\s*(\d+(?:\.\d+)?)/i);
    const refMin = refMatch ? Number(refMatch[1]) : def.typicalMin;
    const refMax = refMatch ? Number(refMatch[2]) : def.typicalMax;

    seen.add(aliasHit.marker);
    out.push({
      id: `imp-${Date.now()}-${out.length}`,
      marker: aliasHit.marker,
      value,
      unit,
      refMin: refMin !== undefined && !Number.isNaN(refMin) ? refMin : undefined,
      refMax: refMax !== undefined && !Number.isNaN(refMax) ? refMax : undefined,
      panelDate: detectedDate,
      sourceLine: line.slice(0, 120),
      selected: true,
    });
  }

  return out;
}

export function candidatesToLabResults(
  candidates: ParsedLabCandidate[],
  source: string = 'Imported lab report',
): LabResult[] {
  return candidates
    .filter((c) => c.selected && !Number.isNaN(c.value) && c.value >= 0)
    .map((c, idx) => ({
      id: `lab-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
      panelDate: c.panelDate,
      marker: c.marker,
      value: c.value,
      unit: c.unit || LAB_MARKER_MAP[c.marker].defaultUnit,
      refMin: c.refMin,
      refMax: c.refMax,
      source,
    }));
}

export function listSupportedMarkerNames(): string[] {
  return LAB_MARKERS.map((m) => m.shortLabel);
}
