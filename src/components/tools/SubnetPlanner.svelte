<script lang="ts">
  import CopyButton from "../ui/CopyButton.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { aggregateCidrs, allocateVlsm, bitsOf, cidrSize, formatCidr, formatIp, lastAddress, networkOf, parseCidr, splitCidr, usableHosts, type VlsmRequest } from "../../lib/subnet.ts";
  import { errorMessage } from "../../lib/workbench.ts";

  let { mode }: { mode: "split" | "merge" } = $props();

  let network = $state<string>("10.0.0.0/22");
  let method = $state<"equal" | "hosts">("equal");
  let prefix = $state<number>(24);
  let requests = $state<string>("Office: 200\nServers: 50\nPrinters: 20\nLink: 2");
  let list = $state<string>("10.0.0.0/24\n10.0.1.0/24\n10.0.2.0/23\n192.168.1.7");

  interface Row {
    name: string;
    cidr: string;
    range: string;
    usable: string;
  }

  const parseRequests = (text: string): VlsmRequest[] =>
    text.split("\n").filter((line) => line.trim()).map((line, index) => {
      const match = /^(?:(.*?)\s*[:=,]\s*)?(\d+)$/.exec(line.trim());
      if (!match) throw new Error(`Line ${index + 1} must look like "Office: 200"`);
      return { name: match[1] || `Subnet ${index + 1}`, hosts: Number(match[2]) };
    });

  const result = $derived.by((): { rows: Row[]; note: string; error: string } => {
    const toRow = (cidr: ReturnType<typeof parseCidr>, name = ""): Row => ({
      name,
      cidr: formatCidr(cidr),
      range: `${formatIp(cidr)} – ${formatIp(lastAddress(cidr))}`,
      usable: usableHosts(cidr).toLocaleString("en"),
    });
    try {
      if (mode === "merge") {
        const cidrs = list.split(/[\s,;]+/).filter(Boolean).map(parseCidr);
        const merged = aggregateCidrs(cidrs);
        return { rows: merged.map((cidr) => toRow(cidr)), note: `${cidrs.length} ranges became ${merged.length}.`, error: "" };
      }
      if (!network.trim()) return { rows: [], note: "", error: "" };
      const cidr = parseCidr(network);
      if (method === "hosts") {
        const blocks = allocateVlsm(cidr, parseRequests(requests));
        const used = blocks.reduce((sum, block) => sum + cidrSize(block.cidr), 0n);
        return { rows: blocks.map((block) => toRow(block.cidr, `${block.name} (${block.hosts})`)), note: `${(cidrSize(networkOf(cidr)) - used).toLocaleString("en")} addresses are left.`, error: "" };
      }
      const { total, subnets } = splitCidr(cidr, prefix);
      return { rows: subnets.map((subnet) => toRow(subnet)), note: total > BigInt(subnets.length) ? `Showing the first ${subnets.length} of ${total.toLocaleString("en")} subnets.` : `${total} subnets.`, error: "" };
    } catch (issue) {
      return { rows: [], note: "", error: errorMessage(issue) };
    }
  });
  const maxPrefix = $derived.by(() => {
    try {
      return bitsOf(parseCidr(network).version);
    } catch {
      return 128;
    }
  });
</script>

<ToolWorkbench>
  {#if mode === "merge"}
    <label class="wb-field">Addresses and ranges<textarea class="wb-mono" rows="8" bind:value={list} spellcheck="false"></textarea></label>
  {:else}
    <div class="fields">
      <label class="wb-field">Network<input class="wb-mono" bind:value={network} spellcheck="false" /></label>
      <label class="wb-field">Split by<select bind:value={method}><option value="equal">Equal size</option><option value="hosts">Hosts needed</option></select></label>
      {#if method === "equal"}<label class="wb-field">New prefix<input type="number" min="0" max={maxPrefix} bind:value={prefix} /></label>{/if}
    </div>
    {#if method === "hosts"}<label class="wb-field">Subnets, one per line<textarea class="wb-mono" rows="5" bind:value={requests} spellcheck="false"></textarea></label>{/if}
  {/if}
  {#if result.error}<p class="wb-error" role="alert">{result.error}</p>{/if}
  {#if result.rows.length}
    <section class="wb-panel">
      <div class="wb-panel-heading">{result.note}<span class="wb-spacer"></span><CopyButton text={result.rows.map((row) => row.cidr).join("\n")} label="Copy ranges" /></div>
      <div class="wb-scroll"><table>
        <thead><tr>{#if result.rows[0].name}<th>Name</th>{/if}<th>CIDR</th><th>Range</th><th>Usable</th></tr></thead>
        <tbody>{#each result.rows as row, index (index)}<tr>{#if row.name}<td>{row.name}</td>{/if}<td class="wb-mono">{row.cidr}</td><td class="wb-mono">{row.range}</td><td>{row.usable}</td></tr>{/each}</tbody>
      </table></div>
    </section>
  {/if}
</ToolWorkbench>

<style>
  .fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr)); gap: 1rem; }
</style>
