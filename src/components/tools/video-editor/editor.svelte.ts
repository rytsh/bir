import { createStore, del, delMany, get, keys, set } from "idb-keyval";
import { kindOf, loadImage, readAsset, readPeaks, readThumbs, type AssetPreview } from "./media.ts";
import {
  changeTransform,
  clamp,
  clipEnd,
  createClip,
  createText,
  emptyProject,
  freeStart,
  getAsset,
  isActive,
  isFree,
  makeId,
  projectDuration,
  removeClip,
  sourceTime,
  splitClip,
  trackWithRoom,
  updateClip,
  volumeAt,
} from "./project.ts";
import { drawProject } from "./render.ts";
import type { Asset, Clip, ExportFormat, ExportQuality, FrameSource, Project, TextStyle, Transform } from "./types.ts";

interface AssetFile {
  blob: Blob;
  url: string;
  image?: HTMLImageElement;
}

interface Player {
  element: HTMLVideoElement | HTMLAudioElement;
  gain?: GainNode;
}

const HISTORY_LIMIT = 200;
const GROUP_MS = 1000;

export class Editor {
  project = $state.raw<Project>(emptyProject());
  past = $state.raw<Project[]>([]);
  future = $state.raw<Project[]>([]);
  selectedId = $state<string | null>(null);
  time = $state<number>(0);
  playing = $state<boolean>(false);
  previews = $state.raw<Record<string, AssetPreview>>({});
  message = $state<string>("");
  importing = $state<number>(0);
  recording = $state<"" | "screen" | "voice">("");
  exporting = $state.raw<{ ratio: number; status: string } | null>(null);
  saveState = $state<"" | "saving" | "saved" | "off">("");
  /** Changes whenever the picture needs drawing without a project change, such as after a seek. */
  revision = $state<number>(0);

  duration = $derived(projectDuration(this.project));
  selected = $derived(this.project.clips.find((clip) => clip.id === this.selectedId) ?? null);
  selectedLocked = $derived(Boolean(this.selected && this.project.tracks.find((track) => track.id === this.selected?.trackId)?.locked));

  private files = new Map<string, AssetFile>();
  private players = new Map<string, Player>();
  private audio: AudioContext | undefined;
  private group = "";
  private groupTime = 0;
  private clockTime = 0;
  private clockStart = 0;
  private frame = 0;
  private abort: AbortController | undefined;
  private recorder: MediaRecorder | undefined;
  private store: ReturnType<typeof createStore> | undefined;
  private saved = new Set<string>();

  // History

  /** Applies an edit. Repeated edits with the same group become one undo step. */
  change(next: Project, group = ""): void {
    if (next === this.project) return;
    const now = performance.now();
    if (!group || group !== this.group || now - this.groupTime > GROUP_MS) {
      this.past = [...this.past.slice(-HISTORY_LIMIT + 1), this.project];
      this.future = [];
    }
    this.group = group;
    this.groupTime = now;
    this.project = next;
    if (this.time > projectDuration(next)) this.time = projectDuration(next);
    if (this.playing) return;
    this.sync();
  }

  undo(): void {
    this.travel("past", "future");
  }

  redo(): void {
    this.travel("future", "past");
  }

  private travel(from: "past" | "future", to: "past" | "future"): void {
    const target = this[from].at(-1);
    if (!target) return;
    this[to] = [...this[to], this.project];
    this[from] = this[from].slice(0, -1);
    this.project = target;
    this.group = "";
    this.time = Math.min(this.time, projectDuration(target));
    this.sync();
  }

  updateSelected(change: Partial<Clip> | ((clip: Clip) => Clip), group = ""): void {
    if (!this.selected || this.selectedLocked) return;
    this.change(updateClip(this.project, this.selected.id, change), group && `${this.selected.id}:${group}`);
  }

  moveSelected(change: Partial<Transform>, group: string): void {
    this.updateSelected((clip) => changeTransform(clip, this.time, change), group);
  }

  // Media

