<script lang="ts">
  import { onMount } from "svelte";
  import type { LayerGroup, CircleMarker, Map as LeafletMap, TileLayer } from "leaflet";
  import "leaflet/dist/leaflet.css";
  import { Download } from "@lucide/svelte";
  import FileDropZone from "../ui/FileDropZone.svelte";
  import ToolWorkbench from "../ui/ToolWorkbench.svelte";
  import { elevationProfile, parseGeoFile, toGeoJson, toGpx, trackStats, type GeoFile, type ProfilePoint } from "../../lib/geo-tracks.ts";
  import { downloadBlob, errorMessage } from "../../lib/workbench.ts";

  const COLORS = ["#dc2626", "#2563eb", "#16a34a", "#9333ea", "#ea580c", "#0891b2"];
  const WIDTH = 1000;
  const HEIGHT = 200;

  let file = $state.raw<GeoFile | null>(null);
  let fileName = $state<string>("");
  let selected = $state<number>(0);
  let background = $state<boolean>(true);
  let imperial = $state<boolean>(false);
  let error = $state<string>("");
  let container = $state<HTMLDivElement>();
  let hover = $state.raw<ProfilePoint | null>(null);
  let leaflet = $state.raw<typeof import("leaflet") | null>(null);
  let map = $state.raw<LeafletMap | null>(null);
  let tiles: TileLayer | undefined;
  let layers: LayerGroup | undefined;
  let marker: CircleMarker | undefined;

  const track = $derived(file?.tracks[selected]);
  const stats = $derived(track ? trackStats(track) : null);
  const profile = $derived(track ? elevationProfile(track) : []);
  const chart = $derived.by(() => {
    if (profile.length < 2) return null;
    const heights = profile.map((point) => point.elevation!);
    const low = Math.min(...heights);
    const high = Math.max(...heights);
    const pad = Math.max(5, (high - low) * 0.08);
    const total = profile.at(-1)!.distance || 1;
    const x = (point: ProfilePoint): number => (point.distance / total) * WIDTH;
    const y = (point: ProfilePoint): number => HEIGHT - ((point.elevation! - low + pad) / (high - low + pad * 2)) * HEIGHT;
    const line = profile.map((point, index) => `${index ? "L" : "M"}${x(point).toFixed(1)} ${y(point).toFixed(1)}`).join("");
    return { line, area: `${line}L${WIDTH} ${HEIGHT}L0 ${HEIGHT}Z`, x, y, total };
  });

  const distance = (meters: number): string => {
    if (imperial) return meters < 160.9 ? `${Math.round(meters * 3.28084)} ft` : `${(meters / 1609.344).toFixed(2)} mi`;
    return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(2)} km`;
  };
  const height = (meters: number): string => (imperial ? `${Math.round(meters * 3.28084)} ft` : `${Math.round(meters)} m`);
  const speed = (value: number): string => (imperial ? `${(value * 2.236936).toFixed(1)} mph` : `${(value * 3.6).toFixed(1)} km/h`);
  const duration = (seconds: number): string => {
    const total = Math.round(seconds);
    const pad = (value: number): string => String(value).padStart(2, "0");
    return `${Math.floor(total / 3600)}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
  };
  const summary = $derived.by((): [string, string][] => {
    if (!stats) return [];
    const { ascent, descent, minElevation, maxElevation, duration: time, movingTime, maxSpeed, start } = stats;
    return [
      [track!.kind === "polygon" ? "Outline" : "Distance", distance(stats.distance)],
      ...(ascent !== undefined ? [["Climb", height(ascent)], ["Descent", height(descent!)], ["Lowest", height(minElevation!)], ["Highest", height(maxElevation!)]] as [string, string][] : []),
      ...(time ? [["Total time", duration(time)], ["Moving time", duration(movingTime!)], ...(movingTime ? [["Moving speed", speed(stats.distance / movingTime)]] : [])] as [string, string][] : []),
      ...(maxSpeed ? [["Top speed", speed(maxSpeed)]] as [string, string][] : []),
      ...(start ? [["Started", new Date(start).toLocaleString()]] as [string, string][] : []),
      ["Points", stats.points.toLocaleString()],
    ];
  });

  function load(source: string, name: string): void {
    try {
      file = parseGeoFile(source);
      fileName = name;
      selected = 0;
      error = "";
    } catch (issue) {
      error = errorMessage(issue);
    }
  }

  function sample(): void {
    const points = Array.from({ length: 160 }, (_, index) => {
      const angle = (index / 159) * Math.PI * 2;
      const radius = 0.018 + 0.004 * Math.sin(angle * 3);
      return { lon: 11.05 + Math.cos(angle) * radius * 1.4, lat: 47.42 + Math.sin(angle) * radius, elevation: 900 + 260 * (1 - Math.cos(angle)) + 25 * Math.sin(angle * 7), time: Date.UTC(2026, 5, 1, 8) + index * 55000 };
    });
    load(toGpx({ name: "Sample loop", tracks: [{ name: "Sample loop", kind: "track", segments: [points] }], waypoints: [{ ...points[0]!, name: "Start", description: "" }] }), "sample.gpx");
  }

  onMount(() => {
    let active = true;
    import("leaflet").then((module) => {
      if (active) leaflet = module.default ?? module;
    }).catch(() => (error = "The map could not be loaded. Reload the page to try again."));
    return () => {
      active = false;
    };
  });

  $effect(() => {
    const L = leaflet;
    if (!L || !container) return;
    const created = L.map(container, { center: [30, 10], zoom: 2, preferCanvas: true });
    L.control.scale().addTo(created);
    const observer = new ResizeObserver(() => created.invalidateSize());
    observer.observe(container);
    map = created;
    return () => {
      observer.disconnect();
      created.remove();
      map = null;
      tiles = layers = marker = undefined;
    };
  });

  $effect(() => {
    if (!map || !leaflet) return;
    tiles?.remove();
    tiles = background ? leaflet.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map) : undefined;
  });

  $effect(() => {
    const L = leaflet;
    if (!map || !L || !file) return;
    layers?.remove();
    const group = L.featureGroup();
    file.tracks.forEach((item, index) => {
      const color = COLORS[index % COLORS.length]!;
      const lines = item.segments.map((segment) => segment.map((point): [number, number] => [point.lat, point.lon]));
      const layer = item.kind === "polygon" ? L.polygon(lines, { color, weight: 3, fillOpacity: 0.15 }) : L.polyline(lines, { color, weight: 4 });
      layer.on("click", () => (selected = index)).addTo(group);
    });
    for (const point of file.waypoints) {
      const label = document.createElement("span");
      label.textContent = [point.name, point.description].filter(Boolean).join(": ") || `${point.lat}, ${point.lon}`;
      L.circleMarker([point.lat, point.lon], { radius: 6, color: "#fff", weight: 2, fillColor: "#1a1a1a", fillOpacity: 1 }).bindPopup(label).addTo(group);
    }
    group.addTo(map);
    layers = group;
    map.fitBounds(group.getBounds(), { padding: [24, 24], maxZoom: 16 });
  });

  $effect(() => {
    if (!map || !leaflet) return;
    marker?.remove();
    marker = hover ? leaflet.circleMarker([hover.lat, hover.lon], { radius: 7, color: "#fff", weight: 2, fillColor: "#dc2626", fillOpacity: 1, interactive: false }).addTo(map) : undefined;
  });

  function inspect(event: PointerEvent & { currentTarget: SVGSVGElement }): void {
    if (!chart) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const target = ((event.clientX - bounds.left) / bounds.width) * chart.total;
    hover = profile.reduce((best, point) => (Math.abs(point.distance - target) < Math.abs(best.distance - target) ? point : best));
  }

  const baseName = $derived(fileName.replace(/\.[^.]+$/, "") || "route");
