<script lang="ts">
  import { Download } from "@lucide/svelte";
  import CopyButton from "../ui/CopyButton.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { CALENDAR_PRESETS, checkUnit, defaultService, generateUnits, installCommands, type ServiceSettings } from "../../lib/systemd.ts";
  import { downloadBlob } from "../../lib/workbench.ts";

  const SAMPLE = `[Unit]
Description=My API
After=network-online.target

[Service]
ExecStart=node server.js | tee /var/log/api.log
Restart=allways
RestartSec=5s
MemoryLimit=512M
WantedBy=multi-user.target
`;

  let mode = $state<"create" | "check">("create");
  let settings = $state<ServiceSettings>(defaultService());
  let source = $state<string>(SAMPLE);

  const files = $derived(generateUnits(settings));
  const commands = $derived(installCommands(settings));
  const issues = $derived(mode === "check" ? checkUnit(source) : files.flatMap((file) => checkUnit(file.content).map((issue) => ({ ...issue, message: `${file.name}: ${issue.message}` }))));
</script>

<ToolWorkbench>
  <div class="wb-tabs">
    <button class="wb-plain" aria-pressed={mode === "create"} onclick={() => (mode = "create")}>Create a unit</button>
    <button class="wb-plain" aria-pressed={mode === "check"} onclick={() => (mode = "check")}>Check a unit file</button>
  </div>

  {#if mode === "create"}
    <div class="columns">
      <section class="wb-panel wb-padded form">
        <div class="pair">
          <label class="wb-field">Name<input bind:value={settings.name} spellcheck="false" /></label>
          <label class="wb-field">Description<input bind:value={settings.description} /></label>
        </div>
        <label class="wb-field">Command (full path)<input class="wb-mono" bind:value={settings.execStart} spellcheck="false" /></label>
        <div class="wb-toolbar">
          <label class="wb-check"><input type="checkbox" bind:checked={settings.timer} /> Run on a schedule (timer)</label>
          <label class="wb-check"><input type="checkbox" bind:checked={settings.userUnit} /> User service, without root</label>
        </div>
        {#if settings.timer}
          <fieldset>
            <legend>Schedule</legend>
            <label class="wb-field">Type
              <select bind:value={settings.schedule}><option value="calendar">At set times</option><option value="interval">Repeat after an interval</option></select>
            </label>
            {#if settings.schedule === "calendar"}
              <div class="pair">
                <label class="wb-field">Preset
                  <select value={CALENDAR_PRESETS.some((preset) => preset.value === settings.onCalendar) ? settings.onCalendar : ""} onchange={(event) => { if (event.currentTarget.value) settings.onCalendar = event.currentTarget.value; }}>
                    <option value="">Custom</option>{#each CALENDAR_PRESETS as preset (preset.value)}<option value={preset.value}>{preset.label}</option>{/each}
                  </select>
                </label>
                <label class="wb-field">OnCalendar<input class="wb-mono" bind:value={settings.onCalendar} spellcheck="false" /></label>
              </div>
              <label class="wb-check"><input type="checkbox" bind:checked={settings.persistent} /> Run missed jobs after the computer was off</label>
            {:else}
              <div class="pair">
                <label class="wb-field">First run after boot<input bind:value={settings.onBootSec} /></label>
                <label class="wb-field">Then every<input bind:value={settings.onUnitActiveSec} /></label>
              </div>
            {/if}
            <label class="wb-field">Random delay (optional)<input bind:value={settings.randomizedDelay} placeholder="5min" /></label>
          </fieldset>
        {:else}
          <div class="pair">
            <label class="wb-field">Type
              <select bind:value={settings.type}>
                <option value="exec">exec: normal program</option><option value="simple">simple: do not wait for start</option><option value="notify">notify: program reports when ready</option><option value="oneshot">oneshot: runs once and ends</option><option value="forking">forking: goes to the background</option>
              </select>
            </label>
            <label class="wb-field">Restart
              <select bind:value={settings.restart}><option value="on-failure">On failure</option><option value="always">Always</option><option value="on-abnormal">On crash or timeout</option><option value="no">Never</option></select>
            </label>
          </div>
        {/if}
        <div class="pair">
          {#if !settings.userUnit}<label class="wb-field">User<input bind:value={settings.user} spellcheck="false" placeholder="root" /></label>{/if}
          <label class="wb-field">Working directory<input class="wb-mono" bind:value={settings.workingDirectory} spellcheck="false" placeholder="/opt/myapp" /></label>
        </div>
        <label class="wb-field">Environment variables, one per line<textarea class="wb-mono" rows="3" bind:value={settings.environment} spellcheck="false"></textarea></label>
        <details>
          <summary>More options</summary>
          <div class="form more">
            <div class="pair">
              <label class="wb-field">Environment file<input class="wb-mono" bind:value={settings.environmentFile} spellcheck="false" placeholder="/etc/myapp.env" /></label>
              <label class="wb-field">Restart delay<input bind:value={settings.restartSec} /></label>
              <label class="wb-field">Group<input bind:value={settings.group} spellcheck="false" /></label>
              <label class="wb-field">Reload command<input class="wb-mono" bind:value={settings.execReload} spellcheck="false" placeholder="/bin/kill -HUP $MAINPID" /></label>
              <label class="wb-field">Start after<input class="wb-mono" bind:value={settings.after} spellcheck="false" placeholder="redis.service" /></label>
              <label class="wb-field">Requires<input class="wb-mono" bind:value={settings.requires} spellcheck="false" placeholder="postgresql.service" /></label>
              <label class="wb-field">Memory limit<input bind:value={settings.memoryMax} placeholder="512M" /></label>
              <label class="wb-field">CPU limit<input bind:value={settings.cpuQuota} placeholder="50%" /></label>
              <label class="wb-field">Process limit<input bind:value={settings.tasksMax} placeholder="100" /></label>
            </div>
            <label class="wb-field">Commands before start, one per line<textarea class="wb-mono" rows="2" bind:value={settings.execStartPre} spellcheck="false"></textarea></label>
          </div>
        </details>
        {#if !settings.userUnit}<label class="wb-check"><input type="checkbox" bind:checked={settings.waitForNetwork} /> Wait for the network</label>{/if}
        <label class="wb-check"><input type="checkbox" bind:checked={settings.hardening} /> Limit what the service can access</label>
        {#if settings.hardening}
          <label class="wb-field">Folders it may write to<input class="wb-mono" bind:value={settings.writablePaths} spellcheck="false" placeholder="/var/lib/myapp" /></label>
          <p class="wb-small wb-muted">With this option on, the rest of the file system is read-only for the service.</p>
        {/if}
      </section>
      <div class="output">
        {#each files as file (file.name)}
          <section class="wb-panel">
            <div class="wb-panel-heading"><span class="wb-mono">{file.name}</span><span class="wb-spacer"></span><CopyButton text={file.content} /><button onclick={() => downloadBlob(file.content, file.name, "text/plain")}><Download size={14} /> Download</button></div>
            <pre class="wb-padded">{file.content}</pre>
          </section>
        {/each}
        <section class="wb-panel">
          <div class="wb-panel-heading"><span>Install</span><span class="wb-spacer"></span><CopyButton text={commands} /></div>
          <pre class="wb-padded">{commands}</pre>
        </section>
      </div>
    </div>
  {:else}
    <section class="wb-panel">
      <div class="wb-panel-heading"><label for="unit-input">Unit file</label><span class="wb-spacer"></span><button onclick={() => (source = "")} disabled={!source}>Clear</button></div>
      <textarea id="unit-input" class="wb-code editor" bind:value={source} spellcheck="false" placeholder="[Unit]"></textarea>
    </section>
  {/if}

  {#if issues.length}
    <section class="wb-panel">
      <div class="wb-panel-heading">{issues.length} {issues.length === 1 ? "point" : "points"} to check</div>
      <table><tbody>
        {#each issues as issue, index (index)}<tr><td class="wb-mono line">Line {issue.line}</td><td class={issue.level}>{issue.level === "error" ? "Error" : "Warning"}</td><td>{issue.message}</td></tr>{/each}
      </tbody></table>
    </section>
  {:else if mode === "check" && source.trim()}
    <p class="wb-note">No common mistakes were found.</p>
  {/if}
  {#if mode === "check"}<p class="wb-small wb-muted">This covers common mistakes. On the server, <code>systemd-analyze verify</code> also checks that files and users exist.</p>{/if}
</ToolWorkbench>

<style>
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: 1rem; align-items: start; }
  .form, .output, fieldset { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
  .more { margin-top: 1rem; }
  .pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr)); gap: 1rem; }
  fieldset { border: 1px solid var(--color-border); padding: 1rem; }
  legend { padding: 0 .4rem; color: var(--color-text-muted); font-size: .8rem; }
  pre { margin: 0; }
  :global(.workbench) .editor { display: block; border: 0; min-height: 20rem; }
  .line { white-space: nowrap; }
  .error { color: #dc2626; } .warning { color: #ca8a04; }
</style>