  async importFiles(files: File[], place?: { trackId?: string; time: number }): Promise<void> {
    this.message = "";
    for (const file of files) {
      if (/\.(srt|vtt)$/i.test(file.name)) {
        await this.importSubtitles(file);
        continue;
      }
      const kind = kindOf(file);
      if (!kind) {
        this.message = `${file.name} is not a supported video, audio, image, or subtitle file.`;
        continue;
      }
      this.importing++;
      const url = URL.createObjectURL(file);
      try {
        const asset = await readAsset(file, kind, url);
        this.files.set(asset.id, { blob: file, url, image: kind === "image" ? await loadImage(url) : undefined });
        const isFirst = !this.project.assets.some((item) => item.kind === "video") && asset.kind === "video";
        let next: Project = { ...this.project, assets: [...this.project.assets, asset] };
        if (isFirst && !this.project.clips.length) next = { ...next, width: Math.max(2, Math.round(asset.width / 2) * 2), height: Math.max(2, Math.round(asset.height / 2) * 2) };
        this.addClipFor(next, asset, place);
        void this.loadPreview(asset);
      } catch (issue) {
        URL.revokeObjectURL(url);
        this.message = `${file.name} could not be opened: ${issue instanceof Error && issue.message ? issue.message : "unknown format"}.`;
      } finally {
        this.importing--;
      }
    }
  }

  private async loadPreview(asset: Asset): Promise<void> {
    const file = this.files.get(asset.id);
    if (!file || asset.kind === "image") return;
    const add = (value: AssetPreview): void => {
      this.previews = { ...this.previews, [asset.id]: { ...this.previews[asset.id], ...value } };
    };
    // The timeline works without these, so a failure only leaves the clip plain.
    if (asset.kind === "video") await readThumbs(file.blob, asset.duration).then((thumbs) => add({ thumbs }), () => undefined);
    if (asset.hasAudio) await readPeaks(file.blob, asset.duration).then((peaks) => add({ peaks }), () => undefined);
  }

  addAsset(asset: Asset, place?: { trackId?: string; time: number }): void {
    this.addClipFor(this.project, asset, place);
  }

  private addClipFor(project: Project, asset: Asset, place?: { trackId?: string; time: number }): void {
    const duration = asset.kind === "image" ? 5 : asset.duration;
    const name = asset.name.replace(/\.[^.]+$/, "");
    const values: Partial<Clip> = { assetId: asset.id, name };
    const wanted = project.tracks.find((track) => track.id === place?.trackId && !track.locked && track.kind === (asset.kind === "audio" ? "audio" : "visual"));
    const main = project.tracks.findLast((track) => track.kind === "visual" && !track.locked);
    const hasFootage = project.clips.some((clip) => clip.kind === "video");
    let next = project;
    let clip: Clip;
    if (wanted && place) {
      clip = createClip(asset.kind, wanted.id, freeStart(project.clips, wanted.id, place.time, duration), duration, values);
    } else if (main && (asset.kind === "video" || (asset.kind === "image" && !hasFootage))) {
      const end = Math.max(0, ...project.clips.filter((item) => item.trackId === main.id).map(clipEnd));
      clip = createClip(asset.kind, main.id, end, duration, values);
    } else {
      const start = place?.time ?? this.time;
      const room = trackWithRoom(project, asset.kind, start, duration);
      next = room.project;
      if (asset.kind === "image") values.transform = { x: 0.5, y: 0.5, scale: 0.4, rotation: 0, opacity: 1 };
      clip = createClip(asset.kind, room.trackId, start, duration, values);
    }
    this.change({ ...next, clips: [...next.clips, clip] });
    this.selectedId = clip.id;
  }

  addText(values: Partial<TextStyle>, transform: Partial<Transform> = {}): void {
    const room = trackWithRoom(this.project, "text", this.time, 3);
    const clip = createClip("text", room.trackId, this.time, 3, { name: "Text", text: createText(values) });
    clip.transform = { ...clip.transform, ...transform };
    this.change({ ...room.project, clips: [...room.project.clips, clip] });
    this.selectedId = clip.id;
  }

  addZoom(): void {
    const room = trackWithRoom(this.project, "zoom", this.time, 3);
    const clip = createClip("zoom", room.trackId, this.time, 3, { name: "Zoom", zoom: { scale: 1.8, x: 0.5, y: 0.5 } });
    this.change({ ...room.project, clips: [...room.project.clips, clip] });
    this.selectedId = clip.id;
  }

