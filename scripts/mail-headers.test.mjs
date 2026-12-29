import assert from "node:assert/strict";
import test from "node:test";
import { addressDomain, analyzeMail, checkRecord } from "../src/lib/mail-headers.ts";

const MAIL = `Received: from mx.b.net (mx.b.net [203.0.113.7])
 by in.b.net with ESMTPS; Tue, 15 Dec 2026 09:10:00 +0000 (UTC)
Authentication-Results: in.b.net; spf=pass (ok; really) smtp.mailfrom=a.com;
 dkim=fail header.d=a.com; dmarc=none
Received: from app (app [10.0.0.5]) by mx.b.net with SMTP; Tue, 15 Dec 2026 10:00:00 +0100
From: "x@evil.com" <me@shop.a.com>
Reply-To: other@c.com
DKIM-Signature: v=1; a=rsa-sha256; d=a.com; s=s1; b=abc
Subject: =?UTF-8?Q?Caf=C3=A9?= =?UTF-8?B?IOKckw==?=

Subject: body`;

test("route, results, and decoded headers", () => {
  const report = analyzeMail(MAIL);
  assert.deepEqual(report.hops.map((hop) => [hop.from, hop.by, hop.encrypted, hop.delay]), [["app [10.0.0.5]", "mx.b.net", false, null], ["mx.b.net [203.0.113.7]", "in.b.net", true, 600_000]]);
  assert.deepEqual(report.auth.map((item) => [item.method, item.result]), [["spf", "pass"], ["dkim", "fail"], ["dmarc", "none"]]);
  assert.equal(report.headers.at(-1).value, "Café ✓");
  const text = report.checks.map((check) => `${check.level}: ${check.message}`).join("\n");
  for (const pattern of [/ok: SPF passed/, /error: DKIM: fail/, /warning: DMARC: none/, /Replies go to c\.com/, /Slow step/]) assert.match(text, pattern);
  assert.doesNotMatch(text, /DKIM signature is from/);
  assert.equal(addressDomain('"x@evil.com" <me@a.com>'), "a.com");
  assert.throws(() => analyzeMail("hello"));
});

test("SPF and DMARC records", () => {
  const levels = (record) => checkRecord(record).map((check) => check.level);
  assert.deepEqual(levels("v=spf1 include:a.com mx -all"), ["ok", "info"]);
  assert.deepEqual(levels("v=spf1 +all"), ["error", "info"]);
  assert.ok(levels(`v=spf1 ${"include:a.com ".repeat(11)}~all`).includes("error"));
  assert.ok(levels("v=spf1 ipv4:1.2.3.4 -all").includes("error"));
  assert.deepEqual(levels("v=DMARC1; p=reject; rua=mailto:a@b.com"), ["ok"]);
  assert.deepEqual(levels("v=DMARC1; p=none"), ["warning", "warning"]);
  assert.ok(levels("v=DMARC1; p=block; rua=a@b.com").filter((level) => level === "error").length === 2);
});
