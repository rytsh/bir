<script lang="ts">
  import CopyButton from "../ui/CopyButton.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { checkId, cleanId, generateTestId, ID_KINDS, luhnDigit, type IdKind } from "../../lib/id-checks.ts";

  type Choice = IdKind | "auto";

  const CHOICES: { id: Choice; label: string }[] = [
    { id: "auto", label: "Detect" },
    ...(Object.keys(ID_KINDS) as IdKind[]).map((id) => ({ id, label: ID_KINDS[id].label })),
  ];

  let choice = $state<Choice>("auto");
  let input = $state("");

  const kindOf = (selected: Choice): IdKind | undefined => (selected === "auto" ? undefined : selected);
  const lines = $derived(input.split("\n").map((line) => line.trim()).filter(Boolean));
  const results = $derived(lines.slice(0, 1000).map((line) => checkId(line, kindOf(choice))));
  const single = $derived(results.length === 1 ? results[0] : null);
  const validCount = $derived(results.filter((result) => result.valid).length);
  const digits = $derived(cleanId(input));
  const canAppend = $derived(lines.length === 1 && /^\d+$/.test(digits) && (choice === "auto" || choice === "card" || choice === "imei"));

  function generate(): void {
    const value = generateTestId(kindOf(choice) ?? "card");
    input = input.trim() ? `${input.trimEnd()}\n${value}` : value;
  }
</script>

<ToolWorkbench>
  <div class="wb-tabs" role="group" aria-label="Number type">
    {#each CHOICES as item (item.id)}
      <button class="wb-plain" aria-pressed={choice === item.id} onclick={() => (choice = item.id)}>{item.label}</button>
    {/each}
  </div>

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <label for="id-input">Numbers, one per line</label><span class="wb-spacer"></span>
      <button onclick={() => (input = ID_KINDS[kindOf(choice) ?? "iban"].sample)}>Sample</button>
      <button onclick={generate}>Add test number</button>
      <button onclick={() => (input = digits + luhnDigit(digits))} disabled={!canAppend}>Add Luhn digit</button>
      <button onclick={() => (input = "")} disabled={!input}>Clear</button>
    </div>
    <textarea id="id-input" class="wb-code editor" bind:value={input} spellcheck="false" autocomplete="off" placeholder={choice === "auto" ? "Card number, IBAN, TCKN, VKN, or IMEI" : ID_KINDS[choice].placeholder}></textarea>
  </section>

  <div aria-live="polite">
    {#if single}
      <section class="wb-panel">
        <div class="wb-panel-heading">
          <strong class={single.valid ? "ok" : "bad"}>{ID_KINDS[single.kind].label}: {single.valid ? "valid" : "not valid"}</strong>
          <span class="wb-spacer"></span>
          <CopyButton text={single.cleaned} label="Copy without spaces" />
        </div>
        <div class="wb-padded result">
          {#if single.problem}<p>{single.problem}</p>{/if}
          <dl class="wb-detail-grid">
            <dt>Number</dt><dd class="wb-mono">{single.formatted}</dd>
            {#each single.details as detail (detail.label)}<dt>{detail.label}</dt><dd>{detail.value}</dd>{/each}
            {#if single.corrected}<dt>With correct check digits</dt><dd class="wb-mono">{single.corrected}</dd>{/if}
          </dl>
        </div>
      </section>
    {:else if results.length}
      <section class="wb-panel">
        <div class="wb-panel-heading">{validCount} of {results.length} valid{lines.length > results.length ? `, first ${results.length} lines checked` : ""}</div>
        <div class="wb-scroll"><table>
          <thead><tr><th>Number</th><th>Type</th><th>Result</th></tr></thead>
          <tbody>
            {#each results as result, index (index)}
              <tr><td class="wb-mono">{result.formatted}</td><td>{ID_KINDS[result.kind].label}</td><td class={result.valid ? "ok" : "bad"}>{result.valid ? "Valid" : result.problem}</td></tr>
            {/each}
          </tbody>
        </table></div>
      </section>
    {/if}
  </div>
  <p class="wb-small wb-muted">Only the format and check digits are tested, in your browser. A valid number does not prove that the card, account, person, or company exists. Test numbers are random and only for testing software.</p>
</ToolWorkbench>

<style>
  :global(.workbench) .editor { display: block; border: 0; min-height: 7rem; font-size: 1rem; }
  .result { display: flex; flex-direction: column; gap: .75rem; }
  .result p { margin: 0; }
  .ok { color: #16a34a; } .bad { color: #dc2626; }
</style>
