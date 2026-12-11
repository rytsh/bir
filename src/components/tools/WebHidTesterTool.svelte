<script lang="ts">
  import { Download, Keyboard, Plug, Unplug } from "@lucide/svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { hex16, hidUsageName, parseBytes, toHex, type ByteFormat } from "../../lib/device-bytes.ts";
  import { downloadBlob, errorMessage } from "../../lib/workbench.ts";

  interface HidReportInfo { reportId: number; items?: { reportSize: number; reportCount: number }[] }
  interface HidCollection { usagePage: number; usage: number; type?: number; inputReports?: HidReportInfo[]; outputReports?: HidReportInfo[]; featureReports?: HidReportInfo[]; children?: HidCollection[] }
  interface HidDevice extends EventTarget {
    opened: boolean; vendorId: number; productId: number; productName: string; collections: HidCollection[];
    open(): Promise<void>; close(): Promise<void>; forget?(): Promise<void>;
    sendReport(reportId: number, data: BufferSource): Promise<void>;
    sendFeatureReport(reportId: number, data: BufferSource): Promise<void>;
    receiveFeatureReport(reportId: number): Promise<DataView>;
  }
  interface HidInputEvent extends Event { device: HidDevice; reportId: number; data: DataView }
  interface HidApi extends EventTarget {
    getDevices(): Promise<HidDevice[]>;
    requestDevice(options: { filters: { vendorId?: number; usagePage?: number }[] }): Promise<HidDevice[]>;
  }
  interface LogEntry { time: string; kind: "in" | "out" | "info" | "error"; text: string }

  const FILTER_PRESETS: { label: string; filter: { usagePage?: number; usage?: number } }[] = [
    { label: "Any device", filter: {} },
    { label: "Gamepads and joysticks", filter: { usagePage: 0x01 } },
    { label: "Consumer controls (media keys)", filter: { usagePage: 0x0c } },
    { label: "LED and lighting", filter: { usagePage: 0x59 } },
    { label: "Vendor-defined (custom devices)", filter: { usagePage: 0xff00 } },
  ];

  let supported = $state<boolean | null>(null);
  let secure = $state<boolean>(true);
  let devices = $state.raw<HidDevice[]>([]);
  let device = $state.raw<HidDevice | null>(null);
  let version = $state<number>(0);
  let preset = $state<number>(0);
  let reportId = $state<number>(0);
  let payload = $state<string>("");
  let payloadFormat = $state<ByteFormat>("hex");
  let featureId = $state<number>(0);
  let paused = $state<boolean>(false);
  let dedupe = $state<boolean>(true);
  let log = $state<LogEntry[]>([]);
  let latest = $state<Record<number, { hex: string; count: number }>>({});
  let error = $state<string>("");
  let lastInput = "";

  const hid = (): HidApi | null => (typeof navigator !== "undefined" && "hid" in navigator ? (navigator as Navigator & { hid: HidApi }).hid : null);

  function addLog(kind: LogEntry["kind"], text: string): void {
    log = [{ time: new Date().toLocaleTimeString(undefined, { hour12: false }), kind, text }, ...log].slice(0, 500);
  }

  const name = (target: HidDevice): string => target.productName || `Device ${hex16(target.vendorId)}:${hex16(target.productId)}`;

  async function refresh(): Promise<void> {
    devices = (await hid()?.getDevices()) ?? [];
  }

  const onInput = (event: Event): void => {
    const report = event as HidInputEvent;
    if (report.device !== device) return;
    const hex = toHex(report.data);
    const previous = latest[report.reportId];
    latest = { ...latest, [report.reportId]: { hex, count: (previous?.count ?? 0) + 1 } };
    if (paused) return;
    const key = `${report.reportId}:${hex}`;
    if (dedupe && key === lastInput) return;
    lastInput = key;
    addLog("in", `Report ${report.reportId} ← ${report.data.byteLength} bytes  ${hex}`);
  };

  $effect(() => {
    secure = window.isSecureContext;
    supported = hid() !== null;
    const api = hid();
    if (!api) return;
    void refresh();
    const onConnect = (event: Event): void => {
      addLog("info", `Connected: ${name((event as HidInputEvent).device)}`);
      void refresh();
    };
    const onDisconnect = (event: Event): void => {
      const target = (event as HidInputEvent).device;
      addLog("info", `Disconnected: ${name(target)}`);
      if (target === device) device = null;
      void refresh();
    };
    api.addEventListener("connect", onConnect);
    api.addEventListener("disconnect", onDisconnect);
    return () => {
      api.removeEventListener("connect", onConnect);
      api.removeEventListener("disconnect", onDisconnect);
      device?.removeEventListener("inputreport", onInput);
      void device?.close().catch(() => {});
    };
  });

  async function run(label: string, action: () => Promise<void>): Promise<boolean> {
    error = "";
    try {
      await action();
      return true;
    } catch (issue) {
      const message = errorMessage(issue);
      error = `${label} failed: ${message}`;
      addLog("error", `${label}: ${message}`);
      return false;
    } finally {
      version++;
    }
  }

  async function requestDevice(): Promise<void> {
    await run("Choosing a device", async () => {
      const filter = FILTER_PRESETS[preset]!.filter;
      const picked = await hid()!.requestDevice({ filters: Object.keys(filter).length ? [filter] : [] });
      await refresh();
      if (picked[0]) await select(picked[0]);
    });
  }

  async function select(target: HidDevice): Promise<void> {
    if (device && device !== target) {
      device.removeEventListener("inputreport", onInput);
      await device.close().catch(() => {});
    }
    device = target;
    latest = {};
    version++;
  }

  async function openDevice(): Promise<void> {
    if (!device) return;
    await run("Opening the device", async () => {
      if (!device!.opened) await device!.open();
      device!.addEventListener("inputreport", onInput);
      addLog("info", `Opened ${name(device!)}. Press buttons or move controls to see input reports.`);
    });
  }

  async function closeDevice(): Promise<void> {
    if (!device) return;
    device.removeEventListener("inputreport", onInput);
    await run("Closing the device", async () => {
      await device!.close();
      addLog("info", "Closed");
    });
  }

  async function forget(): Promise<void> {
    if (!device?.forget) return;
    const target = device;
    await run("Forgetting the device", async () => {
      await target.forget!();
      device = null;
      await refresh();
      addLog("info", `Removed permission for ${name(target)}`);
    });
  }

  function bytes(): Uint8Array | null {
    try {
      return parseBytes(payload, payloadFormat);
    } catch (issue) {
      error = errorMessage(issue);
      return null;
    }
  }

  async function sendOutput(feature: boolean): Promise<void> {
    const data = bytes();
    if (!device || !data) return;
    const id = Number(reportId);
    const ok = await run(feature ? "Sending feature report" : "Sending output report", () => (feature ? device!.sendFeatureReport(id, new Uint8Array(data)) : device!.sendReport(id, new Uint8Array(data))));
    if (ok) addLog("out", `${feature ? "Feature" : "Output"} report ${id} → ${data.length} bytes  ${toHex(data)}`);
  }

  async function readFeature(): Promise<void> {
    if (!device) return;
    const id = Number(featureId);
    let view: DataView | undefined;
    const ok = await run("Reading feature report", async () => {
      view = await device!.receiveFeatureReport(id);
    });
    if (ok && view) addLog("in", `Feature report ${id} ← ${view.byteLength} bytes  ${toHex(view)}`);
  }

  function reports(collections: HidCollection[], key: "inputReports" | "outputReports" | "featureReports"): number[] {
    const ids = new Set<number>();
    const walk = (items: HidCollection[]): void => items.forEach((item) => {
      item[key]?.forEach((report) => ids.add(report.reportId));
      if (item.children) walk(item.children);
    });
    walk(collections);
    return [...ids].sort((a, b) => a - b);
  }

  function reportBytes(collections: HidCollection[], key: "inputReports" | "outputReports" | "featureReports", id: number): number {
    let bits = 0;
    const walk = (items: HidCollection[]): void => items.forEach((item) => {
      item[key]?.filter((report) => report.reportId === id).forEach((report) => report.items?.forEach((field) => (bits += field.reportSize * field.reportCount)));
      if (item.children) walk(item.children);
    });
    walk(collections);
    return Math.ceil(bits / 8);
  }

  function exportLog(): void {
    downloadBlob(log.slice().reverse().map((entry) => `${entry.time} ${entry.kind.toUpperCase().padEnd(5)} ${entry.text}`).join("\n"), "webhid-log.txt", "text/plain");
  }