  private async importSubtitles(file: File): Promise<void> {
    try {
      const { parse } = await import("@plussub/srt-vtt-parser");
      const { entries } = parse(await file.text());
      if (!entries.length) throw new Error("Empty");
      const track = { id: makeId(), kind: "visual" as const, hidden: false, muted: false, locked: false };
      const clips = entries
        .filter((entry) => entry.to > entry.from)
        .map((entry) => {
          const clip = createClip("text", track.id, entry.from / 1000, (entry.to - entry.from) / 1000, {
            name: "Subtitle",
            text: createText({ content: entry.text.replace(/<[^>]+>/g, "").trim(), size: 48, weight: 600, backgroundOpacity: 0.6, shadow: false }),
          });
          clip.transform = { ...clip.transform, y: 0.88 };
          return clip;
        });
      this.change({ ...this.project, tracks: [track, ...this.project.tracks], clips: [...this.project.clips, ...clips] });
    } catch {
      this.message = `${file.name} does not contain readable SRT or VTT subtitles.`;
    }
  }

  // Clip commands

  split(): void {
    const locked = new Set(this.project.tracks.filter((track) => track.locked).map((track) => track.id));
    const under = this.project.clips.filter((clip) => isActive(clip, this.time) && !locked.has(clip.trackId));
    const clip = under.find((item) => item.id === this.selectedId) ?? under.find((item) => item.kind === "video") ?? under[0];
    const result = clip && splitClip(this.project, clip.id, this.time);
    if (!result) return;
    this.change(result.project);
    this.selectedId = result.rightId;
  }

  remove(ripple = false): void {
    if (!this.selected || this.selectedLocked) return;
    this.change(removeClip(this.project, this.selected.id, ripple));
    this.selectedId = null;
  }

  duplicate(): void {
    const clip = this.selected;
    if (!clip || this.selectedLocked) return;
    const start = clipEnd(clip);
    const room = isFree(this.project.clips, clip.trackId, start, clip.duration) ? { project: this.project, trackId: clip.trackId } : trackWithRoom(this.project, clip.kind, start, clip.duration);
    const copy: Clip = { ...clip, id: makeId(), trackId: room.trackId, start };
    this.change({ ...room.project, clips: [...room.project.clips, copy] });
    this.selectedId = copy.id;
  }

  detachAudio(): void {
    const clip = this.selected;
    if (!clip || clip.kind !== "video" || this.selectedLocked) return;
    const room = trackWithRoom(this.project, "audio", clip.start, clip.duration);
    const audio = createClip("audio", room.trackId, clip.start, clip.duration, {
      assetId: clip.assetId, name: `${clip.name} audio`, offset: clip.offset, speed: clip.speed, volume: clip.volume, fadeIn: clip.fadeIn, fadeOut: clip.fadeOut,
    });
    this.change(updateClip({ ...room.project, clips: [...room.project.clips, audio] }, clip.id, { volume: 0 }));
    this.selectedId = audio.id;
  }

  // Playback

  seek(time: number): void {
    this.time = clamp(time, 0, this.duration);
    this.clockTime = this.time;
    this.clockStart = performance.now();
    this.sync();
  }

  toggle(): void {
    if (this.playing) this.pause();
    else void this.play();
  }

  async play(): Promise<void> {
    if (!this.duration || this.exporting) return;
    if (this.time >= this.duration - 0.02) this.time = 0;
    this.audio ??= new AudioContext();
    if (this.audio.state !== "running") void this.audio.resume();
    this.playing = true;
    this.clockTime = this.time;
    this.clockStart = performance.now();
    cancelAnimationFrame(this.frame);
    const tick = (): void => {
      if (!this.playing) return;
      const next = this.clockTime + (performance.now() - this.clockStart) / 1000;
      if (next >= this.duration) {
        this.time = this.duration;
        this.pause();
        return;
      }
      this.time = next;
      this.sync();
      this.frame = requestAnimationFrame(tick);
    };
    tick();
  }

  pause(): void {
    this.playing = false;
    cancelAnimationFrame(this.frame);
    this.sync();
  }

