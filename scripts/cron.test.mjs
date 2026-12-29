import assert from "node:assert/strict";
import test from "node:test";
import { Cron, init } from "cron-js-wasm";
import { cronSpecs, resolveTimeZone } from "../src/lib/cron.ts";

await init();
const from = new Date("2026-12-29T10:00:00Z");
const next = (expression, zone, count = 3, start = from, rule) => new Cron(cronSpecs(expression, zone, rule)).nextN(count, start).map((date) => date.toISOString().slice(0, 16));

test("hours are read in the chosen time zone", () => {
  assert.equal(next("0 9 * * *", "UTC")[0], "2026-12-30T09:00");
  assert.equal(next("0 9 * * *", "Europe/Istanbul")[0], "2026-12-30T06:00");
  assert.equal(next("0 9 * * *", "Asia/Kathmandu")[0], "2026-12-30T03:15");
});

test("daylight saving time is followed", () => {
  assert.deepEqual(next("0 9 * * *", "Europe/Amsterdam", 2, new Date("2027-03-27T00:00Z")), ["2027-03-27T08:00", "2027-03-28T07:00"]);
});

test("either day field matches when both are limited", () => {
  assert.deepEqual(next("0 0 13 * 5", "UTC", 4, from, "or"), ["2027-01-01T00:00", "2027-01-08T00:00", "2027-01-13T00:00", "2027-01-15T00:00"]);
  const previous = new Cron(cronSpecs("0 0 13 * 5", "UTC", "or")).prevN(3, new Date("2027-01-15T12:00Z")).map((date) => date.toISOString().slice(0, 10));
  assert.deepEqual(previous, ["2027-01-15", "2027-01-13", "2027-01-08"]);
  // Friday 13 August 2027 matches both and must appear once.
  assert.deepEqual(next("0 0 13 * 5", "UTC", 2, new Date("2027-08-12T00:00Z"), "or"), ["2027-08-13T00:00", "2027-08-20T00:00"]);
});

test("both day fields must match by default", () => {
  assert.deepEqual(next("0 0 13 * 5", "UTC", 2), ["2027-08-13T00:00", "2028-10-13T00:00"]);
});

test("a day field that starts with * must match together with the other", () => {
  assert.deepEqual(next("0 0 */2 * 1", "UTC", 2, from, "or"), ["2027-01-11T00:00", "2027-01-25T00:00"]);
  assert.deepEqual(next("0 0 */2 * 1", "UTC", 2), ["2027-01-11T00:00", "2027-01-25T00:00"]);
});

test("every time zone that browsers offer is known", () => {
  const unknown = Intl.supportedValuesOf("timeZone").filter((zone) => {
    try {
      return next("0 0 * * *", zone, 1).length !== 1;
    } catch {
      return true;
    }
  });
  assert.deepEqual(unknown, []);
  assert.equal(resolveTimeZone("Europe/Istanbul "), "Europe/Istanbul");
  assert.ok(resolveTimeZone("LOCAL"));
});
