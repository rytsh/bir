<script lang="ts">
  import { ExternalLink, Send } from "@lucide/svelte";
  import CopyButton from "../ui/CopyButton.svelte";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { buildRequest, exampleFromSchema, flattenSchema, HTTP_CLIENT_REQUEST_KEY, isDict, parseOpenApi, refName, schemaLimits, schemaType, type ApiDocument, type MediaBody, type Operation } from "../../lib/openapi.ts";
  import { errorMessage } from "../../lib/workbench.ts";

  const SAMPLE_URL = "https://petstore3.swagger.io/api/v3/openapi.json";
  const CLIENT_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
  const MAX_DEPTH = 6;

  let url = $state<string>("");
  let pasted = $state<string>("");
  let document = $state.raw<ApiDocument | null>(null);
  let view = $state<"operations" | "schemas">("operations");
  let query = $state<string>("");
  let selectedId = $state<string>("");
  let selectedSchema = $state<string>("");
  let server = $state<string>("");
  let loading = $state<boolean>(false);
  let error = $state<string>("");

  const filtered = $derived.by(() => {
    if (!document) return [];
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return document.operations.filter((operation) => {
      const text = `${operation.method} ${operation.path} ${operation.summary} ${operation.tag}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  });
  const groups = $derived.by(() => {
    const map = new Map<string, Operation[]>();
    for (const operation of filtered) map.set(operation.tag, [...(map.get(operation.tag) ?? []), operation]);
    return [...map];
  });
  const schemas = $derived((document?.schemas ?? []).filter(([name]) => name.toLowerCase().includes(query.trim().toLowerCase())));
  const operation = $derived(document?.operations.find((item) => item.id === selectedId));
  const servers = $derived(operation?.servers ?? []);
  const activeServer = $derived(servers.includes(server) ? server : (servers[0] ?? ""));
  const request = $derived(document && operation ? buildRequest(document, operation, activeServer) : null);

  function load(source: string, sourceUrl?: string): void {
    try {
      const parsed = parseOpenApi(source, sourceUrl);
      document = parsed;
      selectedId = parsed.operations[0]?.id ?? "";
      selectedSchema = parsed.schemas[0]?.[0] ?? "";
      view = parsed.operations.length ? "operations" : "schemas";
      query = "";
      error = "";
    } catch (issue) {
      error = errorMessage(issue);
    }
  }

  async function loadUrl(address: string): Promise<void> {
    if (!URL.canParse(address)) {
      error = "Enter a full URL that starts with https://.";
      return;
    }
    loading = true;
    error = "";
    try {
      const response = await fetch(address);
      if (!response.ok) throw new Error(`The server answered with status ${response.status}.`);
      load(await response.text(), address);
    } catch (issue) {
      error = issue instanceof TypeError ? "The document could not be loaded. The server may not allow requests from other sites (CORS). Download the file and open it here instead." : errorMessage(issue);
    } finally {
      loading = false;
    }
  }

  function handOff(event: MouseEvent): void {
    if (!request) return;
    try {
      sessionStorage.setItem(HTTP_CLIENT_REQUEST_KEY, JSON.stringify(request));
    } catch {
      event.preventDefault();
      error = "The request could not be passed on because browser storage is blocked.";
    }
  }

  const example = (body: MediaBody, forRequest: boolean): string => {
    const value = body.example ?? exampleFromSchema(document!.raw, body.schema, forRequest);
    return value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value, null, 2);
  };
</script>

{#snippet schemaTree(value: unknown, depth: number, stack: string[])}
  {@const root = document!.raw}
  {@const schema = flattenSchema(root, value)}
  {@const target = schema.items && !schema.properties ? schema.items : schema.additionalProperties && !schema.properties ? schema.additionalProperties : value}
  {@const flat = target === value ? schema : flattenSchema(root, target)}
  {@const variants = (Array.isArray(flat.oneOf) ? flat.oneOf : Array.isArray(flat.anyOf) ? flat.anyOf : []) as unknown[]}
  {#if isDict(flat.properties)}
    {@const required = Array.isArray(flat.required) ? flat.required : []}
    <ul class="tree" class:nested={depth > 0}>
      {#each Object.entries(flat.properties) as [name, property] (name)}
        {@const item = flattenSchema(root, property)}
        {@const child = (item.items ?? property) as unknown}
        {@const childFlat = flattenSchema(root, child)}
        {@const childName = refName(child)}
        <li>
          <div>
            <code class="wb-mono"><strong>{name}</strong></code>{#if required.includes(name)}<span class="required" title="Required">*</span>{/if}
            <span class="wb-small wb-muted wb-mono">{schemaType(root, property)}</span>
            {#if schemaLimits(item)}<span class="wb-small wb-muted">{schemaLimits(item)}</span>{/if}
          </div>
          {#if item.description}<p class="wb-small wb-muted description">{item.description}</p>{/if}
          {#if Array.isArray(item.enum)}<p class="wb-small wb-mono">{item.enum.map((entry) => JSON.stringify(entry)).join(" | ")}</p>{/if}
          {#if (childFlat.properties || childFlat.oneOf || childFlat.anyOf || childFlat.additionalProperties) && depth < MAX_DEPTH && !(childName && stack.includes(childName))}
            <details><summary class="wb-small wb-muted">Show fields</summary>{@render schemaTree(child, depth + 1, childName ? [...stack, childName] : stack)}</details>
          {/if}
        </li>
      {/each}
    </ul>
  {:else if variants.length && depth < MAX_DEPTH}
    {#each variants as variant, index (index)}
      {@const name = refName(variant)}
      <div class="variant"><p class="wb-small wb-muted">Option {index + 1}: {schemaType(root, variant)}</p>{#if !(name && stack.includes(name))}{@render schemaTree(variant, depth + 1, name ? [...stack, name] : stack)}{/if}</div>
    {/each}
  {:else}
    <p class="wb-small wb-mono">{schemaType(root, value)} {schemaLimits(schema)}</p>
    {#if Array.isArray(schema.enum)}<p class="wb-small wb-mono">{schema.enum.map((entry) => JSON.stringify(entry)).join(" | ")}</p>{/if}
  {/if}
{/snippet}

{#snippet mediaBody(body: MediaBody, forRequest: boolean)}
  {@const text = example(body, forRequest)}
  <div class="body">
    <p class="wb-small"><code class="wb-mono">{body.type}</code>{#if body.schema !== undefined}<span class="wb-muted wb-mono"> · {schemaType(document!.raw, body.schema)}</span>{/if}</p>
    {#if body.schema !== undefined}{@render schemaTree(body.schema, 0, refName(body.schema) ? [refName(body.schema)] : [])}{/if}
    {#if text}<details><summary class="wb-small wb-muted">Example</summary><pre class="example">{text}</pre></details>{/if}
  </div>
{/snippet}

<ToolWorkbench>
  <form class="wb-toolbar" onsubmit={(event) => { event.preventDefault(); void loadUrl(url.trim()); }}>
    <input class="grow" type="url" bind:value={url} placeholder="https://example.com/openapi.json" aria-label="URL of the OpenAPI document" />
    <button class="primary" type="submit" disabled={loading || !url.trim()}>{loading ? "Loading…" : "Load URL"}</button>
    <button type="button" disabled={loading} onclick={() => { url = SAMPLE_URL; void loadUrl(url); }}>Sample</button>
    {#if document}<button type="button" onclick={() => { document = null; pasted = ""; }}>Close</button>{/if}
  </form>
  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}

  {#if !document}
    <FileDropZone title="Open an OpenAPI or Swagger file" hint="JSON or YAML, versions 2.0, 3.0, and 3.1. Files stay on your device." accept=".json,.yaml,.yml" onfiles={async ([file]) => file && load(await file.text())} />
    <section class="wb-panel">
      <div class="wb-panel-heading"><label for="openapi-input">Or paste the document</label><span class="wb-spacer"></span><button class="primary" disabled={!pasted.trim()} onclick={() => load(pasted)}>Open</button></div>
      <textarea id="openapi-input" class="wb-code paste" bind:value={pasted} spellcheck="false" placeholder="openapi: 3.1.0"></textarea>
    </section>
  {:else}
    <section class="wb-panel wb-padded">
      <h2 class="title">{document.title} <span class="wb-muted">{document.version}</span></h2>
      <p class="wb-small wb-muted">{document.specVersion} · {document.operations.length} endpoints · {document.schemas.length} schemas</p>
      {#if document.description}<details><summary class="wb-small wb-muted">Description</summary><p class="description">{document.description}</p></details>{/if}
      {#if document.security.length}
        <details><summary class="wb-small wb-muted">Authentication</summary><ul class="wb-small">{#each document.security as scheme (scheme.name)}<li><strong>{scheme.name}</strong>: {scheme.type} {scheme.detail} {scheme.description}</li>{/each}</ul></details>
      {/if}
    </section>
    <div class="wb-split">
      <section class="wb-panel">
        <div class="wb-panel-heading">
          <button aria-pressed={view === "operations"} onclick={() => (view = "operations")}>Endpoints</button>
          <button aria-pressed={view === "schemas"} onclick={() => (view = "schemas")}>Schemas</button>
          <input class="grow" type="search" bind:value={query} placeholder="Filter" aria-label="Filter the list" />
        </div>
        <div class="list">
          {#if view === "operations"}
            {#each groups as [tag, operations] (tag)}
              <h3 class="wb-small wb-muted">{tag}</h3>
              {#each operations as item (item.id)}
                <button class="wb-plain entry" class:selected={item.id === selectedId} aria-current={item.id === selectedId} onclick={() => (selectedId = item.id)}>
                  <span class="method {item.method.toLowerCase()}">{item.method}</span>
                  <span class="wb-mono" class:deprecated={item.deprecated}>{item.path}</span>
                </button>
              {/each}
            {:else}<p class="wb-padded wb-muted">No endpoints match.</p>{/each}
          {:else}
            {#each schemas as [name] (name)}
              <button class="wb-plain entry" class:selected={name === selectedSchema} aria-current={name === selectedSchema} onclick={() => (selectedSchema = name)}><span class="wb-mono">{name}</span></button>
            {:else}<p class="wb-padded wb-muted">No schemas match.</p>{/each}
          {/if}
        </div>
      </section>

      <section class="wb-panel wb-padded detail">
        {#if view === "schemas"}
          {@const schema = document.schemas.find(([name]) => name === selectedSchema)?.[1]}
          {#if schema !== undefined}
            <h2 class="title wb-mono">{selectedSchema}</h2>
            {#if isDict(schema) && schema.description}<p class="description wb-muted">{schema.description}</p>{/if}
            {@render schemaTree(schema, 0, [selectedSchema])}
            <details><summary class="wb-small wb-muted">Example</summary><pre class="example">{JSON.stringify(exampleFromSchema(document.raw, schema, false), null, 2) ?? ""}</pre></details>
          {/if}
        {:else if operation && request}
          <div>
            <h2 class="title"><span class="method {operation.method.toLowerCase()}">{operation.method}</span> <span class="wb-mono">{operation.path}</span></h2>
            {#if operation.deprecated}<p class="wb-small required">Deprecated</p>{/if}
            {#if operation.summary}<p>{operation.summary}</p>{/if}
            {#if operation.description && operation.description !== operation.summary}<p class="description wb-muted">{operation.description}</p>{/if}
          </div>
          <div class="wb-toolbar">
            {#if servers.length > 1}<select value={activeServer} onchange={(event) => (server = event.currentTarget.value)} aria-label="Server">{#each servers as item, index (index)}<option value={item}>{item}</option>{/each}</select>{/if}
            {#if CLIENT_METHODS.includes(operation.method)}<a class="wb-button primary" href="/network/http-client/" onclick={handOff}><Send size={14} /> Open in HTTP Client</a>{/if}
            <CopyButton text={request.url} label="Copy URL" />
          </div>
          {#if !/^https?:/.test(request.url)}<p class="wb-small wb-muted">The document has no full server address. Add it in the HTTP Client.</p>{/if}
          {#if operation.security.length}<p class="wb-small wb-muted">Authentication: {operation.security.map((names) => names.join(" + ") || "none").join(" or ")}</p>{/if}

          {#if operation.parameters.length}
            <div>
              <h3>Parameters</h3>
              <div class="wb-scroll"><table>
                <thead><tr><th>Name</th><th>In</th><th>Type</th><th>Description</th></tr></thead>
                <tbody>{#each operation.parameters as parameter (`${parameter.in}:${parameter.name}`)}
                  {@const schema = flattenSchema(document.raw, parameter.schema)}
                  <tr>
                    <td class="wb-mono" class:deprecated={parameter.deprecated}>{parameter.name}{#if parameter.required}<span class="required" title="Required">*</span>{/if}</td><td>{parameter.in}</td>
                    <td class="wb-mono wb-small">{schemaType(document.raw, parameter.schema)} {schemaLimits(schema)}{#if Array.isArray(schema.enum)}<br />{schema.enum.join(" | ")}{/if}</td><td class="description">{parameter.description}</td>
                  </tr>
                {/each}</tbody>
              </table></div>
            </div>
          {/if}
          {#if operation.requestBodies.length}
            <div><h3>Request body{#if operation.bodyRequired}<span class="required" title="Required">*</span>{/if}</h3>{#each operation.requestBodies as body (body.type)}{@render mediaBody(body, true)}{/each}</div>
          {/if}
          <div>
            <h3>Responses</h3>
            {#each operation.responses as response (response.status)}
              <details class="response" open={response.status.startsWith("2")}>
                <summary><strong class="wb-mono">{response.status}</strong> {response.description}</summary>
                {#each response.bodies as body (body.type)}{@render mediaBody(body, false)}{:else}<p class="wb-small wb-muted">No body</p>{/each}
              </details>
            {/each}
          </div>
        {/if}
      </section>
    </div>
  {/if}
  <p class="wb-small wb-muted"><ExternalLink size={12} class="inline" /> Loading a URL contacts that server directly from your browser. Files and pasted text are not sent anywhere.</p>
</ToolWorkbench>

<style>
  .grow { flex: 1; min-width: 8rem !important; }
  :global(.workbench) .paste { display: block; border: 0; min-height: 12rem; }
  .title { font-size: 1.15rem; font-weight: 600; overflow-wrap: anywhere; }
  h3 { font-weight: 600; margin-bottom: .4rem; }
  .list { max-height: 45rem; overflow: auto; }
  .list h3 { padding: .7rem 1rem .3rem; margin: 0; }
  .entry { display: flex; align-items: baseline; gap: .6rem; width: 100%; padding: .4rem 1rem; text-align: left; font-size: .8rem; cursor: pointer; }
  .entry:hover, .entry.selected { background: var(--color-bg); }
  .entry.selected { box-shadow: inset 3px 0 0 var(--color-accent); }
  .method { flex: none; min-width: 3.4rem; font: 700 .7rem var(--font-mono); color: var(--color-text-muted); }
  .get { color: #2563eb; } .post { color: #16a34a; } .put, .patch { color: #ca8a04; } .delete { color: #dc2626; }
  .deprecated { text-decoration: line-through; opacity: .7; }
  .detail { display: flex; flex-direction: column; gap: 1.2rem; }
  .description { white-space: pre-line; overflow-wrap: anywhere; line-height: 1.6; }
  .required { color: #dc2626; }
  .tree > li { padding: .35rem 0; }
  .nested, .variant { margin: .3rem 0 0 .4rem; padding-left: .9rem; border-left: 2px solid var(--color-border); }
  .body { padding: .5rem 0; }
  .example { padding: .7rem; margin-top: .4rem; background: var(--color-bg); max-height: 24rem; overflow: auto; }
  .response { padding: .5rem 0; border-top: 1px solid var(--color-border); }
</style>
