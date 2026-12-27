import { LabMarkerKey } from '../types/models';

export interface PopulationBenchmark {
  marker: LabMarkerKey | 'homa_ir';
  unit: string;
  n: number;
  p25: number;
  p50: number;
  p75: number;
  p90?: number;
  source: string;
  note?: string;
}

/**
 * Real empirical reference percentiles computed by tools/fetch_datasets.py &
 * tools/calibrate_from_datasets.py from open-access public datasets.
 * Educational population context only — ALWAYS interpret against your own lab's reference interval.
 */
export const POPULATION_BENCHMARKS: Partial<
  Record<LabMarkerKey | 'homa_ir', PopulationBenchmark>
> = {
  fasting_insulin: {
    marker: 'fasting_insulin',
    unit: 'µIU/mL',
    n: 521,
    p25: 6.33,
    p50: 9.75,
    p75: 16.33,
    p90: 26.4,
    source: 'CDC NHANES 2017–18 (females 18–45, fasting ≥8h)',
  },
  fasting_glucose: {
    marker: 'fasting_glucose',
    unit: 'mg/dL',
    n: 529,
    p25: 91.0,
    p50: 97.0,
    p75: 104.0,
    p90: 114.0,
    source: 'CDC NHANES 2017–18 (females 18–45, fasting ≥8h)',
  },
  hba1c: {
    marker: 'hba1c',
    unit: '%',
    n: 1162,
    p25: 5.1,
    p50: 5.3,
    p75: 5.5,
    p90: 5.8,
    source: 'CDC NHANES 2017–18 (females 18–45)',
  },
  homa_ir: {
    marker: 'homa_ir',
    unit: 'ratio',
    n: 521,
    p25: 1.47,
    p50: 2.29,
    p75: 4.15,
    p90: 6.95,
    source: 'CDC NHANES 2017–18 (females 18–45, fasting ≥8h)',
  },
  total_testosterone: {
    marker: 'total_testosterone',
    unit: 'ng/dL',
    n: 1309,
    p25: 16.8,
    p50: 23.8,
    p75: 33.1,
    p90: 44.84,
    source: 'CDC NHANES 2015–16 (females 18–45)',
  },
  shbg: {
    marker: 'shbg',
    unit: 'nmol/L',
    n: 1275,
    p25: 39.14,
    p50: 60.37,
    p75: 96.53,
    p90: 181.52,
    source: 'CDC NHANES 2015–16 (females 18–45)',
  },
  amh: {
    marker: 'amh',
    unit: 'ng/mL',
    n: 177,
    p25: 2.6,
    p50: 5.9,
    p75: 10.2,
    source: 'PCOS clinical cohort (n=177 PCOS; control median 3.2)',
    note: 'Small regional cohort; age-specific lab ranges apply.',
  },
  tsh: {
    marker: 'tsh',
    unit: 'mIU/L',
    n: 177,
    p25: 1.57,
    p50: 2.31,
    p75: 3.51,
    source: 'PCOS clinical cohort (n=177)',
  },
  prolactin: {
    marker: 'prolactin',
    unit: 'ng/mL',
    n: 177,
    p25: 14.13,
    p50: 22.9,
    p75: 30.33,
    source: 'PCOS clinical cohort (n=177)',
  },
  vitamin_d: {
    marker: 'vitamin_d',
    unit: 'ng/mL',
    n: 177,
    p25: 19.3,
    p50: 25.45,
    p75: 33.7,
    source: 'PCOS clinical cohort (n=177; control median 26.3)',
  },
};

/**
 * Empirical skin/wearable temperature reference from Zenodo 20160611 (CC-BY-4.0,
 * 59 subjects, 39,707 measurements). Kept separate from oral waking BBT (~+0.3°C shift).
 */
export const WEARABLE_SKIN_TEMP_BENCHMARK = {
  zenodoId: 20160611,
  license: 'CC-BY-4.0',
  subjects: 59,
  measurements: 39707,
  follicularMeanC: 36.473,
  follicularSdC: 0.069,
  lutealMeanC: 36.522,
  lutealSdC: 0.085,
  medianShiftC: 0.05,
  pctPositiveShift: 84.7,
} as const;
