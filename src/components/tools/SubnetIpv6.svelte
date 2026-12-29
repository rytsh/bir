<script lang="ts">
  import CopyButton from "../ui/CopyButton.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { cidrSize, expandIpv6, formatCidr, formatIp, ipv6Type, lastAddress, networkOf, parseCidr, reverseZone } from "../../lib/subnet.ts";
  import { errorMessage } from "../../lib/workbench.ts";

  let input = $state<string>("2001:db8:acad::1/64");

  const result = $derived.by((): { rows: [string, string][]; error: string } => {
    if (!input.trim()) return { rows: [], error: "" };
    try {
      const cidr = parseCidr(input);
      if (cidr.version !== 6) throw new Error("This is an IPv4 address. Use the IPv4 tab.");
      const network = networkOf(cidr);
      const last = lastAddress(cidr);
      const size = cidrSize(cidr);
      return {
        error: "",
        rows: [
          ["Network", formatCidr(network)],
          ["First address", formatIp(network)],
          ["Last address", formatIp(last)],
          ["Addresses", cidr.prefix < 88 ? `2^${128 - cidr.prefix} (about ${Number(size).toExponential(2)})` : size.toLocaleString("en")],
          ...(cidr.prefix < 64 ? [["/64 networks", (1n << BigInt(64 - cidr.prefix)).toLocaleString("en")] as [string, string]] : []),
          ["Type", ipv6Type(cidr.value)],
          ["Short form", formatIp(cidr)],
          ["Full form", expandIpv6(cidr.value)],
          ["Reverse DNS name", reverseZone(cidr)],
        ],
      };
    } catch (issue) {
      return { rows: [], error: errorMessage(issue) };
    }
  });
</script>

<ToolWorkbench>
  <label class="wb-field">IPv6 address or CIDR<input class="wb-mono" bind:value={input} spellcheck="false" placeholder="2001:db8::/48" /></label>
  {#if result.error}<p class="wb-error" role="alert">{result.error}</p>{/if}
  {#if result.rows.length}
    <section class="wb-panel wb-scroll">
      <table><tbody>
        {#each result.rows as [label, value] (label)}<tr><td>{label}</td><td class="wb-mono value">{value}</td><td class="copy"><CopyButton text={value} /></td></tr>{/each}
      </tbody></table>
    </section>
  {/if}
</ToolWorkbench>

<style>
  .value { overflow-wrap: anywhere; }
  .copy { text-align: right; }
</style>
