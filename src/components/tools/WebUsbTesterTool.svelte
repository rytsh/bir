<script lang="ts">
  import { Download, Plug, Unplug, Usb } from "@lucide/svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { PROTECTED_USB_CLASSES, hex16, parseBytes, toAscii, toHex, usbClassName, type ByteFormat } from "../../lib/device-bytes.ts";
  import { downloadBlob, errorMessage } from "../../lib/workbench.ts";

  // Minimal WebUSB typings; lib.dom does not ship them for every target.
  interface UsbEndpoint { endpointNumber: number; direction: "in" | "out"; type: "bulk" | "interrupt" | "isochronous"; packetSize: number }
  interface UsbAlternate { alternateSetting: number; interfaceClass: number; interfaceSubclass: number; interfaceProtocol: number; interfaceName?: string | null; endpoints: UsbEndpoint[] }
  interface UsbInterface { interfaceNumber: number; claimed: boolean; alternate: UsbAlternate; alternates: UsbAlternate[] }
  interface UsbConfiguration { configurationValue: number; configurationName?: string | null; interfaces: UsbInterface[] }
  interface UsbTransferResult { data?: DataView; status: "ok" | "stall" | "babble"; bytesWritten?: number }
  interface UsbDevice {
    vendorId: number; productId: number; deviceClass: number; deviceSubclass: number; deviceProtocol: number;
    deviceVersionMajor: number; deviceVersionMinor: number; deviceVersionSubminor: number;
    usbVersionMajor: number; usbVersionMinor: number;
    manufacturerName?: string; productName?: string; serialNumber?: string;
    opened: boolean; configuration: UsbConfiguration | null; configurations: UsbConfiguration[];
    open(): Promise<void>; close(): Promise<void>; selectConfiguration(value: number): Promise<void>;
    claimInterface(number: number): Promise<void>; releaseInterface(number: number): Promise<void>;
    selectAlternateInterface(number: number, alternate: number): Promise<void>;
    transferIn(endpoint: number, length: number): Promise<UsbTransferResult>;
    transferOut(endpoint: number, data: BufferSource): Promise<UsbTransferResult>;
    controlTransferIn(setup: UsbControlSetup, length: number): Promise<UsbTransferResult>;
    controlTransferOut(setup: UsbControlSetup, data?: BufferSource): Promise<UsbTransferResult>;
    reset(): Promise<void>;
  }
  interface UsbControlSetup { requestType: "standard" | "class" | "vendor"; recipient: "device" | "interface" | "endpoint" | "other"; request: number; value: number; index: number }
  interface UsbApi {
    getDevices(): Promise<UsbDevice[]>;
    requestDevice(options: { filters: { vendorId?: number }[] }): Promise<UsbDevice>;
    addEventListener(type: "connect" | "disconnect", listener: (event: Event & { device: UsbDevice }) => void): void;
    removeEventListener(type: "connect" | "disconnect", listener: (event: Event & { device: UsbDevice }) => void): void;
  }
  interface LogEntry { time: string; kind: "in" | "out" | "info" | "error"; text: string }

  let supported = $state<boolean | null>(null);
  let secure = $state<boolean>(true);
  let devices = $state.raw<UsbDevice[]>([]);
  let device = $state.raw<UsbDevice | null>(null);
  let version = $state<number>(0);
  let vendorFilter = $state<string>("");
  let claimed = $state<number | null>(null);
  let outEndpoint = $state<number | null>(null);
  let inEndpoint = $state<number | null>(null);
  let payload = $state<string>("");
  let payloadFormat = $state<ByteFormat>("hex");
  let readLength = $state<number>(64);
  let polling = $state<boolean>(false);
  let control = $state<UsbControlSetup & { direction: "in" | "out"; length: number; data: string }>({ direction: "in", requestType: "vendor", recipient: "device", request: 0, value: 0, index: 0, length: 64, data: "" });
  let log = $state<LogEntry[]>([]);
  let error = $state<string>("");
  let busy = $state<boolean>(false);

  const usb = (): UsbApi | null => (typeof navigator !== "undefined" && "usb" in navigator ? (navigator as Navigator & { usb: UsbApi }).usb : null);

  const interfaces = $derived.by(() => {
    void version;
    return device?.configuration?.interfaces ?? [];
  });
  const claimedInterface = $derived(interfaces.find((item) => item.interfaceNumber === claimed) ?? null);
  const endpoints = $derived(claimedInterface?.alternate.endpoints ?? []);

  function addLog(kind: LogEntry["kind"], text: string): void {
    log = [{ time: new Date().toLocaleTimeString(undefined, { hour12: false }), kind, text }, ...log].slice(0, 500);
  }

  function describe(target: UsbDevice): string {
    return target.productName || `Device ${hex16(target.vendorId)}:${hex16(target.productId)}`;
  }

  async function refresh(): Promise<void> {
    devices = (await usb()?.getDevices()) ?? [];
  }

  $effect(() => {
    secure = window.isSecureContext;
    supported = usb() !== null;
    const api = usb();
    if (!api) return;
    void refresh();
    const onConnect = (event: Event & { device: UsbDevice }): void => {
      addLog("info", `Connected: ${describe(event.device)}`);
      void refresh();
    };
    const onDisconnect = (event: Event & { device: UsbDevice }): void => {
      addLog("info", `Disconnected: ${describe(event.device)}`);
      if (event.device === device) {
        device = null;
        claimed = null;
        polling = false;
      }
      void refresh();
    };
    api.addEventListener("connect", onConnect);
    api.addEventListener("disconnect", onDisconnect);
    return () => {
      api.removeEventListener("connect", onConnect);
      api.removeEventListener("disconnect", onDisconnect);
      polling = false;
      void device?.close().catch(() => {});
    };
  });

  async function run<T>(label: string, action: () => Promise<T>): Promise<T | undefined> {
    error = "";
    busy = true;
    try {
      return await action();
    } catch (issue) {
      const message = errorMessage(issue);
      const hint = /Access denied|SecurityError|protected/i.test(message)
        ? " The operating system or another program may own this device, or its class is blocked for WebUSB. On Linux, add a udev rule; on Windows, install the WinUSB driver (for example with Zadig)."
        : "";
      error = `${label} failed: ${message}${hint}`;
      addLog("error", `${label}: ${message}`);
      return undefined;
    } finally {
      busy = false;
      version++;
    }
  }

  async function requestDevice(): Promise<void> {
    const vendorId = vendorFilter.trim() ? parseInt(vendorFilter.trim().replace(/^0x/i, ""), 16) : undefined;
    const picked = await run("Choosing a device", () => usb()!.requestDevice({ filters: vendorId !== undefined && !Number.isNaN(vendorId) ? [{ vendorId }] : [] }));
    if (picked) {
      await refresh();
      await select(picked);
    }
  }

  async function select(target: UsbDevice): Promise<void> {
    if (device && device !== target && device.opened) await device.close().catch(() => {});
    device = target;
    claimed = null;
    outEndpoint = null;
    inEndpoint = null;
    version++;
  }

  async function openDevice(): Promise<void> {
    if (!device) return;
    await run("Opening the device", async () => {
      await device!.open();
      if (!device!.configuration && device!.configurations[0]) await device!.selectConfiguration(device!.configurations[0].configurationValue);
      addLog("info", `Opened ${describe(device!)}`);
    });
  }

  async function closeDevice(): Promise<void> {
    if (!device) return;
    polling = false;
    await run("Closing the device", async () => {
      await device!.close();
      claimed = null;
      addLog("info", "Closed");
    });
  }

  async function claim(number: number): Promise<void> {
    if (!device) return;
    await run(`Claiming interface ${number}`, async () => {
      if (claimed !== null) await device!.releaseInterface(claimed).catch(() => {});
      await device!.claimInterface(number);
      claimed = number;
      const alternate = device!.configuration?.interfaces.find((item) => item.interfaceNumber === number)?.alternate;
      outEndpoint = alternate?.endpoints.find((endpoint) => endpoint.direction === "out")?.endpointNumber ?? null;
      inEndpoint = alternate?.endpoints.find((endpoint) => endpoint.direction === "in")?.endpointNumber ?? null;
      addLog("info", `Claimed interface ${number}`);
    });
  }

  async function send(): Promise<void> {
    if (!device || outEndpoint === null) return;
    let bytes: Uint8Array;
    try {
      bytes = parseBytes(payload, payloadFormat);
    } catch (issue) {
      error = errorMessage(issue);
      return;
    }
    const result = await run("Sending", () => device!.transferOut(outEndpoint!, new Uint8Array(bytes)));
    if (result) addLog("out", `EP${outEndpoint} → ${result.bytesWritten ?? bytes.length} bytes  ${toHex(bytes)}  ${result.status !== "ok" ? `(${result.status})` : ""}`);
  }

  async function receive(): Promise<boolean> {
    if (!device || inEndpoint === null) return false;
    const result = await run("Reading", () => device!.transferIn(inEndpoint!, readLength));
    if (!result) return false;
    const data = result.data;
    addLog("in", data && data.byteLength ? `EP${inEndpoint} ← ${data.byteLength} bytes  ${toHex(data)}  |${toAscii(data)}|` : `EP${inEndpoint} ← no data (${result.status})`);
    return true;
  }

  async function togglePolling(): Promise<void> {
    polling = !polling;
    while (polling && device?.opened) {
      if (!(await receive())) polling = false;
    }
  }

  async function sendControl(): Promise<void> {
    if (!device) return;
    const setup: UsbControlSetup = { requestType: control.requestType, recipient: control.recipient, request: Number(control.request), value: Number(control.value), index: Number(control.index) };
    if (control.direction === "in") {
      const result = await run("Control transfer", () => device!.controlTransferIn(setup, Number(control.length)));
      if (result) addLog("in", `CTRL ← ${result.data?.byteLength ?? 0} bytes ${result.data ? toHex(result.data) : ""} (${result.status})`);
    } else {
      let bytes: Uint8Array;
      try {
        bytes = parseBytes(control.data, "hex");
      } catch (issue) {
        error = errorMessage(issue);
        return;
      }
      const result = await run("Control transfer", () => device!.controlTransferOut(setup, new Uint8Array(bytes)));
      if (result) addLog("out", `CTRL → ${result.bytesWritten ?? 0} bytes ${toHex(bytes)} (${result.status})`);
    }
  }

  function exportLog(): void {
    downloadBlob(log.slice().reverse().map((entry) => `${entry.time} ${entry.kind.toUpperCase().padEnd(5)} ${entry.text}`).join("\n"), "webusb-log.txt", "text/plain");
  }
