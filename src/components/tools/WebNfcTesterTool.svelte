<script lang="ts">
  import { Download, Nfc, Square } from "@lucide/svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { ndefRecordLabel, toAscii, toHex } from "../../lib/device-bytes.ts";
  import { downloadBlob, errorMessage } from "../../lib/workbench.ts";

  interface NdefRecordData { recordType: string; mediaType?: string; id?: string; encoding?: string; lang?: string; data?: DataView; toRecords?: () => NdefRecordData[] }
  interface NdefReadingEvent extends Event { serialNumber: string; message: { records: NdefRecordData[] } }
  interface NdefReaderLike extends EventTarget {
    scan(options?: { signal?: AbortSignal }): Promise<void>;
    write(message: { records: { recordType: string; data?: string | BufferSource; mediaType?: string; lang?: string }[] }, options?: { overwrite?: boolean; signal?: AbortSignal }): Promise<void>;
    makeReadOnly?(options?: { signal?: AbortSignal }): Promise<void>;
  }
  interface ReadRecord { type: string; label: string; mediaType?: string; lang?: string; text: string; hex: string; size: number }
  interface TagRead { time: string; serial: string; records: ReadRecord[] }
  type WriteKind = "url" | "text" | "wifi" | "json";

  let supported = $state<boolean | null>(null);
  let secure = $state<boolean>(true);
  let scanning = $state<boolean>(false);
  let writing = $state<boolean>(false);
  let reads = $state<TagRead[]>([]);
  let error = $state<string>("");
  let status = $state<string>("");
  let writeKind = $state<WriteKind>("url");
  let url = $state<string>("https://1.tools");
  let text = $state<string>("Hello from 1.tools");
  let lang = $state<string>("en");
  let wifi = $state<{ ssid: string; password: string; auth: "WPA" | "WEP" | "nopass" }>({ ssid: "", password: "", auth: "WPA" });
  let json = $state<string>('{\n  "id": 42\n}');
  let overwrite = $state<boolean>(true);
  let scanController: AbortController | null = null;
  let writeController: AbortController | null = null;

  const Reader = (): (new () => NdefReaderLike) | null => (typeof window !== "undefined" && "NDEFReader" in window ? (window as unknown as { NDEFReader: new () => NdefReaderLike }).NDEFReader : null);

  $effect(() => {
    secure = window.isSecureContext;
    supported = Reader() !== null;
    return () => {
      scanController?.abort();
      writeController?.abort();
    };
  });

  function decodeRecord(record: NdefRecordData): ReadRecord {
    const bytes = record.data ? new Uint8Array(record.data.buffer, record.data.byteOffset, record.data.byteLength) : new Uint8Array();
    let content = "";
    if (record.recordType === "text") content = new TextDecoder(record.encoding || "utf-8").decode(bytes);
    else if (record.recordType === "url" || record.recordType === "absolute-url") content = new TextDecoder().decode(bytes);
    else if (record.recordType === "mime" && /^(text\/|application\/(json|xml))/.test(record.mediaType ?? "")) content = new TextDecoder().decode(bytes);
    else if (record.recordType === "mime" && record.mediaType === "application/vnd.wfa.wsc") content = "Wi-Fi network configuration (WSC)";
    else if (record.recordType === "smart-poster" && record.toRecords) content = record.toRecords().map((child) => decodeRecord(child).text).join(" · ");
    else content = bytes.length ? toAscii(bytes) : "";
    return { type: record.recordType, label: ndefRecordLabel(record.recordType), mediaType: record.mediaType, lang: record.lang, text: content, hex: toHex(bytes), size: bytes.length };
  }

  async function startScan(): Promise<void> {
    const Ctor = Reader();
    if (!Ctor) return;
    error = "";
    try {
      const reader = new Ctor();
      scanController = new AbortController();
      reader.addEventListener("reading", (event) => {
        const reading = event as NdefReadingEvent;
        reads = [{ time: new Date().toLocaleTimeString(undefined, { hour12: false }), serial: reading.serialNumber || "unknown", records: reading.message.records.map(decodeRecord) }, ...reads].slice(0, 50);
        navigator.vibrate?.(60);
      });
      reader.addEventListener("readingerror", () => {
        status = "A tag was found but could not be read. It may be empty, not NDEF formatted, or moved away too quickly.";
      });
      await reader.scan({ signal: scanController.signal });
      scanning = true;
      status = "Scanning. Hold an NFC tag against the back of your phone.";
    } catch (issue) {
      error = permissionHint(issue);
    }
  }

  function stopScan(): void {
    scanController?.abort();
    scanController = null;
    scanning = false;
    status = "Scanning stopped.";
  }

  function permissionHint(issue: unknown): string {
    const message = errorMessage(issue);
    if (/NotAllowed|permission/i.test(message)) return "NFC permission was denied. Allow NFC for this site in the browser's site settings and try again.";
    if (/NotReadable|NotSupported/i.test(message)) return "NFC is turned off or unavailable. Turn on NFC in your phone's settings.";
    return message;
  }

  function wifiPayload(): string {
    const escape = (value: string): string => value.replace(/([\\;,:"])/g, "\\$1");
    return `WIFI:T:${wifi.auth};S:${escape(wifi.ssid)};${wifi.auth === "nopass" ? "" : `P:${escape(wifi.password)};`};`;
  }

  async function write(): Promise<void> {
    const Ctor = Reader();
    if (!Ctor) return;
    error = "";
    let record: { recordType: string; data?: string | BufferSource; mediaType?: string; lang?: string };
    try {
      if (writeKind === "url") {
        new URL(url);
        record = { recordType: "url", data: url };
      } else if (writeKind === "text") {
        record = { recordType: "text", data: text, lang };
      } else if (writeKind === "wifi") {
        if (!wifi.ssid) throw new Error("Enter the network name (SSID).");
        record = { recordType: "text", data: wifiPayload(), lang: "en" };
      } else {
        JSON.parse(json);
        record = { recordType: "mime", mediaType: "application/json", data: new TextEncoder().encode(json) };
      }
    } catch (issue) {
      error = issue instanceof TypeError ? "Enter a full URL, including https://." : errorMessage(issue);
      return;
    }
    writing = true;
    status = "Ready to write. Hold the tag against your phone.";
    writeController = new AbortController();
    try {
      await new Ctor().write({ records: [record] }, { overwrite, signal: writeController.signal });
      status = "Written. Scan the tag to check it.";
      navigator.vibrate?.([60, 60, 60]);
    } catch (issue) {
      if ((issue as Error).name !== "AbortError") error = permissionHint(issue);
      else status = "Write cancelled.";
    } finally {
      writing = false;
      writeController = null;
    }
  }

  function exportReads(): void {
    downloadBlob(JSON.stringify(reads, null, 2), "nfc-reads.json", "application/json");
  }
</script>

<ToolWorkbench description="Read and write NFC tags with Web NFC. See each tag's serial number and NDEF records (URLs, text, MIME data, smart posters) as text and hex, and write a URL, text, Wi-Fi details, or JSON to a tag. Chrome on Android only.">
  {#if supported === false || !secure}
    <p class="wb-error">
      {#if !secure}Web NFC needs a secure context. Open this page over HTTPS.{:else}Web NFC is only available in Chrome on Android with NFC hardware. Desktop browsers, iPhones, and other Android browsers do not support it.{/if}
    </p>
  {/if}

  <div class="columns">
    <section class="wb-panel">
      <div class="wb-panel-heading">
        <span>Read tags</span>
        <span class="wb-spacer"></span>
        {#if scanning}
          <button onclick={stopScan}><Square size={14} /> Stop</button>
        {:else}
          <button class="primary" onclick={startScan} disabled={!supported}><Nfc size={15} /> Start scanning</button>
        {/if}
      </div>
      <p class="wb-padded wb-small wb-muted">Keep the screen on and this tab open while scanning. The NFC antenna is usually near the camera or the middle of the phone's back.</p>
    </section>

    <section class="wb-panel">
      <div class="wb-panel-heading">Write a tag</div>
      <div class="wb-padded stack">
        <div class="wb-toolbar" role="group" aria-label="Content type">
          {#each [["url", "URL"], ["text", "Text"], ["wifi", "Wi-Fi"], ["json", "JSON"]] as [kind, label] (kind)}
            <button aria-pressed={writeKind === kind} onclick={() => (writeKind = kind as WriteKind)}>{label}</button>
          {/each}
        </div>
        {#if writeKind === "url"}
          <label class="wb-field">URL <input type="url" bind:value={url} spellcheck="false" /></label>
        {:else if writeKind === "text"}
          <label class="wb-field">Text <textarea rows="3" bind:value={text}></textarea></label>
          <label class="wb-field">Language <input bind:value={lang} class="lang" /></label>
        {:else if writeKind === "wifi"}
          <label class="wb-field">Network name (SSID) <input bind:value={wifi.ssid} autocomplete="off" /></label>
          <label class="wb-field">Security
            <select bind:value={wifi.auth}><option value="WPA">WPA/WPA2/WPA3</option><option value="WEP">WEP</option><option value="nopass">None</option></select>
          </label>
          {#if wifi.auth !== "nopass"}<label class="wb-field">Password <input bind:value={wifi.password} autocomplete="off" /></label>{/if}
          <p class="wb-small wb-muted">Written as a WIFI: text record, the same format used by Wi-Fi QR codes. Some phones only offer to join from a QR scan.</p>
        {:else}
          <label class="wb-field">JSON <textarea class="wb-mono" rows="4" bind:value={json} spellcheck="false"></textarea></label>
        {/if}
        <label class="wb-check wb-small"><input type="checkbox" bind:checked={overwrite} /> Overwrite existing data</label>
        <div class="wb-toolbar">
          <button class="primary" onclick={write} disabled={!supported || writing}>{writing ? "Waiting for a tag…" : "Write to tag"}</button>
          {#if writing}<button onclick={() => writeController?.abort()}>Cancel</button>{/if}
        </div>
      </div>
    </section>
  </div>

  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}
  {#if status}<p class="wb-small wb-muted" role="status">{status}</p>{/if}

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>Tags read</span>
      <span class="wb-small wb-muted">{reads.length}</span>
      <span class="wb-spacer"></span>
      <button class="wb-small" onclick={exportReads} disabled={!reads.length}><Download size={13} /> JSON</button>
      <button class="wb-small" onclick={() => (reads = [])} disabled={!reads.length}>Clear</button>
    </div>
    {#each reads as read, index (index)}
      <div class="read">
        <div class="wb-small"><strong class="wb-mono">{read.serial}</strong> <span class="wb-muted">· {read.time} · {read.records.length} {read.records.length === 1 ? "record" : "records"}</span></div>
        {#each read.records as record, recordIndex (recordIndex)}
          <dl class="wb-detail-grid record">
            <dt>Type</dt><dd>{record.label}{record.mediaType ? ` · ${record.mediaType}` : ""}{record.lang ? ` · ${record.lang}` : ""} <span class="wb-muted">({record.size} bytes)</span></dd>
            {#if record.text}<dt>Content</dt><dd class="content">{#if record.type === "url" || record.type === "absolute-url"}<a class="wb-link" href={record.text} target="_blank" rel="noopener noreferrer">{record.text}</a>{:else}{record.text}{/if}</dd>{/if}
            {#if record.hex}<dt>Hex</dt><dd class="wb-mono wb-small">{record.hex}</dd>{/if}
          </dl>
        {/each}
      </div>
    {:else}
      <p class="wb-padded wb-muted wb-small">No tags read yet.</p>
    {/each}
  </section>
</ToolWorkbench>

<style>
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; align-items: start; }
  .stack { display: flex; flex-direction: column; gap: .6rem; }
  .stack textarea, .stack input:not([type="checkbox"]) { width: 100%; }
  .lang { max-width: 6rem; }
  .read { padding: .75rem 1rem; border-bottom: 1px solid var(--color-border); display: flex; flex-direction: column; gap: .5rem; }
  .record { padding: .5rem .75rem; background: var(--color-bg); }
  .content { white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
