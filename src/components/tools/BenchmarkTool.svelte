<script lang="ts">
  import { Cpu, Gauge, HardDrive, MonitorPlay, Play } from "@lucide/svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { CPU_TESTS, CPU_WORKLOAD_SOURCE, overallScore, scaleOps } from "../../lib/benchmark.ts";
  import { errorMessage, formatBytes } from "../../lib/workbench.ts";

  interface CpuRow { id: string; label: string; unit: string; single: number | null; multi: number | null }
  interface StorageRow { label: string; writeMBps: number | null; readMBps: number | null; note?: string }

  const TEST_MS = 1500;
  const STORAGE_SIZE = 32 * 1024 * 1024;
  const HISTORY_KEY = "benchmark-history";

  let rows = $state<CpuRow[]>(CPU_TESTS.map((test) => ({ ...test, single: null, multi: null })));
  let threads = $state<number>(4);
  let running = $state<string>("");
  let progress = $state<string>("");
  let gpu = $state<{ renderer: string; fps: number | null; fillRate: number | null; computeMs: number | null } | null>(null);
  let storage = $state<StorageRow[]>([]);
  let error = $state<string>("");
  let history = $state<{ date: string; single: number; multi: number }[]>([]);
  let cores = $state<number | null>(null);

  const singleScore = $derived(overallScore(rows.filter((row) => row.single).map((row) => ({ id: row.id, opsPerSecond: row.single! }))));
  const multiScore = $derived(overallScore(rows.filter((row) => row.multi).map((row) => ({ id: row.id, opsPerSecond: row.multi! }))));

  $effect(() => {
    cores = navigator.hardwareConcurrency || null;
    threads = Math.max(1, Math.min(cores ?? 4, 32));
    try {
      history = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    } catch {
      history = [];
    }
  });

  const pause = (ms = 50): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

  function workerUrl(): string {
    const source = `${CPU_WORKLOAD_SOURCE}\nself.onmessage = (event) => { const { id, ms } = event.data; self.postMessage(runWorkload(id, ms)); };`;
    return URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
  }

  async function runInWorkers(id: string, count: number, url: string): Promise<number> {
    const workers = Array.from({ length: count }, () => new Worker(url));
    try {
      const results = await Promise.all(workers.map((worker) => new Promise<{ ops: number; seconds: number }>((resolve, reject) => {
        worker.onmessage = (event) => resolve(event.data);
        worker.onerror = (event) => reject(new Error(event.message || "Worker failed"));
        worker.postMessage({ id, ms: TEST_MS });
      })));
      return results.reduce((sum, result) => sum + result.ops / result.seconds, 0);
    } finally {
      workers.forEach((worker) => worker.terminate());
    }
  }

  async function runCpu(): Promise<void> {
    running = "cpu";
    error = "";
    rows = rows.map((row) => ({ ...row, single: null, multi: null }));
    const url = workerUrl();
    try {
      for (const [index, test] of CPU_TESTS.entries()) {
        progress = `Single thread: ${test.label} (${index + 1}/${CPU_TESTS.length})`;
        await pause();
        const single = await runInWorkers(test.id, 1, url);
        rows = rows.map((row) => (row.id === test.id ? { ...row, single } : row));
      }
      for (const [index, test] of CPU_TESTS.entries()) {
        progress = `${threads} threads: ${test.label} (${index + 1}/${CPU_TESTS.length})`;
        await pause();
        const multi = await runInWorkers(test.id, threads, url);
        rows = rows.map((row) => (row.id === test.id ? { ...row, multi } : row));
      }
      history = [{ date: new Date().toLocaleString(), single: singleScore, multi: multiScore }, ...history].slice(0, 10);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    } catch (issue) {
      error = errorMessage(issue);
    } finally {
      URL.revokeObjectURL(url);
      running = "";
      progress = "";
    }
  }

  async function runGpu(): Promise<void> {
    running = "gpu";
    error = "";
    gpu = null;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1920;
      canvas.height = 1080;
      const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: false, powerPreference: "high-performance" });
      if (!gl) throw new Error("WebGL 2 is not available, so the GPU test cannot run.");
      const debug = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = debug ? String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
      const compile = (type: number, source: string): WebGLShader => {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "Shader error");
        return shader;
      };
      const program = gl.createProgram()!;
      gl.attachShader(program, compile(gl.VERTEX_SHADER, "#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"));
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, `#version 300 es
precision highp float;uniform float t;out vec4 o;
void main(){vec2 uv=gl_FragCoord.xy/vec2(1920.,1080.);float v=0.;
for(int i=0;i<64;i++){float f=float(i);v+=sin(uv.x*f*3.1+t)*cos(uv.y*f*2.7-t)/(1.+f);}
o=vec4(v,v*.5,1.-v,1.);}`));
      gl.linkProgram(program);
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const location = gl.getAttribLocation(program, "p");
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
      const time = gl.getUniformLocation(program, "t");
      const pixel = new Uint8Array(4);
      progress = "GPU: rendering 1080p frames with a heavy shader";
      await pause();
      // Warm up, then measure; readPixels forces the GPU to finish each batch.
      for (let i = 0; i < 5; i++) { gl.uniform1f(time, i); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      let frames = 0;
      const started = performance.now();
      while (performance.now() - started < 3000) {
        for (let i = 0; i < 10; i++) { gl.uniform1f(time, frames++); gl.drawArrays(gl.TRIANGLES, 0, 3); }
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      const seconds = (performance.now() - started) / 1000;
      gpu = { renderer, fps: frames / seconds, fillRate: (frames * 1920 * 1080) / seconds / 1e6, computeMs: null };

      const webgpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
      if (webgpu) {
        progress = "GPU: WebGPU compute";
        gpu = { ...gpu, computeMs: await webGpuCompute(webgpu) };
      }
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch (issue) {
      error = errorMessage(issue);
    } finally {
      running = "";
      progress = "";
    }
  }

  async function webGpuCompute(api: { requestAdapter(): Promise<unknown> }): Promise<number | null> {
    type Device = {
      createShaderModule(options: { code: string }): unknown;
      createComputePipeline(options: unknown): { getBindGroupLayout(index: number): unknown };
      createBuffer(options: { size: number; usage: number }): unknown;
      createBindGroup(options: unknown): unknown;
      createCommandEncoder(): { beginComputePass(): { setPipeline(p: unknown): void; setBindGroup(i: number, g: unknown): void; dispatchWorkgroups(x: number): void; end(): void }; finish(): unknown };
      queue: { submit(buffers: unknown[]): void; onSubmittedWorkDone(): Promise<void> };
      destroy(): void;
    };
    const adapter = (await api.requestAdapter()) as { requestDevice(): Promise<Device> } | null;
    if (!adapter) return null;
    const device = await adapter.requestDevice();
    const usage = (globalThis as unknown as { GPUBufferUsage: { STORAGE: number } }).GPUBufferUsage;
    const count = 1 << 22;
    const module = device.createShaderModule({ code: `@group(0) @binding(0) var<storage, read_write> data: array<f32>;
@compute @workgroup_size(256) fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  var v = f32(id.x);
  for (var i = 0u; i < 256u; i++) { v = sin(v) * 1.0001 + cos(v * 0.5); }
  data[id.x] = v;
}` });
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module, entryPoint: "main" } });
    const buffer = device.createBuffer({ size: count * 4, usage: usage.STORAGE });
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer } }] });
    const runOnce = async (): Promise<number> => {
      const started = performance.now();
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(count / 256);
      pass.end();
      device.queue.submit([encoder.finish()]);
      await device.queue.onSubmittedWorkDone();
      return performance.now() - started;
    };
    await runOnce();
    const times = [await runOnce(), await runOnce(), await runOnce()];
    device.destroy();
    return Math.min(...times);
  }

  async function runStorage(): Promise<void> {
    running = "storage";
    error = "";
    storage = [];
    const data = new Uint8Array(STORAGE_SIZE);
    for (let i = 0; i < data.length; i += 65536) crypto.getRandomValues(data.subarray(i, i + 65536));
    try {
      const directory = await navigator.storage?.getDirectory?.();
      if (directory) {
        progress = "Storage: Origin Private File System";
        await pause();
        const handle = await directory.getFileHandle("benchmark.tmp", { create: true });
        let started = performance.now();
        const writable = await handle.createWritable();
        await writable.write(data);
        await writable.close();
        const writeSeconds = (performance.now() - started) / 1000;
        started = performance.now();
        const file = await handle.getFile();
        const read = new Uint8Array(await file.arrayBuffer());
        const readSeconds = (performance.now() - started) / 1000;
        await directory.removeEntry("benchmark.tmp");
        storage = [...storage, { label: "File system (OPFS)", writeMBps: STORAGE_SIZE / 1e6 / writeSeconds, readMBps: read.length / 1e6 / readSeconds }];
      } else {
        storage = [...storage, { label: "File system (OPFS)", writeMBps: null, readMBps: null, note: "Not supported" }];
      }
      progress = "Storage: IndexedDB";
      await pause();
      storage = [...storage, await indexedDbTest(data)];
      const estimate = await navigator.storage?.estimate?.();
      if (estimate?.quota) storage = [...storage, { label: "Quota for this site", writeMBps: null, readMBps: null, note: `${formatBytes(estimate.usage ?? 0)} used of ${formatBytes(estimate.quota)}` }];
    } catch (issue) {
      error = errorMessage(issue);
    } finally {
      running = "";
      progress = "";
    }
  }

  function indexedDbTest(data: Uint8Array): Promise<StorageRow> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("benchmark-tmp", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("blobs");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const chunk = 1024 * 1024;
        let started = performance.now();
        const write = db.transaction("blobs", "readwrite");
        for (let offset = 0; offset < data.length; offset += chunk) write.objectStore("blobs").put(data.slice(offset, offset + chunk), offset);
        write.oncomplete = () => {
          const writeSeconds = (performance.now() - started) / 1000;
          started = performance.now();
          const read = db.transaction("blobs").objectStore("blobs").getAll();
          read.onsuccess = () => {
            const readSeconds = (performance.now() - started) / 1000;
            db.close();
            indexedDB.deleteDatabase("benchmark-tmp");
            resolve({ label: "IndexedDB", writeMBps: data.length / 1e6 / writeSeconds, readMBps: data.length / 1e6 / readSeconds });
          };
          read.onerror = () => reject(read.error);
        };
        write.onerror = () => reject(write.error);
      };
    });
  }

  const fmt = (value: number | null, digits = 1): string => (value === null ? "—" : value.toLocaleString(undefined, { maximumFractionDigits: digits }));
