<script lang="ts">
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { analyzeMail, checkRecord, formatDelay, type MailCheck, type MailReport } from "../../lib/mail-headers.ts";
  import { errorMessage } from "../../lib/workbench.ts";

  const SAMPLE = `Return-Path: <bounce@mail.example.com>
Received: from mx.example.net (mx.example.net [203.0.113.7])
 by inbox.example.net with ESMTPS id 7si123 (version=TLS1_3);
 Tue, 15 Dec 2026 09:07:42 +0000
Authentication-Results: inbox.example.net;
 spf=pass smtp.mailfrom=mail.example.com;
 dkim=pass header.d=example.com header.s=s1;
 dmarc=pass (p=REJECT) header.from=example.com
Received: from mail.example.com (mail.example.com [198.51.100.20])
 by mx.example.net with ESMTPS id abc; Tue, 15 Dec 2026 09:07:40 +0000
Received: from app01 (app01.internal [10.0.0.5])
 by mail.example.com with ESMTP id xyz; Tue, 15 Dec 2026 09:00:12 +0000
DKIM-Signature: v=1; a=rsa-sha256; d=example.com; s=s1; h=from:to:subject; bh=abc; b=def
From: Example Shop <orders@example.com>
To: alice@example.net
Subject: =?UTF-8?Q?Your_order_=E2=9C=93?=
Date: Tue, 15 Dec 2026 09:00:10 +0000
Message-ID: <1234@example.com>`;
  const LEVELS: Record<MailCheck["level"], string> = { ok: "OK", warning: "Warning", error: "Problem", info: "Info" };
  const MAIN = ["from", "to", "reply-to", "subject", "date", "message-id"];

  let mode = $state<"headers" | "record">("headers");
  let input = $state<string>("");
  let record = $state<string>("v=spf1 include:_spf.google.com ip4:203.0.113.0/24 ~all");

  const result = $derived.by((): { report: MailReport | null; error: string } => {
    if (!input.trim()) return { report: null, error: "" };
    try {
      return { report: analyzeMail(input), error: "" };
    } catch (issue) {
      return { report: null, error: errorMessage(issue) };
    }
  });
  const report = $derived(result.report);
  const recordChecks = $derived(record.trim() ? checkRecord(record) : []);
</script>

{#snippet checkTable(checks: MailCheck[])}
  <table><tbody>{#each checks as check, index (index)}<tr><td class={check.level}>{LEVELS[check.level]}</td><td>{check.message}</td></tr>{/each}</tbody></table>
{/snippet}

<ToolWorkbench>
  <div class="wb-tabs">
    <button class="wb-plain" aria-pressed={mode === "headers"} onclick={() => (mode = "headers")}>Email headers</button>
    <button class="wb-plain" aria-pressed={mode === "record"} onclick={() => (mode = "record")}>SPF and DMARC record</button>
  </div>

  {#if mode === "record"}
    <label class="wb-field">TXT record<textarea class="wb-mono" rows="3" bind:value={record} spellcheck="false" placeholder="v=spf1 … or v=DMARC1; …"></textarea></label>
    {#if recordChecks.length}<section class="wb-panel">{@render checkTable(recordChecks)}</section>{/if}
    <p class="wb-small wb-muted">Find the current record with <a class="underline" href="/network/dns/">DNS Lookup</a>. SPF is a TXT record of the domain, DMARC of _dmarc.example.com.</p>
  {:else}
    <section class="wb-panel">
      <div class="wb-panel-heading"><label for="mail-input">Original message or headers</label><span class="wb-spacer"></span><button onclick={() => (input = SAMPLE)}>Sample</button><button onclick={() => (input = "")} disabled={!input}>Clear</button></div>
      <textarea id="mail-input" class="wb-code editor" bind:value={input} spellcheck="false" placeholder="In Gmail: Show original. In Outlook: View message source."></textarea>
    </section>
    {#if result.error}<p class="wb-error" role="alert">{result.error}</p>{/if}
    {#if report}
      <section class="wb-panel"><div class="wb-panel-heading">Checks</div>{@render checkTable(report.checks)}</section>
      <section class="wb-panel">
        <div class="wb-panel-heading">Message</div>
        <dl class="wb-detail-grid wb-padded">{#each report.headers.filter((header) => MAIN.includes(header.name.toLowerCase())) as header, index (index)}<dt>{header.name}</dt><dd>{header.value}</dd>{/each}</dl>
      </section>
      {#if report.hops.length}
        <section class="wb-panel">
          <div class="wb-panel-heading">Route{#if report.totalDelay !== null}<span class="wb-small wb-muted">{formatDelay(report.totalDelay)} in total</span>{/if}</div>
          <div class="wb-scroll"><table>
            <thead><tr><th>#</th><th>From</th><th>Received by</th><th>Protocol</th><th>Time</th><th>Delay</th></tr></thead>
            <tbody>{#each report.hops as hop, index (index)}<tr>
              <td>{index + 1}</td><td class="wb-mono">{hop.from || "—"}</td><td class="wb-mono">{hop.by || "—"}</td>
              <td>{hop.protocol || "—"}{#if hop.encrypted} <span class="wb-small ok">encrypted</span>{/if}</td>
              <td>{hop.time === null ? "—" : new Date(hop.time).toLocaleString()}</td><td class:warning={(hop.delay ?? 0) > 300_000}>{hop.delay === null ? "—" : formatDelay(hop.delay)}</td>
            </tr>{/each}</tbody>
          </table></div>
        </section>
      {/if}
      {#if report.auth.length}
        <section class="wb-panel">
          <div class="wb-panel-heading">Authentication results</div>
          <div class="wb-scroll"><table>
            <thead><tr><th>Check</th><th>Result</th><th>Details</th><th>Reported by</th></tr></thead>
            <tbody>{#each report.auth as item, index (index)}<tr><td>{item.method.toUpperCase()}</td><td class={item.result === "pass" ? "ok" : "warning"}>{item.result}</td><td class="wb-mono">{item.detail}</td><td class="wb-mono">{item.server}</td></tr>{/each}</tbody>
          </table></div>
        </section>
      {/if}
      <details class="wb-panel">
        <summary class="wb-padded">All headers ({report.headers.length})</summary>
        <div class="wb-scroll"><table><tbody>{#each report.headers as header, index (index)}<tr><td>{header.name}</td><td class="wb-mono value">{header.value}</td></tr>{/each}</tbody></table></div>
      </details>
      <p class="wb-small wb-muted">Senders can fake older headers. Only trust the results that your own mail server added. This page does not verify DKIM signatures itself.</p>
    {/if}
  {/if}
</ToolWorkbench>

<style>
  :global(.workbench) .editor { display: block; border: 0; min-height: 12rem; }
  summary { cursor: pointer; }
  .value, dd { overflow-wrap: anywhere; }
  .ok { color: #16a34a; } .warning { color: #ca8a04; } .error { color: #dc2626; } .info { color: var(--color-text-muted); }
</style>
