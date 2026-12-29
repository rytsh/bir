<script lang="ts">
  interface Size {
    label: string;
    w: number;
    h: number;
  }

  interface ProbeResult extends Size {
    ok: boolean;
  }

  interface NumberControl {
    key: string;
    label: string;
    min: number;
    max: number;
    step: number;
    /** Mode that must be "manual" before the value can be changed. */
    mode?: string;
  }

  type Values = Record<string, unknown>;

  // Common sizes to choose from and to probe
  const SIZES: Size[] = [
    { label: "QQVGA", w: 160, h: 120 },
    { label: "QVGA", w: 320, h: 240 },
    { label: "VGA", w: 640, h: 480 },
    { label: "HD", w: 1280, h: 720 },
    { label: "FHD", w: 1920, h: 1080 },
    { label: "QHD", w: 2560, h: 1440 },
    { label: "4K", w: 3840, h: 2160 },
  ];
  const FRAME_RATES = [5, 10, 15, 24, 30, 60];
  const NUMBER_CONTROLS: { key: string; label: string; mode?: string }[] = [
    { key: "zoom", label: "Zoom" },
    { key: "brightness", label: "Brightness" },
    { key: "contrast", label: "Contrast" },
    { key: "saturation", label: "Saturation" },
    { key: "sharpness", label: "Sharpness" },
    { key: "exposureCompensation", label: "Exposure compensation" },
    { key: "exposureTime", label: "Exposure time", mode: "exposureMode" },
    { key: "colorTemperature", label: "Color temperature", mode: "whiteBalanceMode" },
    { key: "focusDistance", label: "Focus distance", mode: "focusMode" },
  ];
  const MODE_CONTROLS = [
    { key: "exposureMode", label: "Exposure" },
    { key: "whiteBalanceMode", label: "White balance" },
    { key: "focusMode", label: "Focus" },
  ];

  const selectClass = "w-full px-2 py-1.5 bg-(--color-bg) text-(--color-text) border border-(--color-border) text-sm disabled:opacity-40";
  const buttonClass = "px-4 py-2 text-sm border border-(--color-border) hover:bg-(--color-bg) disabled:opacity-40";

  let videoEl = $state<HTMLVideoElement | null>(null);
  let stream: MediaStream | null = null;
  // Changes on every start, stop, and probe, so late camera answers can be ignored.
  let session = 0;

  let devices = $state<MediaDeviceInfo[]>([]);
  let selectedDeviceId = $state("");
  let error = $state("");

  let isStarted = $state(false);
  let starting = $state(false);
  let trackInfo = $state<MediaTrackSettings | null>(null);
  let capabilities = $state<MediaTrackCapabilities | null>(null);

  let sizeChoice = $state("auto");
  let customWidth = $state(1280);
  let customHeight = $state(720);
  let frameRateChoice = $state("auto");
  let imageChanges: Values = {};
  const originalImage = new Map<string, Values>();

  let probeResults = $state<ProbeResult[]>([]);
  let probing = $state("");

  const values = $derived((trackInfo ?? {}) as Values);
  const limits = $derived((capabilities ?? {}) as Values);
  const maxWidth = $derived(capabilities?.width?.max ?? Infinity);
  const maxHeight = $derived(capabilities?.height?.max ?? Infinity);
  const maxFrameRate = $derived(capabilities?.frameRate?.max ?? Infinity);
  const numberControls = $derived(
    NUMBER_CONTROLS.flatMap((control): NumberControl[] => {
      const range = limits[control.key] as { min?: number; max?: number; step?: number } | undefined;
      if (range?.min === undefined || range.max === undefined || range.min >= range.max || typeof values[control.key] !== "number") return [];
      return [{ ...control, min: range.min, max: range.max, step: range.step || (range.max - range.min) / 100 }];
    }),
  );
  const modeControls = $derived(
    MODE_CONTROLS.flatMap((control) => {
      const options = limits[control.key];
      return Array.isArray(options) && options.length > 1 ? [{ ...control, options: options.map(String) }] : [];
    }),
  );
  const hasTorch = $derived(limits.torch === true);

  const sizeKey = (size: { w: number; h: number }): string => `${size.w}x${size.h}`;
  const stopTracks = (target: MediaStream | null): void => target?.getTracks().forEach((track) => track.stop());
  const isBlocked = (locked: NumberControl): boolean => locked.mode !== undefined && values[locked.mode] !== undefined && values[locked.mode] !== "manual";
  const formatNumber = (value: unknown): string => (typeof value === "number" ? String(Math.round(value * 100) / 100) : "—");

  function chosenSize(): { w: number; h: number } | null {
    if (sizeChoice === "auto") return null;
    if (sizeChoice === "custom") return { w: customWidth, h: customHeight };
    const [w, h] = sizeChoice.split("x").map(Number);
    return { w, h };
  }

  function videoConstraints(): MediaTrackConstraints {
    const size = chosenSize();
    return {
      ...(selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : {}),
      ...(size ? { width: { exact: size.w }, height: { exact: size.h } } : {}),
      ...(frameRateChoice === "auto" ? {} : { frameRate: { ideal: Number(frameRateChoice) } }),
    };
  }

  function explain(issue: unknown): string {
    if (!(issue instanceof Error)) return "The camera could not be opened.";
    if (issue.name === "NotAllowedError") return "Camera access is blocked. Allow it for this site in the browser, and check the system settings.";
    if (issue.name === "NotFoundError") return "No camera was found.";
    if (issue.name === "NotReadableError") return "The camera is in use by another app or tab, or it does not respond.";
    if (issue.name === "OverconstrainedError") {
      const size = chosenSize();
      return size ? `This camera cannot deliver ${size.w}×${size.h}.` : "This camera does not support the chosen settings.";
    }
    return issue.message;
  }

  async function listDevices() {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      devices = list.filter((d) => d.kind === "videoinput");
      if (!devices.some((d) => d.deviceId === selectedDeviceId)) selectedDeviceId = devices[0]?.deviceId ?? "";
    } catch (e) {
      error = window.isSecureContext ? explain(e) : "The camera needs a secure page. Open this site over HTTPS.";
    }
  }

  function readTrack(track: MediaStreamTrack) {
    trackInfo = track.getSettings();
    capabilities = typeof track.getCapabilities === "function" ? track.getCapabilities() : null;
  }

  function closeStream() {
    stopTracks(stream);
    stream = null;
    if (videoEl) videoEl.srcObject = null;
    isStarted = false;
    starting = false;
    trackInfo = null;
    capabilities = null;
  }

  function stop() {
    session++;
    probing = "";
    closeStream();
  }

  /** Opens the camera with the chosen settings. Returns false when that fails. */
  async function start(): Promise<boolean> {
    stop();
    const current = session;
    error = "";
    starting = true;
    imageChanges = {};
    try {
      const opened = await navigator.mediaDevices.getUserMedia({ video: videoConstraints() });
      if (current !== session) {
        stopTracks(opened);
        return true;
      }
      stream = opened;
      const track = opened.getVideoTracks()[0];
      track.addEventListener("ended", () => {
        if (stream !== opened) return;
        stop();
        error = "The camera was disconnected.";
      });
      readTrack(track);
      const deviceId = trackInfo?.deviceId ?? "";
      if (deviceId) selectedDeviceId = deviceId;
      if (!originalImage.has(deviceId)) originalImage.set(deviceId, { ...track.getSettings() } as Values);
      isStarted = true;
      starting = false;
      if (videoEl) {
        videoEl.srcObject = opened;
        await videoEl.play().catch(() => {});
      }
      // After permission granted, device labels become available
      await listDevices();
      return true;
    } catch (e) {
      if (current !== session) return true;
      starting = false;
      error = explain(e);
      return false;
    }
  }

  /** Reopens the camera after a change. When the new setting fails, goes back to automatic. */
  async function applySettings() {
    if (!isStarted || (await start())) return;
    const message = error;
    sizeChoice = "auto";
    frameRateChoice = "auto";
    await start();
    error = `${message} Went back to automatic settings.`;
  }

  function useSize(size: Size) {
    sizeChoice = sizeKey(size);
    if (isStarted) void applySettings();
    else void start();
  }

  function changeDevice() {
    probeResults = [];
    sizeChoice = "auto";
    frameRateChoice = "auto";
    if (isStarted) void start();
    else if (probing) stop();
  }

  async function changeImage(changes: Values) {
    const track = stream?.getVideoTracks()[0];
    if (!track) return;
    const next = { ...imageChanges, ...changes };
    try {
      // Each call replaces all earlier constraints, so the size and other changes are sent again.
      await track.applyConstraints({ ...videoConstraints(), advanced: Object.entries(next).map(([key, value]) => ({ [key]: value })) as MediaTrackConstraintSet[] });
      imageChanges = next;
      error = "";
    } catch (e) {
      error = explain(e);
    }
    if (stream?.getVideoTracks()[0] === track) readTrack(track);
  }

  function resetImage() {
    const original = originalImage.get(trackInfo?.deviceId ?? "") ?? {};
    const changes: Values = {};
    for (const { key } of [...modeControls, ...numberControls]) if (original[key] !== undefined) changes[key] = original[key];
    if (hasTorch) changes.torch = false;
    // A value belongs to manual mode, so sending it would turn automatic mode off again.
    for (const { key, mode } of numberControls) if (mode && original[mode] !== undefined && original[mode] !== "manual") delete changes[key];
    imageChanges = {};
    void changeImage(changes);
  }

  async function probe() {
    const resume = isStarted;
    stop();
    const current = session;
    error = "";
    probeResults = [];
    // Without this, browsers scale the picture and every smaller size seems to work.
    const native = "resizeMode" in navigator.mediaDevices.getSupportedConstraints() ? { resizeMode: { exact: "none" } } : {};
    for (const size of SIZES) {
      probing = `${size.label} ${size.w}×${size.h}`;
      let ok = false;
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { ...(selectedDeviceId ? { deviceId: { exact: selectedDeviceId } } : {}), ...native, width: { exact: size.w }, height: { exact: size.h } },
        });
        stopTracks(opened);
        ok = true;
      } catch (e) {
        if (current !== session) return;
        if (!(e instanceof Error && e.name === "OverconstrainedError")) {
          probing = "";
          error = explain(e);
          return;
        }
      }
      if (current !== session) return;
      probeResults = [...probeResults, { ...size, ok }];
    }
    probing = "";
    if (resume) await start();
    else await listDevices();
  }

  function takeSnapshot() {
    if (!videoEl?.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = videoEl.videoWidth;
    canvas.height = videoEl.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(videoEl, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `webcam-${Date.now()}.png`;
      a.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  }

  $effect(() => {
    listDevices();
    navigator.mediaDevices?.addEventListener?.("devicechange", listDevices);
    return () => {
      navigator.mediaDevices?.removeEventListener?.("devicechange", listDevices);
      stop();
    };
  });

  function fmtCap(cap: unknown): string {
    if (cap === undefined || cap === null) return "—";
    if (typeof cap === "object") {
      const o = cap as { min?: number; max?: number; step?: number };
      if (o.min !== undefined || o.max !== undefined) {
        return `${o.min ?? "?"} – ${o.max ?? "?"}${o.step ? ` (step ${o.step})` : ""}`;
      }
      return JSON.stringify(cap);
    }
    return String(cap);
  }
</script>

<div class="flex-1 flex flex-col bg-(--color-bg) text-(--color-text) overflow-auto">
  <div class="p-4 border-b border-(--color-border) bg-(--color-bg-alt) flex flex-wrap items-center gap-3">
    <select
      bind:value={selectedDeviceId}
      onchange={changeDevice}
      aria-label="Camera"
      class="px-3 py-2 bg-(--color-bg) border border-(--color-border) text-sm max-w-full"
    >
      {#if devices.length === 0}
        <option value="">No cameras detected</option>
      {/if}
      {#each devices as d, i}
        <option value={d.deviceId}>{d.label || `Camera ${i + 1}`}</option>
      {/each}
    </select>

    {#if isStarted || starting || probing}
      <button onclick={stop} class="px-4 py-2 text-sm bg-(--color-accent) text-(--color-btn-text) hover:bg-(--color-accent-hover)">Stop</button>
    {:else}
      <button onclick={() => start()} class="px-4 py-2 text-sm bg-(--color-accent) text-(--color-btn-text) hover:bg-(--color-accent-hover)">Start</button>
    {/if}
    {#if isStarted}
      <button onclick={takeSnapshot} class={buttonClass}>📸 Snapshot</button>
    {/if}
    <button onclick={probe} disabled={probing !== "" || starting} class={buttonClass}>{probing ? "Probing…" : "Probe resolutions"}</button>

    {#if trackInfo}
      <span class="text-sm text-(--color-text-light) ml-auto">
        {trackInfo.width}×{trackInfo.height} @ {Math.round(trackInfo.frameRate ?? 0)} fps
      </span>
    {/if}
  </div>

  {#if error}
    <div class="p-3 text-red-500 text-sm bg-red-500/10 border-b border-red-500/30" role="alert">{error}</div>
  {/if}

  <div class="flex-1 flex flex-col lg:flex-row min-h-0">
    <div class="relative flex-1 flex items-center justify-center bg-black p-4 min-h-[300px]">
      <!-- svelte-ignore a11y_media_has_caption -->
      <video bind:this={videoEl} autoplay playsinline muted class="max-w-full max-h-full"></video>
      {#if probing}
        <p class="absolute inset-0 flex items-center justify-center text-sm text-white" role="status">Testing {probing} ({probeResults.length + 1} of {SIZES.length})</p>
      {/if}
    </div>

    <div class="w-full lg:w-96 border-l border-(--color-border) bg-(--color-bg-alt) overflow-auto">
      <section class="p-3 border-b border-(--color-border)">
        <h3 class="text-sm font-medium mb-2">Settings</h3>
        <div class="grid grid-cols-2 gap-3">
          <label class="text-xs text-(--color-text-light) space-y-1">
            <span class="block">Resolution</span>
            <select bind:value={sizeChoice} onchange={() => { if (sizeChoice !== "custom") void applySettings(); }} disabled={probing !== ""} class={selectClass}>
              <option value="auto">Automatic</option>
              {#each SIZES as size (size.label)}
                <option value={sizeKey(size)} disabled={size.w > maxWidth || size.h > maxHeight}>{size.w}×{size.h} ({size.label})</option>
              {/each}
              <option value="custom">Custom…</option>
            </select>
          </label>
          <label class="text-xs text-(--color-text-light) space-y-1">
            <span class="block">Frame rate</span>
            <select bind:value={frameRateChoice} onchange={() => void applySettings()} disabled={probing !== ""} class={selectClass}>
              <option value="auto">Automatic</option>
              {#each FRAME_RATES as rate (rate)}
                <option value={String(rate)} disabled={rate > Math.ceil(maxFrameRate)}>{rate} fps</option>
              {/each}
            </select>
          </label>
        </div>
        {#if sizeChoice === "custom"}
          <form class="mt-3 flex items-center gap-2 text-sm" onsubmit={(event) => { event.preventDefault(); if (isStarted) void applySettings(); else void start(); }}>
            <input type="number" min="1" max="16384" required bind:value={customWidth} aria-label="Width" class={selectClass} />
            <span>×</span>
            <input type="number" min="1" max="16384" required bind:value={customHeight} aria-label="Height" class={selectClass} />
            <button class="px-3 py-1.5 border border-(--color-border) hover:bg-(--color-bg)">Apply</button>
          </form>
        {/if}
        {#if trackInfo}
          <dl class="mt-3 text-xs font-mono grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt class="text-(--color-text-light)">Active size</dt><dd>{trackInfo.width}×{trackInfo.height}</dd>
            <dt class="text-(--color-text-light)">Active FPS</dt><dd>{formatNumber(trackInfo.frameRate)}</dd>
            <dt class="text-(--color-text-light)">Aspect</dt><dd>{trackInfo.aspectRatio?.toFixed(3) ?? "—"}</dd>
            {#if values.resizeMode}<dt class="text-(--color-text-light)">Source</dt><dd>{values.resizeMode === "none" ? "Directly from the camera" : "Cropped or scaled by the browser"}</dd>{/if}
            {#if trackInfo.facingMode}<dt class="text-(--color-text-light)">Facing</dt><dd>{trackInfo.facingMode}</dd>{/if}
          </dl>
        {/if}
      </section>

      {#if modeControls.length || numberControls.length || hasTorch}
        <section class="p-3 border-b border-(--color-border)">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-sm font-medium">Picture</h3>
            <button onclick={resetImage} class="text-xs text-(--color-text-muted) hover:text-(--color-text)">Reset</button>
          </div>
          <div class="space-y-3 text-xs">
            {#each modeControls as control (control.key)}
              <label class="flex items-center justify-between gap-3">
                <span class="text-(--color-text-light)">{control.label}</span>
                <select value={String(values[control.key] ?? "")} onchange={(event) => void changeImage({ [control.key]: event.currentTarget.value })} class="px-2 py-1 bg-(--color-bg) border border-(--color-border)">
                  {#each control.options as option (option)}<option value={option}>{option === "continuous" ? "automatic" : option}</option>{/each}
                </select>
              </label>
            {/each}
            {#each numberControls as control (control.key)}
              <label class="block" title={isBlocked(control) ? "Choose manual mode first" : undefined}>
                <span class="flex justify-between"><span class="text-(--color-text-light)">{control.label}</span><span class="font-mono">{formatNumber(values[control.key])}</span></span>
                <input type="range" min={control.min} max={control.max} step={control.step} value={Number(values[control.key])} disabled={isBlocked(control)} onchange={(event) => void changeImage({ [control.key]: event.currentTarget.valueAsNumber })} class="w-full accent-(--color-accent) disabled:opacity-40" />
              </label>
            {/each}
            {#if hasTorch}
              <label class="flex items-center gap-2"><input type="checkbox" checked={values.torch === true} onchange={(event) => void changeImage({ torch: event.currentTarget.checked })} class="accent-(--color-accent)" /> Light</label>
            {/if}
          </div>
        </section>
      {/if}

      {#if capabilities}
        <section class="p-3 border-b border-(--color-border)">
          <h3 class="text-sm font-medium mb-2">Capabilities</h3>
          <div class="text-xs font-mono space-y-1">
            <div><span class="text-(--color-text-light)">Width:</span> {fmtCap(capabilities.width)}</div>
            <div><span class="text-(--color-text-light)">Height:</span> {fmtCap(capabilities.height)}</div>
            <div><span class="text-(--color-text-light)">FPS:</span> {fmtCap(capabilities.frameRate)}</div>
            {#if capabilities.facingMode?.length}
              <div><span class="text-(--color-text-light)">Facing:</span> {Array.isArray(capabilities.facingMode) ? capabilities.facingMode.join(", ") : capabilities.facingMode}</div>
            {/if}
          </div>
        </section>
      {/if}

      {#if probeResults.length > 0}
        <section class="p-3">
          <h3 class="text-sm font-medium mb-2">Resolution support</h3>
          <div class="text-xs font-mono space-y-1">
            {#each probeResults as r (r.label)}
              <div class="flex items-center justify-between min-h-6">
                <span class={r.ok ? "" : "text-(--color-text-light)"}>{r.ok ? "✓" : "✗"} {r.label} {r.w}×{r.h}</span>
                {#if r.ok}<button onclick={() => useSize(r)} disabled={probing !== ""} class="px-2 py-0.5 border border-(--color-border) hover:bg-(--color-bg) disabled:opacity-40">Use</button>{/if}
              </div>
            {/each}
          </div>
        </section>
      {/if}
    </div>
  </div>
</div>
