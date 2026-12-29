/** How to combine the two day fields: standard cron uses "or", some schedulers use "and". */
export type DayRule = "or" | "and";

/**
 * Standard cron runs on days that match either day field when both are limited.
 * A field that starts with * does not count as limited, so then both must match.
 */
export const hasTwoDayLimits = (dayOfMonth: string, dayOfWeek: string): boolean => !dayOfMonth.startsWith("*") && !dayOfWeek.startsWith("*");

/**
 * Specs for cron-js-wasm. Both day fields must match within one spec, and several
 * specs are merged, so "or" becomes one spec per day field.
 */
export function cronSpecs(expression: string, timeZone: string, dayRule: DayRule = "and"): string[] {
  const [minute, hour, dayOfMonth, month, dayOfWeek] = expression.trim().split(/\s+/);
  const days = dayRule === "or" && hasTwoDayLimits(dayOfMonth, dayOfWeek)
    ? [[dayOfMonth, "*"], ["*", dayOfWeek]]
    : [[dayOfMonth, dayOfWeek]];
  return days.map(([dom, dow]) => `CRON_TZ=${timeZone} ${minute} ${hour} ${dom} ${month} ${dow}`);
}

/** IANA name for the timezone setting. An empty custom zone means the browser's own. */
export const resolveTimeZone = (setting: string): string =>
  setting && setting !== "LOCAL" ? setting.trim() : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