</script>

<ToolWorkbench>
  <FileDropZone compact={!!file} title="Open a GPX or GeoJSON file" hint="The file stays on your device." accept=".gpx,.geojson,.json" onfiles={async ([selectedFile]) => selectedFile && load(await selectedFile.text(), selectedFile.name)} />
  {#if error}<p class="wb-error" role="alert">{error}</p>{/if}
  <div class="wb-toolbar">
    <button onclick={sample}>Sample</button>
    <label class="wb-check"><input type="checkbox" bind:checked={background} /> Map background</label>
    <label class="wb-check"><input type="checkbox" bind:checked={imperial} /> Miles and feet</label>
    {#if file}
      <span class="wb-spacer"></span>
      <button onclick={() => downloadBlob(toGpx(file!), `${baseName}.gpx`, "application/gpx+xml")}><Download size={14} /> GPX</button>
      <button onclick={() => downloadBlob(toGeoJson(file!), `${baseName}.geojson`, "application/geo+json")}><Download size={14} /> GeoJSON</button>
    {/if}
  </div>

  <div class="map" bind:this={container} role="application" aria-label="Map"></div>

  {#if file}
    {#if file.tracks.length > 1}
      <label class="wb-field">Track<select bind:value={selected}>{#each file.tracks as item, index (index)}<option value={index}>{item.name}</option>{/each}</select></label>
    {:else if track}<h2 class="name">{track.name}</h2>{/if}
    {#if summary.length}<div class="wb-stats">{#each summary as [label, value] (label)}<span>{label} <strong>{value}</strong></span>{/each}</div>{/if}
    {#if chart}
      <section class="wb-panel">
        <div class="wb-panel-heading"><span>Elevation</span><span class="wb-spacer"></span><span class="wb-small wb-muted">{hover ? `${distance(hover.distance)} · ${height(hover.elevation!)}` : "Move over the chart to see the place on the map"}</span></div>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" role="img" aria-label="Elevation along the track" onpointermove={inspect} onpointerdown={inspect} onpointerleave={() => (hover = null)}>
          <path d={chart.area} class="area" /><path d={chart.line} class="line" />
          {#if hover}<line x1={chart.x(hover)} x2={chart.x(hover)} y1="0" y2={HEIGHT} class="cursor" />{/if}
        </svg>
      </section>
    {/if}
    {#if file.waypoints.length}
      <details class="wb-panel">
        <summary class="wb-padded">{file.waypoints.length} {file.waypoints.length === 1 ? "point" : "points"}</summary>
        <div class="wb-scroll points"><table><thead><tr><th>Name</th><th>Latitude</th><th>Longitude</th></tr></thead><tbody>
          {#each file.waypoints.slice(0, 500) as point, index (index)}<tr class="wb-clickable" onclick={() => map?.setView([point.lat, point.lon], 15)}><td>{point.name || "–"}</td><td class="wb-mono">{point.lat}</td><td class="wb-mono">{point.lon}</td></tr>{/each}
        </tbody></table></div>
      </details>
    {/if}
  {/if}
  <p class="wb-small wb-muted">Map images come from OpenStreetMap, so its servers can see which area you view. Turn off the map background to avoid this.</p>
</ToolWorkbench>

<style>
  .map { height: min(60vh, 34rem); min-height: 18rem; border: 1px solid var(--color-border); background: var(--color-bg-alt); isolation: isolate; }
  .name { font-size: 1.1rem; font-weight: 600; }
  svg { display: block; width: 100%; height: 11rem; touch-action: pan-y; cursor: crosshair; }
  .area { fill: rgb(220 38 38 / .15); }
  .line { fill: none; stroke: #dc2626; stroke-width: 2; vector-effect: non-scaling-stroke; }
  .cursor { stroke: var(--color-text); vector-effect: non-scaling-stroke; }
  .points { max-height: 22rem; }
</style>