</script>

<ToolWorkbench description="Measure how fast this device runs JavaScript on one and all CPU cores, how quickly the GPU renders and computes with WebGL and WebGPU, and how fast the browser reads and writes storage. Close other tabs for steadier results. Scores compare runs on this device; they are not a lab benchmark.">
  <div class="wb-toolbar">
    <button class="primary" onclick={runCpu} disabled={!!running}><Cpu size={15} /> CPU</button>
    <button onclick={runGpu} disabled={!!running}><MonitorPlay size={15} /> GPU</button>
    <button onclick={runStorage} disabled={!!running}><HardDrive size={15} /> Storage</button>
    <label class="wb-field threads">Threads <input type="number" min="1" max="64" bind:value={threads} disabled={!!running} /></label>
    {#if progress}<span class="wb-small wb-muted" role="status"><Gauge size={13} /> {progress}…</span>{/if}
  </div>
  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}

  <section class="wb-panel">
    <div class="wb-panel-heading">
      <span>CPU</span>
      <span class="wb-small wb-muted">{TEST_MS / 1000} s per test · {cores ?? "?"} logical cores reported</span>
    </div>
    <div class="scores">
      <div><span class="score">{singleScore || "—"}</span><span class="wb-small wb-muted">Single-thread score</span></div>
      <div><span class="score">{multiScore || "—"}</span><span class="wb-small wb-muted">Multi-thread score</span></div>
      <div><span class="score">{singleScore && multiScore ? `${(multiScore / singleScore).toFixed(1)}×` : "—"}</span><span class="wb-small wb-muted">Scaling</span></div>
    </div>
    <div class="wb-scroll">
      <table>
        <thead><tr><th>Test</th><th>Single thread</th><th>{threads} threads</th></tr></thead>
        <tbody>
          {#each rows as row (row.id)}
            <tr>
              <td>{row.label}</td>
              <td class="num">{row.single === null ? "—" : `${fmt(scaleOps(row.id, row.single))} ${row.unit}`}</td>
              <td class="num">{row.multi === null ? "—" : `${fmt(scaleOps(row.id, row.multi))} ${row.unit}`}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="wb-padded wb-small wb-muted">Scores are scaled so a 2023 mid-range laptop in Chrome is about 1000. Browsers, power saving, and thermal throttling change the results.</p>
  </section>

  <div class="columns">
    <section class="wb-panel">
      <div class="wb-panel-heading">GPU</div>
      {#if gpu}
        <dl class="wb-padded wb-detail-grid">
          <dt>Renderer</dt><dd>{gpu.renderer}</dd>
          <dt>1080p shader</dt><dd><strong>{fmt(gpu.fps)}</strong> frames/s</dd>
          <dt>Fill rate</dt><dd>{fmt(gpu.fillRate, 0)} Mpixels/s</dd>
          <dt>WebGPU compute</dt><dd>{gpu.computeMs === null ? "Not available" : `${fmt(gpu.computeMs)} ms for 4M items × 256 steps`}</dd>
        </dl>
      {:else}
        <p class="wb-padded wb-small wb-muted">Renders an off-screen 1080p shader for 3 seconds and, if WebGPU is available, runs a compute shader.</p>
      {/if}
    </section>

    <section class="wb-panel">
      <div class="wb-panel-heading">Storage</div>
      {#if storage.length}
        <div class="wb-scroll">
          <table>
            <thead><tr><th>Store</th><th>Write</th><th>Read</th></tr></thead>
            <tbody>
              {#each storage as row (row.label)}
                <tr>
                  <td>{row.label}</td>
                  {#if row.note}<td colspan="2" class="wb-muted">{row.note}</td>{:else}<td class="num">{fmt(row.writeMBps, 0)} MB/s</td><td class="num">{fmt(row.readMBps, 0)} MB/s</td>{/if}
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="wb-padded wb-small wb-muted">Writes and reads {formatBytes(STORAGE_SIZE)} of random data in the browser's private storage, then deletes it.</p>
      {/if}
    </section>
  </div>

  {#if history.length}
    <section class="wb-panel">
      <div class="wb-panel-heading">
        <span>Previous CPU runs</span>
        <span class="wb-spacer"></span>
        <button class="wb-small" onclick={() => { history = []; localStorage.removeItem(HISTORY_KEY); }}>Clear</button>
      </div>
      <div class="wb-scroll">
        <table>
          <thead><tr><th>Date</th><th>Single</th><th>Multi</th></tr></thead>
          <tbody>{#each history as item, index (index)}<tr><td>{item.date}</td><td class="num">{item.single}</td><td class="num">{item.multi}</td></tr>{/each}</tbody>
        </table>
      </div>
    </section>
  {/if}
  <p class="wb-small wb-muted"><Play size={12} /> Tests run only when you start them. Nothing is uploaded.</p>
</ToolWorkbench>

<style>
  .threads { flex-direction: row !important; align-items: center; }
  .threads input { width: 4.5rem !important; }
  .scores { display: grid; grid-template-columns: repeat(3, 1fr); border-bottom: 1px solid var(--color-border); }
  .scores > div { display: flex; flex-direction: column; gap: .2rem; padding: .9rem 1rem; }
  .scores > div + div { border-left: 1px solid var(--color-border); }
  .score { font-size: 1.6rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .num { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr)); gap: 1rem; align-items: start; }
</style>
