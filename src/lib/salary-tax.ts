export interface TaxBracket {
  /** Upper limit of taxable income; Infinity for the last bracket. */
  upTo: number;
  /** 0..1 */
  rate: number;
}

export interface PayrollContribution {
  label: string;
  /** 0..1 */
  rate: number;
  from: number;
  to: number;
  /** Subtracted from income before income tax. */
  deductible: boolean;
}

export interface NlCreditBand {
  upTo: number;
  base: number;
  rate: number;
  from: number;
}

export interface SalaryPreset {
  id: string;
  country: string;
  year: number;
  name: string;
  currency: string;
  holidayAllowancePct: number;
  monthsPerYear: number;
  brackets: TaxBracket[];
  /** Tax-free allowance subtracted from income. */
  deduction: number;
  /** Allowance shrinks by 1 for every 2 earned above this income. */
  deductionTaperFrom?: number;
  flatCredit: number;
  contributions: PayrollContribution[];
  formula?: "de-2026";
  nlCredits?: { general: NlCreditBand[]; labor: NlCreditBand[] };
  /** Salary cap for the Dutch expat ruling. */
  rulingCap?: number;
  notes: string;
  source: string;
}

export interface TaxBreakdownRow {
  rate: number;
  amount: number;
  tax: number;
}

const INF = Infinity;

const contribution = (label: string, rate: number, from: number, to: number, deductible = false): PayrollContribution => ({
  label,
  rate,
  from,
  to,
  deductible,
});

const NL_SOURCE = "https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/inkomstenbelasting/heffingskortingen_boxen_tarieven/boxen_en_tarieven/box_1/box_1";
const NL_NOTES = "Box 1 rates include national insurance. The general and labour tax credits depend on income and are calculated for you.";
const NL_AOW_NOTES = "For people who have state pension (AOW) age the whole year and were born in 1946 or later. The elderly tax credit (ouderenkorting) is not included.";
const US_NOTES = "Federal tax for a single filer with the standard deduction, Social Security, and Medicare. State and local taxes are not included.";
const UK_NOTES = "England, Wales, and Northern Ireland. Includes National Insurance (category A) and the personal allowance, which shrinks above £100,000.";
const DE_NOTES = "Tax class I with one child, statutory health insurance with the average additional rate of 2.9%, and solidarity surcharge. Church tax is not included. Deductions are simplified.";
const TR_NOTES = "Wage income tariff with SGK, unemployment insurance, stamp tax, and the minimum wage tax exemption.";

const dutchCredits = (
  general: [max: number, from: number, rate: number, end: number],
  labor: [limits: number[], bases: number[], rates: number[]],
): NonNullable<SalaryPreset["nlCredits"]> => ({
  general: [
    { upTo: general[1], base: general[0], rate: 0, from: 0 },
    { upTo: general[3], base: general[0], rate: -general[2], from: general[1] },
  ],
  labor: labor[0].map((upTo, index) => ({
    upTo,
    base: labor[1][index],
    rate: labor[2][index],
    from: index === 0 ? 0 : labor[0][index - 1],
  })),
});

const netherlands = (year: number, aow: boolean): SalaryPreset => {
  const is2027 = year === 2027;
  const first = is2027 ? 39_337 : 38_883;
  const second = is2027 ? 80_819 : 78_426;
  const firstRate = is2027 ? (aow ? 0.1794 : 0.3584) : (aow ? 0.1785 : 0.3575);
  const laborLimits = is2027 ? [12_438, 26_865, 47_784, 136_740] : [11_965, 25_845, 45_592, 132_920];
  let credits: SalaryPreset["nlCredits"];
  if (is2027) {
    credits = aow
      ? dutchCredits([1_585, 30_910, 0.03174, second], [laborLimits, [0, 516, 2_705, 2_900], [0.04142, 0.15165, 0.00935, -0.03259]])
      : dutchCredits([3_164, 30_910, 0.0634, second], [laborLimits, [0, 1_029, 5_400, 5_791], [0.08273, 0.30297, 0.01869, -0.0651]]);
  } else {
    credits = aow
      ? dutchCredits([1_556, 29_736, 0.03195, second], [laborLimits, [0, 498, 2_647, 2_840], [0.04156, 0.15483, 0.00974, -0.0325]])
      : dutchCredits([3_115, 29_736, 0.06398, second], [laborLimits, [0, 996, 5_300, 5_685], [0.08324, 0.31009, 0.0195, -0.0651]]);
  }
  return {
    id: `${aow ? "nl-aow" : "nl"}-${year}`,
    country: aow ? "nl-aow" : "nl",
    year,
    name: `🇳🇱 Netherlands${aow ? ", AOW age" : ""}`,
    currency: "€",
    holidayAllowancePct: 8,
    monthsPerYear: 12,
    brackets: [
      { upTo: first, rate: firstRate },
      { upTo: second, rate: is2027 ? 0.3802 : 0.3756 },
      { upTo: INF, rate: 0.495 },
    ],
    deduction: 0,
    flatCredit: 0,
    contributions: [],
    nlCredits: credits,
    rulingCap: aow ? undefined : is2027 ? 273_000 : 262_000,
    notes: aow ? NL_AOW_NOTES : NL_NOTES,
    source: NL_SOURCE,
  };
};

