<script lang="ts">
  import CopyButton from "../ui/CopyButton.svelte";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { decodeAsn1File, decodeAsn1Text, formatAsn1, type Asn1Document, type Asn1Node } from "../../lib/asn1.ts";
  import { toHex } from "../../lib/binary-decode.ts";
  import { errorMessage } from "../../lib/workbench.ts";

  const SAMPLE = `-----BEGIN PUBLIC KEY-----
MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEyrOcVUIOt13Z3CbNnk07zy3wNxis
te1l1/a5jUihXQ0AGW1XiS1xfYcRPAp1yq5/dW9XC1wDPnC8Wub/MG7xaw==
-----END PUBLIC KEY-----`;
  const PREVIEW_BYTES = 512;
  const PREVIEW_TEXT = 300;

  interface Selection {
    document: number;
    node: Asn1Node;
  }

  let input = $state("");
  let file = $state.raw<{ name: string; documents: Asn1Document[] } | null>(null);
  let fileError = $state("");
  let selection = $state.raw<Selection | null>(null);

  const result = $derived.by((): { documents: Asn1Document[]; error: string } => {
    if (file) return { documents: file.documents, error: "" };
    if (!input.trim()) return { documents: [], error: fileError };
    try {
      return { documents: decodeAsn1Text(input), error: "" };
    } catch (issue) {
      return { documents: [], error: errorMessage(issue) };
    }
  });
  const selected = $derived(selection && result.documents[selection.document] ? selection : null);
  const selectedHex = $derived.by((): string => {
    if (!selected) return "";
    const { node } = selected;
    return toHex(result.documents[selected.document].bytes.subarray(node.offset, node.offset + node.size), " ");
  });

  $effect(() => {
    void result;
    selection = null;
  });

  async function open([chosen]: File[]): Promise<void> {
    if (!chosen) return;
    input = "";
    file = null;
    fileError = "";
    try {
      file = { name: chosen.name, documents: decodeAsn1File(new Uint8Array(await chosen.arrayBuffer())) };
    } catch (issue) {
      fileError = `${chosen.name}: ${errorMessage(issue)}`;
    }
  }

  function edit(): void {
    file = null;
    fileError = "";
  }

  const shorten = (value: string): string => (value.length > PREVIEW_TEXT ? `${value.slice(0, PREVIEW_TEXT)}…` : value);
</script>

{#snippet label(node: Asn1Node, document: number)}
  <button class="wb-plain node" aria-pressed={selected?.node === node} onclick={(event) => { event.preventDefault(); selection = { document, node }; }}>
    <span class="name">{node.name}</span>
    {#if node.children.length}<span class="wb-muted">{node.encapsulated ? "contains" : `${node.children.length} ${node.children.length === 1 ? "item" : "items"}`}</span>
    {:else if node.value}<span class="value">{shorten(node.value)}</span>{/if}
    {#if node.note}<span class="note">{node.note}</span>{/if}
  </button>
{/snippet}

{#snippet tree(nodes: Asn1Node[], document: number, depth: number)}
  <ul>
    {#each nodes as node (node.offset)}
      <li>
        {#if node.children.length}
          <details open={depth < 6}>
            <summary>{@render label(node, document)}</summary>
            {@render tree(node.children, document, depth + 1)}
          </details>
        {:else}<div class="leaf">{@render label(node, document)}</div>{/if}
      </li>
    {/each}
  </ul>
{/snippet}

<ToolWorkbench>
  <section class="wb-panel">
    <div class="wb-panel-heading">
      <label for="asn1-input">PEM, Base64, or hex</label><span class="wb-spacer"></span>
      <button onclick={() => { edit(); input = SAMPLE; }}>Sample</button>
      <button onclick={() => { edit(); input = ""; }} disabled={!input && !file && !fileError}>Clear</button>
    </div>
    <textarea id="asn1-input" class="wb-code editor" bind:value={input} oninput={edit} spellcheck="false" placeholder="-----BEGIN …"></textarea>
  </section>
  <FileDropZone compact title={file ? file.name : "Or open a file"} hint="DER, BER, or PEM: certificates, keys, CSR, CRL, PKCS#7, PKCS#12. Files stay on your device." onfiles={open} />
  {#if result.error}<p class="wb-error" role="alert">{result.error}</p>{/if}

  {#if result.documents.length}
    <div class="layout">
      <div class="documents">
        {#each result.documents as document, index (index)}
          <section class="wb-panel">
            <div class="wb-panel-heading">{document.label || "Structure"}<span class="wb-small wb-muted">{document.bytes.length} bytes</span><span class="wb-spacer"></span><CopyButton text={formatAsn1(document.nodes)} label="Copy as text" /></div>
            <div class="wb-padded wb-scroll tree">{@render tree(document.nodes, index, 0)}</div>
          </section>
        {/each}
      </div>
      <section class="wb-panel details-panel" aria-live="polite">
        <div class="wb-panel-heading">Selected element<span class="wb-spacer"></span>{#if selected}<CopyButton text={selectedHex} label="Copy hex" />{/if}</div>
        <div class="wb-padded">
          {#if selected}
            <dl class="wb-detail-grid">
              <dt>Type</dt><dd>{selected.node.name}</dd>
              <dt>Offset</dt><dd>{selected.node.offset} (0x{selected.node.offset.toString(16)})</dd>
              <dt>Header</dt><dd>{selected.node.headerLength} bytes</dd>
              <dt>Content</dt><dd>{selected.node.length} bytes{selected.node.indefinite ? ", indefinite length" : ""}</dd>
              {#if selected.node.note}<dt>Meaning</dt><dd>{selected.node.note}</dd>{/if}
              {#if selected.node.value}<dt>Value</dt><dd class="wb-mono long">{selected.node.value}</dd>{/if}
              <dt>Bytes</dt><dd class="wb-mono long">{selectedHex.slice(0, PREVIEW_BYTES * 3)}{selectedHex.length > PREVIEW_BYTES * 3 ? "…" : ""}</dd>
            </dl>
          {:else}<p class="wb-muted">Select an element to see its position and bytes.</p>{/if}
        </div>
      </section>
    </div>
  {/if}
  <p class="wb-small wb-muted">Everything is decoded in your browser. For a readable summary of a certificate, use the <a class="underline" href="/network/x509/">X.509 Decoder</a>.</p>
</ToolWorkbench>

<style>
  :global(.workbench) .editor { display: block; border: 0; min-height: 9rem; }
  .layout { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); gap: 1rem; align-items: start; }
  .documents { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
  .details-panel { position: sticky; top: 0; }
  .tree ul { margin: 0; padding: 0; list-style: none; }
  .tree ul ul { margin-left: .45rem; padding-left: .9rem; border-left: 1px solid var(--color-border); }
  .leaf { padding-left: 1rem; }
  .node { display: inline-flex; flex-wrap: wrap; gap: .15rem .6rem; max-width: calc(100% - 1.2rem); padding: .15rem .35rem; border: 0; background: none; color: inherit; font: .8rem/1.6 var(--font-mono); text-align: left; cursor: pointer; vertical-align: top; }
  .node:hover, .node[aria-pressed="true"] { background: var(--color-border); }
  .name { font-weight: 600; }
  .value { overflow-wrap: anywhere; min-width: 0; }
  .note { color: #16a34a; }
  .long { max-height: 16rem; overflow: auto; }
  @media (max-width: 900px) { .layout { grid-template-columns: minmax(0, 1fr); } .details-panel { position: static; } }
</style>