</script>

<ToolWorkbench description="Connect to HID devices with WebHID: game controllers, macro pads, LED controllers, security keys, and custom firmware. See the device's collections and reports, watch input reports live, and send output and feature reports. Chrome, Edge, and other Chromium browsers on desktop.">
  {#if supported === false || !secure}
    <p class="wb-error">
      {#if !secure}WebHID needs a secure context. Open this page over HTTPS.{:else}WebHID is not available in this browser. Use desktop Chrome, Edge, or Opera. Firefox, Safari, and mobile browsers do not support it.{/if}
    </p>
  {/if}

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>Devices</span>
      <span class="wb-spacer"></span>
      <label class="visually-hidden" for="hid-filter">Device filter</label>
      <select id="hid-filter" bind:value={preset}>
        {#each FILTER_PRESETS as item, index (index)}<option value={index}>{item.label}</option>{/each}
      </select>
      <button class="primary" onclick={requestDevice} disabled={!supported}><Keyboard size={15} /> Add device</button>
    </div>
    {#if devices.length}
      <ul class="device-list">
        {#each devices as item, index (index)}
          <li>
            <button class="wb-plain device" class:active={item === device} onclick={() => select(item)}>
              <strong>{name(item)}</strong>
              <span class="wb-small wb-muted wb-mono">{hex16(item.vendorId)}:{hex16(item.productId)} · {item.collections[0] ? hidUsageName(item.collections[0].usagePage, item.collections[0].usage) : "no collections"}</span>
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="wb-padded wb-muted wb-small">No devices yet. Click Add device and pick one. Keyboards and mice are hidden by the browser for privacy; most other HID devices are allowed.</p>
    {/if}
  </section>

  {#if device}
    {@const current = device}
    <section class="wb-panel">
      <div class="wb-panel-heading">
        <span>{name(current)}</span>
        <span class="wb-spacer"></span>
        {#key version}
          {#if current.opened}
            <button onclick={closeDevice}><Unplug size={14} /> Close</button>
          {:else}
            <button class="primary" onclick={openDevice}><Plug size={14} /> Open</button>
          {/if}
        {/key}
        {#if current.forget}<button class="wb-small" onclick={forget}>Forget</button>{/if}
      </div>
      <dl class="wb-padded wb-detail-grid">
        <dt>Vendor / product</dt><dd class="wb-mono">{hex16(current.vendorId)} / {hex16(current.productId)}</dd>
        {#each current.collections as collection, index (index)}
          <dt>Collection {index + 1}</dt>
          <dd>
            {hidUsageName(collection.usagePage, collection.usage)}
            <div class="wb-small wb-muted wb-mono">
              {#each [["Input", "inputReports"], ["Output", "outputReports"], ["Feature", "featureReports"]] as [label, key] (key)}
                {@const ids = reports([collection], key as "inputReports")}
                {#if ids.length}<div>{label}: {ids.map((id) => `#${id} (${reportBytes([collection], key as "inputReports", id)} B)`).join(", ")}</div>{/if}
              {/each}
            </div>
          </dd>
        {/each}
      </dl>
    </section>

    {#key version}
      {#if current.opened}
        {#if Object.keys(latest).length}
          <section class="wb-panel">
            <div class="wb-panel-heading">Latest input reports</div>
            <div class="wb-scroll">
              <table>
                <thead><tr><th>Report</th><th>Count</th><th>Data</th></tr></thead>
                <tbody>
                  {#each Object.entries(latest) as [id, item] (id)}
                    <tr><td>#{id}</td><td>{item.count}</td><td class="wb-mono bytes">{item.hex}</td></tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </section>
        {/if}

        <div class="columns">
          <section class="wb-panel">
            <div class="wb-panel-heading">Send a report</div>
            <div class="wb-padded stack">
              <div class="row">
                <label class="wb-field">Report ID <input type="number" min="0" max="255" bind:value={reportId} /></label>
                <label class="wb-field">Format
                  <select bind:value={payloadFormat}><option value="hex">Hex</option><option value="text">Text</option><option value="decimal">Decimal</option><option value="base64">Base64</option></select>
                </label>
              </div>
              <textarea class="wb-mono" rows="3" bind:value={payload} placeholder="00 ff 00" spellcheck="false"></textarea>
              <p class="wb-small wb-muted">Do not include the report ID in the data. Use report ID 0 for devices without numbered reports.</p>
              <div class="row">
                <button class="primary" onclick={() => sendOutput(false)}>Send output report</button>
                <button onclick={() => sendOutput(true)}>Send feature report</button>
              </div>
            </div>
          </section>
          <section class="wb-panel">
            <div class="wb-panel-heading">Read a feature report</div>
            <div class="wb-padded stack">
              <label class="wb-field">Report ID <input type="number" min="0" max="255" bind:value={featureId} /></label>
              <button onclick={readFeature}>Read</button>
            </div>
          </section>
        </div>
      {/if}
    {/key}
  {/if}

  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>Log</span>
      <span class="wb-spacer"></span>
      <label class="wb-check wb-small"><input type="checkbox" bind:checked={dedupe} /> Hide repeats</label>
      <label class="wb-check wb-small"><input type="checkbox" bind:checked={paused} /> Pause input</label>
      <button class="wb-small" onclick={exportLog} disabled={!log.length}><Download size={13} /> Export</button>
      <button class="wb-small" onclick={() => (log = [])} disabled={!log.length}>Clear</button>
    </div>
    <ol class="log wb-mono">
      {#each log as entry, index (index)}
        <li class={entry.kind}><span class="wb-muted">{entry.time}</span> {entry.text}</li>
      {:else}
        <li class="wb-muted">No activity yet.</li>
      {/each}
    </ol>
  </section>
</ToolWorkbench>

<style>
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .device-list { display: flex; flex-direction: column; }
  .device { display: flex; flex-direction: column; align-items: flex-start; gap: .15rem; width: 100%; padding: .6rem 1rem; border: 0; border-bottom: 1px solid var(--color-border); background: none; color: var(--color-text); text-align: left; cursor: pointer; font: inherit; }
  .device:hover { background: var(--color-bg); }
  .device.active { background: var(--color-bg); box-shadow: inset 3px 0 0 var(--color-accent); }
  .bytes { font-size: .75rem; overflow-wrap: anywhere; }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; align-items: start; }
  .stack { display: flex; flex-direction: column; gap: .6rem; }
  .row { display: flex; flex-wrap: wrap; gap: .6rem; align-items: flex-end; }
  .log { max-height: 20rem; overflow: auto; font-size: .75rem; padding: .5rem 1rem; }
  .log li { padding: .15rem 0; overflow-wrap: anywhere; }
  .log li.in { color: var(--color-diff-added-text); }
  .log li.out { color: #3979c6; }
  .log li.error { color: var(--color-error-text); }
</style>