const unitedStates = (year: number, limits: number[], deduction: number, wageBase: number, source: string): SalaryPreset => ({
  id: `us-${year}`,
  country: "us",
  year,
  name: "🇺🇸 USA (federal, single)",
  currency: "$",
  holidayAllowancePct: 0,
  monthsPerYear: 12,
  brackets: [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37].map((rate, index) => ({ upTo: limits[index] ?? INF, rate })),
  deduction,
  flatCredit: 0,
  contributions: [
    contribution("Social Security", 0.062, 0, wageBase),
    contribution("Medicare", 0.0145, 0, INF),
    contribution("Additional Medicare", 0.009, 200_000, INF),
  ],
  notes: US_NOTES,
  source,
});

const unitedKingdom = (year: number): SalaryPreset => ({
  id: `uk-${year}`,
  country: "uk",
  year,
  name: "🇬🇧 UK (except Scotland)",
  currency: "£",
  holidayAllowancePct: 0,
  monthsPerYear: 12,
  brackets: [
    { upTo: 37_700, rate: 0.2 },
    { upTo: 125_140, rate: 0.4 },
    { upTo: INF, rate: 0.45 },
  ],
  deduction: 12_570,
  deductionTaperFrom: 100_000,
  flatCredit: 0,
  contributions: [
    contribution("National Insurance 8%", 0.08, 12_570, 50_270),
    contribution("National Insurance 2%", 0.02, 50_270, INF),
  ],
  notes: `Tax year ${year}/${(year + 1) % 100}. ${UK_NOTES}`,
  source: "https://www.gov.uk/government/publications/budget-2026-overview-of-tax-legislation-and-rates-ootlar/annex-a-rates-and-allowances",
});

const germany = (year: number, pensionCap: number, healthCap: number, extraNote: string): SalaryPreset => ({
  id: `de-${year}`,
  country: "de",
  year,
  name: "🇩🇪 Germany (single)",
  currency: "€",
  holidayAllowancePct: 0,
  monthsPerYear: 12,
  // The real rate rises continuously in the 2nd and 3rd zones; these are zone averages.
  brackets: [
    { upTo: 12_348, rate: 0 },
    { upTo: 17_799, rate: 0.1899 },
    { upTo: 69_878, rate: 0.3299 },
    { upTo: 277_825, rate: 0.42 },
    { upTo: INF, rate: 0.45 },
  ],
  deduction: 1_266,
  flatCredit: 0,
  contributions: [
    contribution("Pension insurance", 0.093, 0, pensionCap, true),
    contribution("Unemployment insurance", 0.013, 0, pensionCap),
    contribution("Health insurance", 0.0875, 0, healthCap, true),
    contribution("Care insurance", 0.018, 0, healthCap, true),
  ],
  formula: "de-2026",
  notes: `${DE_NOTES}${extraNote}`,
  source: "https://www.gesetze-im-internet.de/estg/__32a.html",
});

const turkiye = (year: number, limits: number[], minimumWage: number, extraNote: string, source: string): SalaryPreset => {
  const brackets = [0.15, 0.2, 0.27, 0.35, 0.4].map((rate, index) => ({ upTo: limits[index] ?? INF, rate }));
  const annualMinimum = minimumWage * 12;
  const cap = annualMinimum * 9;
  return {
    id: `tr-${year}`,
    country: "tr",
    year,
    name: "🇹🇷 Türkiye",
    currency: "₺",
    holidayAllowancePct: 0,
    monthsPerYear: 12,
    brackets,
    deduction: 0,
    flatCredit: Math.round(calcBracketTax(annualMinimum * 0.85, brackets).tax * 100) / 100,
    contributions: [
      contribution("SGK", 0.14, 0, cap, true),
      contribution("Unemployment insurance (işsizlik)", 0.01, 0, cap, true),
      contribution("Stamp tax (damga vergisi)", 0.00759, annualMinimum, INF),
    ],
    notes: `${TR_NOTES}${extraNote}`,
    source,
  };
};

export function calcBracketTax(taxable: number, brackets: TaxBracket[]): { tax: number; rows: TaxBreakdownRow[] } {
  const sorted = [...brackets].sort((a, b) => a.upTo - b.upTo);
  if (!sorted.some((bracket) => bracket.upTo === INF)) sorted.push({ upTo: INF, rate: sorted.at(-1)?.rate ?? 0 });
  const rows: TaxBreakdownRow[] = [];
  let tax = 0;
  let previous = 0;
  for (const { upTo, rate } of sorted) {
    if (taxable <= previous) break;
    const amount = Math.min(taxable, upTo) - previous;
    rows.push({ rate, amount, tax: amount * rate });
    tax += amount * rate;
    previous = upTo;
  }
  return { tax, rows };
}