</script>

<ToolWorkbench description="Connect to USB devices with WebUSB to read their descriptors, claim interfaces, and send or receive bulk, interrupt, and control transfers as hex, text, or bytes. Useful for debugging firmware on microcontrollers, programmers, and custom USB gadgets. Chrome, Edge, and other Chromium browsers on desktop and Android.">
  {#if supported === false || !secure}
    <p class="wb-error">
      {#if !secure}WebUSB needs a secure context. Open this page over HTTPS.{:else}WebUSB is not available in this browser. Use Chrome, Edge, Opera, or another Chromium-based browser on desktop or Android. Firefox and Safari do not support it.{/if}
    </p>
  {/if}

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>Devices</span>
      <span class="wb-spacer"></span>
      <label class="visually-hidden" for="vendor-filter">Vendor ID filter</label>
      <input id="vendor-filter" class="wb-mono vendor" bind:value={vendorFilter} placeholder="Vendor ID (optional), e.g. 2341" spellcheck="false" />
      <button class="primary" onclick={requestDevice} disabled={!supported || busy}><Usb size={15} /> Add device</button>
    </div>
    {#if devices.length}
      <ul class="device-list">
        {#each devices as item, index (index)}
          <li>
            <button class="wb-plain device" class:active={item === device} onclick={() => select(item)}>
              <strong>{describe(item)}</strong>
              <span class="wb-small wb-muted wb-mono">{hex16(item.vendorId)}:{hex16(item.productId)}{item.manufacturerName ? ` · ${item.manufacturerName}` : ""}{item.opened ? " · open" : ""}</span>
            </button>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="wb-padded wb-muted wb-small">No devices yet. Click Add device and pick one in the browser prompt. Devices you allowed before reappear here automatically.</p>
    {/if}
  </section>

  {#if device}
    {@const current = device}
    <section class="wb-panel">
      <div class="wb-panel-heading">
        <span>{describe(current)}</span>
        <span class="wb-spacer"></span>
        {#key version}
          {#if current.opened}
            <button onclick={closeDevice} disabled={busy}><Unplug size={14} /> Close</button>
          {:else}
            <button class="primary" onclick={openDevice} disabled={busy}><Plug size={14} /> Open</button>
          {/if}
        {/key}
      </div>
      <dl class="wb-padded wb-detail-grid">
        <dt>Vendor / product</dt><dd class="wb-mono">{hex16(current.vendorId)} / {hex16(current.productId)}</dd>
        <dt>Manufacturer</dt><dd>{current.manufacturerName || "—"}</dd>
        <dt>Serial number</dt><dd class="wb-mono">{current.serialNumber || "—"}</dd>
        <dt>Class</dt><dd>{usbClassName(current.deviceClass)} <span class="wb-muted wb-mono">({current.deviceClass}/{current.deviceSubclass}/{current.deviceProtocol})</span></dd>
        <dt>USB version</dt><dd>{current.usbVersionMajor}.{current.usbVersionMinor}</dd>
        <dt>Device version</dt><dd>{current.deviceVersionMajor}.{current.deviceVersionMinor}.{current.deviceVersionSubminor}</dd>
      </dl>
    </section>

    {#if current.opened}
      <section class="wb-panel">
        <div class="wb-panel-heading">Interfaces</div>
        <div class="wb-scroll">
          <table>
            <thead><tr><th>#</th><th>Class</th><th>Endpoints</th><th></th></tr></thead>
            <tbody>
              {#each interfaces as item (item.interfaceNumber)}
                {@const blocked = PROTECTED_USB_CLASSES.has(item.alternate.interfaceClass)}
                <tr>
                  <td>{item.interfaceNumber}{item.alternate.interfaceName ? ` · ${item.alternate.interfaceName}` : ""}</td>
                  <td>{usbClassName(item.alternate.interfaceClass)}{#if blocked}<span class="wb-small wb-muted"> · blocked for WebUSB</span>{/if}</td>
                  <td class="wb-mono wb-small">
                    {#each item.alternate.endpoints as endpoint (endpoint.endpointNumber + endpoint.direction)}
                      <div>EP{endpoint.endpointNumber} {endpoint.direction.toUpperCase()} {endpoint.type} · {endpoint.packetSize} B</div>
                    {:else}none{/each}
                  </td>
                  <td>
                    <button class="wb-small" onclick={() => claim(item.interfaceNumber)} disabled={busy || claimed === item.interfaceNumber}>{claimed === item.interfaceNumber ? "Claimed" : "Claim"}</button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </section>

      <div class="columns">
        <section class="wb-panel">
          <div class="wb-panel-heading">Bulk / interrupt transfer</div>
          {#if claimed === null}
            <p class="wb-padded wb-muted wb-small">Claim an interface to send and receive data.</p>
          {:else}
            <div class="wb-padded stack">
              <div class="row">
                <label class="wb-field">OUT endpoint
                  <select bind:value={outEndpoint}>
                    {#each endpoints.filter((endpoint) => endpoint.direction === "out") as endpoint (endpoint.endpointNumber)}<option value={endpoint.endpointNumber}>EP{endpoint.endpointNumber} ({endpoint.type})</option>{:else}<option value={null}>none</option>{/each}
                  </select>
                </label>
                <label class="wb-field">Format
                  <select bind:value={payloadFormat}><option value="hex">Hex</option><option value="text">Text</option><option value="decimal">Decimal</option><option value="base64">Base64</option></select>
                </label>
              </div>
              <textarea class="wb-mono" rows="3" bind:value={payload} placeholder={payloadFormat === "hex" ? "01 02 0a ff" : "Data to send"} spellcheck="false"></textarea>
              <button class="primary" onclick={send} disabled={busy || outEndpoint === null}>Send</button>
              <div class="row">
                <label class="wb-field">IN endpoint
                  <select bind:value={inEndpoint}>
                    {#each endpoints.filter((endpoint) => endpoint.direction === "in") as endpoint (endpoint.endpointNumber)}<option value={endpoint.endpointNumber}>EP{endpoint.endpointNumber} ({endpoint.type})</option>{:else}<option value={null}>none</option>{/each}
                  </select>
                </label>
                <label class="wb-field">Length <input type="number" min="1" max="65536" bind:value={readLength} /></label>
              </div>
              <div class="row">
                <button onclick={receive} disabled={busy || inEndpoint === null || polling}>Read once</button>
                <button aria-pressed={polling} onclick={togglePolling} disabled={inEndpoint === null}>{polling ? "Stop reading" : "Read continuously"}</button>
              </div>
            </div>
          {/if}
        </section>

        <section class="wb-panel">
          <div class="wb-panel-heading">Control transfer</div>
          <div class="wb-padded stack">
            <div class="row">
              <label class="wb-field">Direction <select bind:value={control.direction}><option value="in">IN (device → host)</option><option value="out">OUT (host → device)</option></select></label>
              <label class="wb-field">Type <select bind:value={control.requestType}><option value="standard">Standard</option><option value="class">Class</option><option value="vendor">Vendor</option></select></label>
              <label class="wb-field">Recipient <select bind:value={control.recipient}><option value="device">Device</option><option value="interface">Interface</option><option value="endpoint">Endpoint</option><option value="other">Other</option></select></label>
            </div>
            <div class="row">
              <label class="wb-field">bRequest <input type="number" min="0" max="255" bind:value={control.request} /></label>
              <label class="wb-field">wValue <input type="number" min="0" max="65535" bind:value={control.value} /></label>
              <label class="wb-field">wIndex <input type="number" min="0" max="65535" bind:value={control.index} /></label>
              {#if control.direction === "in"}<label class="wb-field">wLength <input type="number" min="0" max="65535" bind:value={control.length} /></label>{/if}
            </div>
            {#if control.direction === "out"}<input class="wb-mono" bind:value={control.data} placeholder="Data (hex), optional" spellcheck="false" />{/if}
            <button onclick={sendControl} disabled={busy}>Send control transfer</button>
          </div>
        </section>
      </div>
    {/if}
  {/if}

  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>Log</span>
      <span class="wb-spacer"></span>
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
  .vendor { width: 15rem; max-width: 100%; }
  .device-list { display: flex; flex-direction: column; }
  .device { display: flex; flex-direction: column; align-items: flex-start; gap: .15rem; width: 100%; padding: .6rem 1rem; border: 0; border-bottom: 1px solid var(--color-border); background: none; color: var(--color-text); text-align: left; cursor: pointer; font: inherit; }
  .device:hover { background: var(--color-bg); }
  .device.active { background: var(--color-bg); box-shadow: inset 3px 0 0 var(--color-accent); }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; align-items: start; }
  .stack { display: flex; flex-direction: column; gap: .6rem; }
  .row { display: flex; flex-wrap: wrap; gap: .6rem; align-items: flex-end; }
  .log { max-height: 20rem; overflow: auto; font-size: .75rem; padding: .5rem 1rem; }
  .log li { padding: .15rem 0; overflow-wrap: anywhere; }
  .log li.in { color: var(--color-diff-added-text); }
  .log li.out { color: #3979c6; }
  .log li.error { color: var(--color-error-text); }
</style>
