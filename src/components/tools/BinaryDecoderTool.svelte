<script lang="ts">
  import CopyButton from "../ui/CopyButton.svelte";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { decodeCbor, decodeMsgpack, decodeProtobuf, formatValue, grpcMessages, parseBytes, toHex, type InputEncoding, type ProtoField } from "../../lib/binary-decode.ts";
  import type { ProtoSchema } from "../../lib/protobuf-schema.ts";
  import { errorMessage, formatBytes } from "../../lib/workbench.ts";

  type Format = "protobuf" | "msgpack" | "cbor";

  const FORMATS: { value: Format; label: string }[] = [
    { value: "protobuf", label: "Protobuf" },
    { value: "msgpack", label: "MessagePack" },
    { value: "cbor", label: "CBOR" },
  ];
  const SAMPLES: Record<Format, string> = {
    protobuf: "08 96 01 12 05 41 6c 69 63 65 1a 0b 0a 09 41 6d 73 74 65 72 64 61 6d 25 00 00 80 3f",
    msgpack: "83 a4 6e 61 6d 65 a5 41 6c 69 63 65 a3 61 67 65 1e a4 74 61 67 73 92 a5 61 64 6d 69 6e a3 64 65 76",
    cbor: "a3 64 6e 61 6d 65 65 41 6c 69 63 65 63 6b 65 79 43 01 02 03 67 63 72 65 61 74 65 64 c1 1a 65 53 f1 00",
  };
  const MAX_FILE = 10 * 1024 * 1024;
  const MAX_ROWS = 500;

  let format = $state<Format>("protobuf");
  let encoding = $state<InputEncoding>("auto");
  let text = $state<string>(SAMPLES.protobuf);
  let file = $state.raw<{ name: string; bytes: Uint8Array } | null>(null);
  let fileError = $state<string>("");
  let asJson = $state<boolean>(true);
  let proto = $state<string>("");
  let typeName = $state<string>("");
  let schema = $state.raw<ProtoSchema | null>(null);
  let schemaError = $state<string>("");

  const input = $derived.by((): { bytes: Uint8Array | null; note: string; error: string } => {
    if (file) return { bytes: file.bytes, note: file.name, error: "" };
    if (!text.trim()) return { bytes: null, note: "", error: "" };
    try {
      const { bytes, encoding: found } = parseBytes(text, encoding);
      return { bytes, note: found === "hex" ? "Hex" : "Base64", error: "" };
    } catch (issue) {
      return { bytes: null, note: "", error: errorMessage(issue) };
    }
  });

  const result = $derived.by((): { fields: ProtoField[][]; output: string; framed: boolean; error: string } => {
    const empty = { fields: [], output: "", framed: false, error: "" };
    if (!input.bytes) return empty;
    try {
      if (format !== "protobuf") {
        const values = format === "msgpack" ? decodeMsgpack(input.bytes) : decodeCbor(input.bytes);
        return { ...empty, output: values.map((value) => formatValue(value, asJson)).join("\n") };
      }
      const frames = grpcMessages(input.bytes);
      const messages = frames ?? [input.bytes];
      if (schema && typeName) return { ...empty, framed: !!frames, output: messages.map((message) => schema!.decode(typeName, message)).join("\n") };
      return { ...empty, framed: !!frames, fields: messages.map((message) => (message.length ? decodeProtobuf(message) : [])) };
    } catch (issue) {
      return { ...empty, error: errorMessage(issue) };
    }
  });

  $effect(() => {
    const source = proto.trim();
    if (!source) {
      schema = null;
      schemaError = "";
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { loadProtoSchema } = await import("../../lib/protobuf-schema.ts");
        if (cancelled) return;
        const loaded = loadProtoSchema(source);
        schema = loaded;
        if (!loaded.types.includes(typeName)) typeName = loaded.types[0]!;
        schemaError = "";
      } catch (issue) {
        if (cancelled) return;
        schema = null;
        schemaError = errorMessage(issue);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  });

  async function openFiles([selected]: File[]): Promise<void> {
    fileError = "";
    if (!selected) return;
    if (selected.name.endsWith(".proto")) {
      format = "protobuf";
      proto = await selected.text();
      return;
    }
    if (selected.size > MAX_FILE) {
      fileError = "Files can be up to 10 MB.";
      return;
    }
    file = { name: selected.name, bytes: new Uint8Array(await selected.arrayBuffer()) };
  }

  function chooseFormat(value: Format): void {
    if (text === SAMPLES[format]) text = SAMPLES[value];
    format = value;
  }
</script>

{#snippet fieldList(fields: ProtoField[], depth: number)}
  <ul class="fields" class:nested={depth > 0}>
    {#each fields.slice(0, MAX_ROWS) as field, index (index)}
      <li>
        <div class="field">
          <strong class="wb-mono">{field.number}</strong>
          <span class="wb-small wb-muted" title={`Byte ${field.offset}`}>{field.children ? "message" : field.wire}</span>
          {#each field.children ? [] : field.readings as reading, position (position)}
            <span class="reading" class:main={position === 0}><small class="wb-muted">{reading.label}</small> <code class="wb-mono">{reading.value}</code></span>
          {/each}
        </div>
        {#if field.children}
          <details open={depth < 3}>
            <summary class="wb-small wb-muted">{field.children.length} {field.children.length === 1 ? "field" : "fields"}</summary>
            {@render fieldList(field.children, depth + 1)}
          </details>
        {/if}
      </li>
    {/each}
  </ul>
  {#if fields.length > MAX_ROWS}<p class="wb-small wb-muted">{fields.length - MAX_ROWS} more fields are not shown.</p>{/if}
{/snippet}

<ToolWorkbench>
  <div class="wb-tabs">
    {#each FORMATS as item (item.value)}<button class="wb-plain" aria-pressed={format === item.value} onclick={() => chooseFormat(item.value)}>{item.label}</button>{/each}
  </div>

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <label for="binary-input">Data</label>
      <select bind:value={encoding} aria-label="Input encoding" disabled={!!file}>
        <option value="auto">Detect encoding</option><option value="hex">Hex</option><option value="base64">Base64</option>
      </select>
      <span class="wb-spacer"></span>
      {#if input.bytes}<span class="wb-small wb-muted">{input.note} · {formatBytes(input.bytes.length)}</span>{/if}
      <button onclick={() => { file = null; encoding = "auto"; text = SAMPLES[format]; }}>Sample</button>
      <button onclick={() => { file = null; text = ""; }} disabled={!file && !text}>Clear</button>
    </div>
    {#if file}
      <pre class="wb-padded preview">{toHex(file.bytes.subarray(0, 256), " ")}{file.bytes.length > 256 ? " …" : ""}</pre>
    {:else}
      <textarea id="binary-input" class="wb-code editor" bind:value={text} spellcheck="false" placeholder="Paste hex or Base64"></textarea>
    {/if}
  </section>
  <FileDropZone compact title="Open a binary file" hint="Up to 10 MB. You can also drop a .proto file." onfiles={openFiles} />
  {#if fileError || input.error}<p class="wb-error" role="alert">{fileError || input.error}</p>{/if}

  {#if format === "protobuf"}
    <details class="wb-panel">
      <summary class="wb-padded">Use a .proto schema for field names and types (optional)</summary>
      <label class="visually-hidden" for="proto-input">Proto schema</label>
      <textarea id="proto-input" class="wb-code editor schema" bind:value={proto} spellcheck="false" placeholder={'syntax = "proto3";\nmessage User {\n  int32 id = 1;\n  string name = 2;\n}'}></textarea>
      {#if schemaError}<p class="wb-error message" role="alert">{schemaError}</p>{/if}
    </details>
  {/if}

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>Decoded</span>
      {#if format === "protobuf" && schema}
        <select bind:value={typeName} aria-label="Message type">{#each schema.types as name (name)}<option value={name}>{name}</option>{/each}</select>
      {:else if format !== "protobuf"}
        <label class="wb-check"><input type="checkbox" bind:checked={asJson} /> JSON</label>
      {/if}
      <span class="wb-spacer"></span>
      {#if result.output}<CopyButton text={result.output} />{/if}
    </div>
    <div class="wb-padded">
      {#if result.framed}<p class="wb-small wb-muted">gRPC framing was found and removed.</p>{/if}
      {#if result.error}
        <p class="wb-error" role="alert">{result.error}</p>
      {:else if result.output}
        <pre class="output">{result.output}</pre>
      {:else if result.fields.length}
        {#each result.fields as fields, index (index)}
          {#if result.fields.length > 1}<h2 class="wb-small wb-muted">Message {index + 1}</h2>{/if}
          {@render fieldList(fields, 0)}
        {/each}
      {:else}
        <p class="wb-muted">Paste data or open a file to decode it.</p>
      {/if}
    </div>
  </section>
  {#if format === "protobuf" && !schema}
    <p class="wb-small wb-muted">Protobuf data has field numbers but no names or exact types. Each value is shown in every way it can be read.</p>
  {:else if format !== "protobuf" && asJson}
    <p class="wb-small wb-muted">In JSON, bytes are shown as hex and very large numbers as text. Turn off JSON to see the original types.</p>
  {/if}
</ToolWorkbench>

<style>
  .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  :global(.workbench) .editor { display: block; border: 0; min-height: 8rem; }
  :global(.workbench) .schema { border-top: 1px solid var(--color-border); min-height: 12rem; }
  .preview { margin: 0; max-height: 8rem; overflow: auto; }
  .message { margin: 1rem; }
  .output { margin: 0; max-height: 40rem; overflow: auto; }
  .nested { margin-left: .5rem; padding-left: 1rem; border-left: 2px solid var(--color-border); }
  .field { display: flex; flex-wrap: wrap; align-items: baseline; gap: .3rem .9rem; padding: .35rem 0; }
  .reading { opacity: .7; min-width: 0; }
  .reading.main { opacity: 1; font-weight: 600; }
</style>
