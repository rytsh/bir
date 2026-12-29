import assert from "node:assert/strict";
import test from "node:test";
import {
  allowanceFor,
  calcBracketTax,
  calcContributions,
  calcFormulaTax,
  defaultSalaryYear,
  expatRulingPct,
  findPreset,
  germanIncomeTax,
  germanSolidaritySurcharge,
  nlCredit,
  SALARY_PRESETS,
} from "../src/lib/salary-tax.ts";

const near = (actual, expected, tolerance = 1) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not close to ${expected}`);

test("matches the Belastingdienst 2027 example for 85,000", () => {
  // The published example rounds each bracket down.
  near(calcBracketTax(85_000, findPreset("nl", 2027).brackets).tax, 31_938, 2);
});

test("Dutch credits follow the published tables", () => {
  const { general, labor } = findPreset("nl", 2027).nlCredits;
  assert.equal(nlCredit(20_000, general), 3_164);
  near(nlCredit(80_819, general), 0);
  assert.equal(nlCredit(90_000, general), 0);
  near(nlCredit(12_438, labor), 1_029);
  near(nlCredit(26_865, labor), 5_400);
  near(nlCredit(47_784, labor), 5_791);
  near(nlCredit(136_740, labor), 0);
  assert.equal(nlCredit(150_000, labor), 0);
});

test("credit bands join without jumps", () => {
  for (const preset of SALARY_PRESETS.filter((item) => item.nlCredits)) {
    for (const bands of Object.values(preset.nlCredits)) {
      for (const band of bands) near(nlCredit(band.upTo, bands), nlCredit(band.upTo + 0.01, bands), 2);
    }
  }
});

test("German tariff matches the zone borders in § 32a EStG", () => {
  assert.equal(germanIncomeTax(12_348), 0);
  near(germanIncomeTax(17_799), 1_034);
  assert.equal(germanIncomeTax(40_000), 7_209);
  near(germanIncomeTax(69_878), germanIncomeTax(69_879));
  near(germanIncomeTax(277_825), germanIncomeTax(277_826));
  const { tax, rows } = calcFormulaTax(80_000, findPreset("de", 2026).brackets);
  assert.equal(rows.reduce((sum, row) => sum + row.tax, 0), tax);
  assert.equal(germanSolidaritySurcharge(20_350), 0);
  near(germanSolidaritySurcharge(100_000), 5_500, 0.01);
});

test("Turkish minimum wage pays no income or stamp tax", () => {
  for (const [year, wage, net] of [[2026, 33_030, 28_075.5], [2027, 42_966, 36_521.1]]) {
    const preset = findPreset("tr", year);
    const gross = wage * 12;
    const { total, deductible } = calcContributions(gross, preset.contributions);
    near(calcBracketTax(gross - deductible, preset.brackets).tax, preset.flatCredit, 0.01);
    near((gross - total) / 12, net, 0.01);
  }
});

test("Turkish 2026 tariff matches the published cumulative amounts", () => {
  assert.equal(calcBracketTax(600_000, findPreset("tr", 2026).brackets).tax, 124_500);
  assert.equal(calcBracketTax(600_000, findPreset("tr", 2027).brackets).tax, 115_000);
});

test("contributions respect their limits", () => {
  near(calcContributions(500_000, findPreset("us", 2027).contributions).total, 192_300 * 0.062 + 500_000 * 0.0145 + 300_000 * 0.009, 0.01);
  near(calcContributions(60_000, findPreset("uk", 2026).contributions).total, 37_700 * 0.08 + 9_730 * 0.02, 0.01);
});

test("the UK allowance shrinks above 100,000", () => {
  assert.equal(allowanceFor(100_000, 12_570, 100_000), 12_570);
  assert.equal(allowanceFor(110_000, 12_570, 100_000), 7_570);
  assert.equal(allowanceFor(125_140, 12_570, 100_000), 0);
});

test("the expat ruling drops to 27% for people who started in 2024 or later", () => {
  assert.equal(expatRulingPct(2026, 2024), 30);
  assert.equal(expatRulingPct(2027, 2024), 27);
  assert.equal(expatRulingPct(2027, 2023), 30);
  assert.equal(expatRulingPct(2027, 2022), 0);
});

test("the default year is never in the future", () => {
  assert.equal(defaultSalaryYear(2026), 2026);
  assert.equal(defaultSalaryYear(2027), 2027);
  assert.equal(defaultSalaryYear(2030), 2027);
});