  private player(clip: Clip): Player | null {
    const file = clip.assetId ? this.files.get(clip.assetId) : undefined;
    if (!file) return null;
    let player = this.players.get(clip.id);
    if (!player) {
      const element = document.createElement(clip.kind === "video" ? "video" : "audio");
      element.preload = "auto";
      if (element instanceof HTMLVideoElement) element.playsInline = true;
      element.src = file.url;
      const refresh = (): void => {
        if (!this.playing) this.sync();
        this.revision++;
      };
      element.addEventListener("seeked", refresh);
      element.addEventListener("loadeddata", refresh);
      player = { element };
      this.players.set(clip.id, player);
    }
    if (this.audio && !player.gain) {
      player.gain = this.audio.createGain();
      this.audio.createMediaElementSource(player.element).connect(player.gain).connect(this.audio.destination);
    }
    return player;
  }

  private release(id: string): void {
    const player = this.players.get(id);
    if (!player) return;
    player.element.pause();
    player.element.removeAttribute("src");
    player.element.load();
    player.gain?.disconnect();
    this.players.delete(id);
  }

  /** Lines media elements up with the playhead. Upcoming clips are opened early so cuts play without a gap. */
  sync(): void {
    const { time, playing, project } = this;
    const muted = new Set(project.tracks.filter((track) => track.muted).map((track) => track.id));
    const wanted = new Set<string>();
    for (const clip of project.clips) {
      if (clip.kind !== "video" && clip.kind !== "audio") continue;
      if (time < clip.start - 2 || time > clipEnd(clip) + 1) continue;
      const player = this.player(clip);
      if (!player) continue;
      wanted.add(clip.id);
      const { element, gain } = player;
      const running = playing && isActive(clip, time);
      const target = Math.max(0, sourceTime(clip, Math.min(time, clipEnd(clip) - 0.02)));
      if (gain) gain.gain.value = running && !muted.has(clip.trackId) ? volumeAt(clip, time) : 0;
      if (running) {
        if (element.playbackRate !== clip.speed) element.playbackRate = clip.speed;
        if (Math.abs(element.currentTime - target) > 0.25 && !element.seeking) element.currentTime = target;
        if (element.paused) element.play().catch(() => undefined);
      } else {
        if (!element.paused) element.pause();
        if (!element.seeking && Math.abs(element.currentTime - target) > 0.015) element.currentTime = target;
      }
    }
    for (const id of [...this.players.keys()]) if (!wanted.has(id)) this.release(id);
  }

  private image = (assetId: string): FrameSource | null => {
    const image = this.files.get(assetId)?.image;
    const asset = getAsset(this.project, assetId);
    return image && asset ? { image, width: asset.width, height: asset.height } : null;
  };

  draw(ctx: CanvasRenderingContext2D): void {
    drawProject(ctx, this.project, Math.min(this.time, Math.max(0, this.duration - 0.001)), {
      asset: this.image,
      clip: (clip) => {
        if (clip.kind === "image") return this.image(clip.assetId!);
        const element = this.players.get(clip.id)?.element;
        return element instanceof HTMLVideoElement && element.readyState >= 2 ? { image: element, width: element.videoWidth, height: element.videoHeight } : null;
      },
    });
  }

  // Recording