/** § 32a EStG, tariff from 2026. */
export function germanIncomeTax(taxable: number): number {
  const x = Math.floor(Math.max(0, taxable));
  if (x <= 12_348) return 0;
  if (x <= 17_799) {
    const y = (x - 12_348) / 10_000;
    return Math.floor((914.51 * y + 1_400) * y);
  }
  if (x <= 69_878) {
    const z = (x - 17_799) / 10_000;
    return Math.floor((173.1 * z + 2_397) * z + 1_034.87);
  }
  return Math.floor(x <= 277_825 ? 0.42 * x - 11_135.63 : 0.45 * x - 19_470.38);
}

export function germanSolidaritySurcharge(incomeTax: number): number {
  return Math.max(0, Math.min(incomeTax * 0.055, (incomeTax - 20_350) * 0.119));
}

export function calcFormulaTax(taxable: number, brackets: TaxBracket[]): { tax: number; rows: TaxBreakdownRow[] } {
  const rows: TaxBreakdownRow[] = [];
  let previous = 0;
  for (const { upTo, rate } of brackets) {
    if (taxable <= previous) break;
    const end = Math.min(taxable, upTo);
    rows.push({ rate, amount: end - previous, tax: germanIncomeTax(end) - germanIncomeTax(previous) });
    previous = upTo;
  }
  return { tax: germanIncomeTax(taxable), rows };
}

export function nlCredit(income: number, bands: NlCreditBand[]): number {
  if (income <= 0) return 0;
  const band = bands.find((item) => income <= item.upTo);
  return band ? Math.max(0, band.base + (income - band.from) * band.rate) : 0;
}

export function calcContributions(gross: number, contributions: PayrollContribution[]): { total: number; deductible: number; rows: { label: string; amount: number }[] } {
  let total = 0;
  let deductible = 0;
  const rows = contributions.map((item) => {
    const amount = Math.max(0, Math.min(gross, item.to) - item.from) * item.rate;
    total += amount;
    if (item.deductible) deductible += amount;
    return { label: item.label, amount };
  });
  return { total, deductible, rows: rows.filter((row) => row.amount > 0) };
}

export function allowanceFor(income: number, deduction: number, taperFrom?: number): number {
  if (taperFrom === undefined) return deduction;
  return Math.max(0, deduction - Math.max(0, income - taperFrom) / 2);
}

/** Dutch expat ruling: 30% for five years, or 27% from 2027 when it started in 2024 or later. */
export function expatRulingPct(taxYear: number, startYear: number): number {
  const elapsed = taxYear - startYear;
  if (elapsed < 0 || elapsed >= 5) return 0;
  return startYear >= 2024 && taxYear >= 2027 ? 27 : 30;
}

export const SALARY_YEARS = [2027, 2026];

export const SALARY_PRESETS: SalaryPreset[] = [
  netherlands(2027, false),
  netherlands(2026, false),
  netherlands(2027, true),
  netherlands(2026, true),
  unitedStates(2027, [12_800, 52_025, 109_125, 208_325, 264_550, 661_375], 16_600, 192_300, "https://www.irs.gov/pub/irs-drop/rp-26-35.pdf"),
  unitedStates(2026, [12_400, 50_400, 105_700, 201_775, 256_225, 640_600], 16_100, 184_500, "https://www.irs.gov/pub/irs-drop/rp-25-32.pdf"),
  unitedKingdom(2027),
  unitedKingdom(2026),
  germany(2027, 106_200, 76_500, " The 2027 tax reform was not yet law on 29 December 2026, so this uses the current tariff with the 2027 insurance limits."),
  germany(2026, 101_400, 69_750, ""),
  turkiye(
    2027,
    [240_000, 500_000, 1_900_000, 6_700_000],
    42_966,
    " The 2027 brackets are expected values. They were not yet published in the Official Gazette on 29 December 2026.",
    "https://www.ey.com/tr_tr/insights/tax/2027-vergiler-istisnalar-sinirlar",
  ),
  turkiye(2026, [190_000, 400_000, 1_500_000, 5_300_000], 33_030, "", "https://www.gib.gov.tr/yardim-ve-kaynaklar/yararli-bilgiler/gelir-vergisi-tarifesi"),
];

export const CUSTOM_PRESET: SalaryPreset = {
  id: "custom",
  country: "custom",
  year: 0,
  name: "✏ Custom",
  currency: "$",
  holidayAllowancePct: 0,
  monthsPerYear: 12,
  brackets: [{ upTo: INF, rate: 0.25 }],
  deduction: 0,
  flatCredit: 0,
  contributions: [],
  notes: "Define your own brackets.",
  source: "",
};

export function findPreset(country: string, year: number): SalaryPreset {
  return SALARY_PRESETS.find((preset) => preset.country === country && preset.year === year) ?? CUSTOM_PRESET;
}

/** Newest supported tax year that is not in the future. */
export function defaultSalaryYear(currentYear: number): number {
  return SALARY_YEARS.find((year) => year <= currentYear) ?? SALARY_YEARS[SALARY_YEARS.length - 1];
}
