import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { CALENDAR_PRESETS, checkUnit, defaultService, generateUnits, isCalendar } from "../src/lib/systemd.ts";

test("generated units pass their own checks", () => {
  for (const changes of [{}, { timer: true }, { timer: true, schedule: "interval" }, { userUnit: true }, { requires: "postgresql.service", type: "notify" }, { timer: true, restart: "always" }]) {
    for (const file of generateUnits({ ...defaultService(), ...changes })) assert.deepEqual(checkUnit(file.content), [], file.content);
  }
});

test("environment values are quoted", () => {
  const [file] = generateUnits({ ...defaultService(), environment: 'A=1\nB=x "y" 50%' });
  assert.match(file.content, /^Environment=A=1$/m);
  assert.match(file.content, /^Environment="B=x \\"y\\" 50%%"$/m);
});

const messages = (unit) => checkUnit(unit).map(({ line, message }) => `${line}: ${message}`).join("\n");

test("common mistakes are reported", () => {
  assert.match(messages("[Service]\nUser=a\nExecStart=node app.js | tee x"), /full path[\s\S]*shell/);
  assert.match(messages("[Service]\nUser=a\nExecStart=/a\nWantedBy=x"), /4: WantedBy belongs in \[Install\]/);
  assert.match(messages("[Service]\nUser=a\nexecstart=/a"), /Did you mean ExecStart/);
  assert.match(messages("[Service]\nUser=a\nExecStart=/a\nExecStart=/b"), /Only Type=oneshot/);
  assert.match(messages("[Service]\nUser=a\nType=oneshot\nExecStart=/a\nRestart=always"), /cannot use Restart=always/);
  assert.match(messages("[Service]\nUser=a\nExecStart=/a\nRestartSec=5 parsecs"), /not a valid time/);
  assert.match(messages("[Timer]\nOnCalendar=0 3 * * *"), /cron/);
  assert.match(messages("[Unit]\nAfter=network-online.target"), /Wants/);
  assert.match(messages("[Service]\nUser=a\nExecStart=/a \\\n  --b\nBogus=1"), /^5: Unknown/m);
  assert.equal(messages("[Service]\nUser=a\nExecStart=/a\nExecStart=\nExecStart=/b\nLimitNOFILE=1"), "");
});

test("calendar checks", () => {
  for (const value of [...CALENDAR_PRESETS.map((preset) => preset.value), "Sat,Sun 10:00", "*-*-01 03:00:00", "2026-12-24", "*-02~01", "Mon *-*-* 00:00:00 Europe/Amsterdam", "*:0/5", "Fri", "*-*-* 1..5:00"]) assert.ok(isCalendar(value), value);
  for (const value of ["", "0 3 * * *", "25:00", "soon", "Mon-Fri at 9"]) assert.ok(!isCalendar(value), value);
});

let hasSystemd = true;
try {
  execFileSync("systemd-analyze", ["--version"], { stdio: "ignore" });
} catch {
  hasSystemd = false;
}

test("systemd agrees with the presets", { skip: !hasSystemd }, () => {
  for (const { value } of CALENDAR_PRESETS) execFileSync("systemd-analyze", ["calendar", value], { stdio: "pipe" });
});