  async record(kind: "screen" | "voice"): Promise<void> {
    if (this.recording) {
      this.recorder?.stop();
      return;
    }
    this.message = "";
    try {
      const stream = kind === "screen" ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }) : await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = (kind === "screen" ? ["video/webm;codecs=vp9,opus", "video/webm", "video/mp4"] : ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]).find((item) => MediaRecorder.isTypeSupported(item));
      const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      const start = this.time;
      recorder.ondataavailable = (event) => chunks.push(event.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        this.recording = "";
        if (kind === "voice") this.pause();
        const mime = recorder.mimeType.split(";")[0] || (kind === "screen" ? "video/webm" : "audio/webm");
        const file = new File(chunks, `${kind === "screen" ? "Screen" : "Voice"} recording.${mime.includes("mp4") ? "mp4" : "webm"}`, { type: mime });
        if (file.size) void this.importFiles([file], kind === "voice" ? { time: start } : undefined);
      };
      stream.getTracks()[0]?.addEventListener("ended", () => recorder.state !== "inactive" && recorder.stop());
      recorder.start(500);
      this.recorder = recorder;
      this.recording = kind;
      if (kind === "voice") void this.play();
    } catch (issue) {
      const denied = issue instanceof DOMException && issue.name === "NotAllowedError";
      this.message = denied ? "Recording was cancelled or blocked by the browser." : "Recording is not available in this browser.";
    }
  }

  // Export

  async export(settings: { format: ExportFormat; quality: ExportQuality; height: number }): Promise<Blob | null> {
    this.pause();
    this.message = "";
    const controller = (this.abort = new AbortController());
    this.exporting = { ratio: 0, status: "Preparing…" };
    try {
      const { exportProject } = await import("./export.ts");
      return await exportProject(this.project, {
        ...settings,
        fps: this.project.fps,
        time: Math.min(this.time, Math.max(0, this.duration - 0.001)),
        signal: controller.signal,
        blob: (id) => this.files.get(id)!.blob,
        image: this.image,
        onprogress: (ratio, status) => (this.exporting = { ratio, status }),
      });
    } catch (issue) {
      if (!controller.signal.aborted) this.message = `Export failed: ${issue instanceof Error ? issue.message : String(issue)}`;
      return null;
    } finally {
      this.exporting = null;
    }
  }

  cancelExport(): void {
    this.abort?.abort();
  }

  // Saving in this browser

  async restore(): Promise<void> {
    try {
      this.store = createStore("video-editor", "project");
      const project = await get<Project>("project", this.store);
      if (!project?.assets) return;
      const missing: string[] = [];
      for (const asset of project.assets) {
        const blob = await get<Blob>(`file:${asset.id}`, this.store);
        if (!blob) {
          missing.push(asset.id);
          continue;
        }
        const url = URL.createObjectURL(blob);
        this.files.set(asset.id, { blob, url, image: asset.kind === "image" ? await loadImage(url) : undefined });
        this.saved.add(asset.id);
      }
      this.project = { ...project, assets: project.assets.filter((asset) => !missing.includes(asset.id)), clips: project.clips.filter((clip) => !clip.assetId || !missing.includes(clip.assetId)) };
      this.sync();
      for (const asset of this.project.assets) void this.loadPreview(asset);
      const stale = (await keys<string>(this.store)).filter((key) => key.startsWith("file:") && !project.assets.some((asset) => key === `file:${asset.id}`));
      if (stale.length) await delMany(stale, this.store);
    } catch {
      this.saveState = "off";
    }
  }

  async save(project: Project): Promise<void> {
    if (!this.store || this.saveState === "off") return;
    this.saveState = "saving";
    try {
      for (const asset of project.assets) {
        const file = this.files.get(asset.id);
        if (!file || this.saved.has(asset.id)) continue;
        await set(`file:${asset.id}`, file.blob, this.store);
        this.saved.add(asset.id);
      }
      await set("project", project, this.store);
      this.saveState = "saved";
    } catch {
      // Usually the storage quota. Editing continues without saving.
      this.saveState = "off";
    }
  }

  async reset(): Promise<void> {
    this.pause();
    this.selectedId = null;
    this.project = emptyProject();
    this.past = [];
    this.future = [];
    this.time = 0;
    this.previews = {};
    this.sync();
    for (const file of this.files.values()) URL.revokeObjectURL(file.url);
    this.files.clear();
    if (!this.store) return;
    const ids = [...this.saved];
    this.saved.clear();
    await delMany(ids.map((id) => `file:${id}`), this.store).catch(() => undefined);
    await del("project", this.store).catch(() => undefined);
    this.saveState = "";
  }

  destroy(): void {
    this.playing = false;
    cancelAnimationFrame(this.frame);
    this.abort?.abort();
    if (this.recorder?.state === "recording") {
      this.recorder.onstop = null;
      this.recorder.stop();
      this.recorder.stream.getTracks().forEach((track) => track.stop());
    }
    for (const id of [...this.players.keys()]) this.release(id);
    for (const file of this.files.values()) URL.revokeObjectURL(file.url);
    void this.audio?.close();
  }
}
