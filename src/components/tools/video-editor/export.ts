import {
  AudioBufferSink,
  AudioBufferSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  QUALITY_LOW,
  QUALITY_MEDIUM,
  QUALITY_VERY_HIGH,
  WavOutputFormat,
  WebMOutputFormat,
  canEncodeAudio,
  getFirstEncodableVideoCodec,
  type Input,
} from "mediabunny";
import { openInput } from "./media.ts";
import { clipEnd, getAsset, isActive, projectDuration, sourceTime, stretchAudio, volumeAt } from "./project.ts";
import { drawProject, visibleClips } from "./render.ts";
import type { Clip, ExportFormat, ExportQuality, FrameSource, Project } from "./types.ts";

const SAMPLE_RATE = 48000;
const AUDIO_WINDOW = 30;
const QUALITIES = { low: QUALITY_LOW, medium: QUALITY_MEDIUM, high: QUALITY_HIGH, "very-high": QUALITY_VERY_HIGH };

export interface ExportOptions {
  format: ExportFormat;
  quality: ExportQuality;
  /** Output height; the width follows the project. */
  height: number;
  fps: number;
  /** Time of the frame for still images. */
  time: number;
  signal: AbortSignal;
  blob: (assetId: string) => Blob;
  image: (assetId: string) => FrameSource | null;
  onprogress: (ratio: number, status: string) => void;
}

interface FrameReader {
  next: (time: number) => Promise<FrameSource | null>;
  close: () => void;
}

const even = (value: number): number => Math.max(2, Math.round(value / 2) * 2);

/** Slower path for files that WebCodecs cannot decode but the video element can play. */
async function elementReader(blob: Blob, clip: Clip): Promise<FrameReader> {
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  const url = URL.createObjectURL(blob);
  await new Promise((resolve, reject) => {
    video.onloadeddata = resolve;
    video.onerror = () => reject(new Error(`${clip.name} could not be decoded.`));
    video.src = url;
  });
  return {
    next: async (time) => {
      const target = Math.min(sourceTime(clip, time), video.duration - 0.001);
      if (Math.abs(video.currentTime - target) > 1e-4) {
        const seeked = new Promise((resolve) => video.addEventListener("seeked", resolve, { once: true }));
        video.currentTime = target;
        await seeked;
      }
      return { image: video, width: video.videoWidth, height: video.videoHeight };
    },
    close: () => {
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    },
  };
}

async function openReader(blob: Blob, clip: Clip, times: number[]): Promise<FrameReader> {
  let input: Input | undefined;
  try {
    input = openInput(blob);
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error("Not decodable");
    const first = Math.max(0, await input.getFirstTimestamp());
    const trackStart = await track.getFirstTimestamp();
    const sink = new CanvasSink(track, { poolSize: 2 });
    const frames = sink.canvasesAtTimestamps(times.map((time) => Math.max(trackStart, first + sourceTime(clip, time))));
    const opened = input;
    let last: FrameSource | null = null;
    return {
      next: async () => {
        const { value } = await frames.next();
        if (value) last = { image: value.canvas, width: value.canvas.width, height: value.canvas.height };
        return last;
      },
      close: () => {
        void frames.return(undefined);
        opened.dispose();
      },
    };
  } catch {
    input?.dispose();
    return elementReader(blob, clip);
  }
}

async function readSamples(blob: Blob, from: number, to: number, cache: Map<Blob, AudioBuffer>): Promise<{ channels: Float32Array[]; rate: number } | null> {
  let decoded = cache.get(blob);
  if (!decoded) {
    const input = openInput(blob);
    try {
      const track = await input.getPrimaryAudioTrack();
      if (!track) return null;
      if (await track.canDecode()) {
        const first = Math.max(0, await input.getFirstTimestamp());
        let channels: Float32Array[] = [];
        let rate = 0;
        for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers(first + from, first + to)) {
          if (!rate) {
            rate = buffer.sampleRate;
            channels = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, () => new Float32Array(Math.ceil((to - from) * rate)));
          }
          const at = Math.round((timestamp - first - from) * rate);
          channels.forEach((channel, index) => {
            const data = buffer.getChannelData(Math.min(index, buffer.numberOfChannels - 1));
            const skip = Math.max(0, -at);
            const room = channel.length - Math.max(0, at);
            if (skip < data.length && room > 0) channel.set(data.subarray(skip, skip + room), Math.max(0, at));
          });
        }
        return rate ? { channels, rate } : null;
      }
    } catch {
      // The browser's own decoder is tried below.
    } finally {
      input.dispose();
    }
    try {
      decoded = await new OfflineAudioContext(2, 1, SAMPLE_RATE).decodeAudioData(await blob.arrayBuffer());
    } catch {
      return null;
    }
    cache.set(blob, decoded);
  }
  const rate = decoded.sampleRate;
  const source = decoded;
  return { rate, channels: Array.from({ length: Math.min(2, source.numberOfChannels) }, (_, index) => source.getChannelData(index).slice(Math.floor(from * rate), Math.ceil(to * rate))) };
}

function audibleClips(project: Project): Clip[] {
  const muted = new Set(project.tracks.filter((track) => track.muted).map((track) => track.id));
  return project.clips.filter((clip) => clip.volume > 0 && !muted.has(clip.trackId) && getAsset(project, clip.assetId)?.hasAudio);
}

/** Mixes one stretch of the timeline. Long projects are mixed piece by piece to keep memory low. */
async function mixAudio(project: Project, from: number, to: number, options: ExportOptions, cache: Map<Blob, AudioBuffer>): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(2, Math.max(1, Math.round((to - from) * SAMPLE_RATE)), SAMPLE_RATE);
  for (const clip of audibleClips(project)) {
    const start = Math.max(from, clip.start);
    const end = Math.min(to, clipEnd(clip));
    if (end - start < 0.001) continue;
    options.signal.throwIfAborted();
    const samples = await readSamples(options.blob(clip.assetId!), sourceTime(clip, start), sourceTime(clip, end), cache);
    if (!samples) continue;
    const channels = stretchAudio(samples.channels, clip.speed);
    if (!channels[0]?.length) continue;
    const buffer = context.createBuffer(channels.length, channels[0].length, samples.rate);
    channels.forEach((channel, index) => buffer.copyToChannel(new Float32Array(channel), index));
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volumeAt(clip, start), start - from);
    for (const point of [clip.start + clip.fadeIn, clipEnd(clip) - clip.fadeOut, end].sort((a, b) => a - b)) {
      if (point > start && point <= end) gain.gain.linearRampToValueAtTime(volumeAt(clip, Math.min(point, clipEnd(clip))), point - from);
    }
    source.connect(gain).connect(context.destination);
    source.start(start - from, 0, end - start);
  }
  return context.startRendering();
}

async function exportStill(project: Project, options: ExportOptions): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.height = options.height;
  canvas.width = Math.round((options.height * project.width) / project.height);
  const frames = new Map<string, FrameSource | null>();
  const readers: FrameReader[] = [];
  try {
    for (const clip of visibleClips(project, options.time)) {
      if (clip.kind !== "video") continue;
      const reader = await openReader(options.blob(clip.assetId!), clip, [options.time]);
      readers.push(reader);
      frames.set(clip.id, await reader.next(options.time));
    }
    drawProject(canvas.getContext("2d")!, project, options.time, {
      clip: (clip) => (clip.kind === "video" ? (frames.get(clip.id) ?? null) : options.image(clip.assetId!)),
      asset: options.image,
    });
  } finally {
    readers.forEach((reader) => reader.close());
  }
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The image could not be created."))), options.format === "jpg" ? "image/jpeg" : "image/png", 0.92),
  );
}

async function toGif(video: Blob, fps: number, options: ExportOptions): Promise<Blob> {
  options.onprogress(0.8, "Creating the GIF…");
  const { FFmpeg } = await import("@ffmpeg/ffmpeg");
  const ffmpeg = new FFmpeg();
  const stop = (): void => ffmpeg.terminate();
  options.signal.addEventListener("abort", stop);
  try {
    await ffmpeg.load({ coreURL: `${window.location.origin}/wasm/ffmpeg-core.js`, wasmURL: `${window.location.origin}/wasm/ffmpeg-core.wasm` });
    await ffmpeg.writeFile("in.mp4", new Uint8Array(await video.arrayBuffer()));
    const code = await ffmpeg.exec(["-i", "in.mp4", "-vf", `fps=${fps},split[a][b];[a]palettegen[p];[b][p]paletteuse`, "-loop", "0", "out.gif"]);
    if (code !== 0) throw new Error("The GIF could not be created. Try a shorter project.");
    return new Blob([new Uint8Array((await ffmpeg.readFile("out.gif")) as Uint8Array)], { type: "image/gif" });
  } catch (error) {
    options.signal.throwIfAborted();
    throw error;
  } finally {
    options.signal.removeEventListener("abort", stop);
    ffmpeg.terminate();
  }
}

export async function exportProject(project: Project, options: ExportOptions): Promise<Blob> {
  if (options.format === "png" || options.format === "jpg") return exportStill(project, options);
  const duration = projectDuration(project);
  const { format } = options;
  const target = new BufferTarget();
  const output = new Output({ format: format === "webm" ? new WebMOutputFormat() : format === "wav" ? new WavOutputFormat() : new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const quality = QUALITIES[options.quality];
  const fps = format === "gif" ? Math.min(options.fps, 15) : options.fps;
  const canvas = document.createElement("canvas");
  canvas.height = even(options.height);
  canvas.width = even((options.height * project.width) / project.height);
  const ctx = canvas.getContext("2d", { alpha: false })!;

  let video: CanvasSource | undefined;
  if (format !== "wav") {
    const codec = await getFirstEncodableVideoCodec(format === "webm" ? ["vp9", "vp8", "av1"] : ["avc", "vp9", "av1"], { width: canvas.width, height: canvas.height, quality, frameRate: fps });
    if (!codec) throw new Error("This browser cannot encode video at this size. Choose a lower resolution or use a current version of Chrome, Edge, or Safari.");
    video = new CanvasSource(canvas, { codec, quality, keyFrameInterval: 2 });
    output.addVideoTrack(video, { frameRate: fps });
  }
  let audio: AudioBufferSource | undefined;
  if (format === "wav" || (format !== "gif" && audibleClips(project).length)) {
    if (format === "mp4" && !(await canEncodeAudio("aac"))) (await import("@mediabunny/aac-encoder")).registerAacEncoder();
    audio = format === "wav" ? new AudioBufferSource({ codec: "pcm-s16" }) : new AudioBufferSource({ codec: format === "webm" ? "opus" : "aac", quality: options.quality === "low" ? QUALITY_MEDIUM : QUALITY_HIGH });
    output.addAudioTrack(audio);
  }

  const readers = new Map<string, FrameReader>();
  const decoded = new Map<Blob, AudioBuffer>();
  const total = Math.max(1, Math.round(duration * fps));
  let mixed = 0;
  const mixUntil = async (time: number): Promise<void> => {
    while (audio && mixed < Math.min(time, duration)) {
      const end = Math.min(mixed + AUDIO_WINDOW, duration);
      await audio.add(await mixAudio(project, mixed, end, options, decoded));
      mixed = end;
    }
  };

  try {
    await output.start();
    for (let index = 0; video && index < total; index++) {
      options.signal.throwIfAborted();
      const time = index / fps;
      await mixUntil(time + 1);
      const frames = new Map<string, FrameSource | null>();
      const visible = visibleClips(project, time);
      for (const [id, reader] of readers) {
        if (visible.some((clip) => clip.id === id)) continue;
        reader.close();
        readers.delete(id);
      }
      for (const clip of visible) {
        if (clip.kind !== "video") continue;
        let reader = readers.get(clip.id);
        if (!reader) {
          const times: number[] = [];
          for (let frame = index; frame < total && isActive(clip, frame / fps); frame++) times.push(frame / fps);
          reader = await openReader(options.blob(clip.assetId!), clip, times);
          readers.set(clip.id, reader);
        }
        frames.set(clip.id, await reader.next(time));
      }
      drawProject(ctx, project, time, {
        clip: (clip) => (clip.kind === "video" ? (frames.get(clip.id) ?? null) : options.image(clip.assetId!)),
        asset: options.image,
      });
      await video.add(time, 1 / fps);
      if (index % 5 === 0) {
        options.onprogress((index / total) * (format === "gif" ? 0.8 : 0.98), `Rendering ${Math.round((index / total) * 100)}%`);
        await new Promise((resolve) => setTimeout(resolve));
      }
    }
    options.onprogress(format === "gif" ? 0.8 : 0.98, "Finishing…");
    await mixUntil(duration);
    options.signal.throwIfAborted();
    await output.finalize();
  } catch (error) {
    if (output.state === "started") await output.cancel();
    throw error;
  } finally {
    readers.forEach((reader) => reader.close());
  }
  const result = new Blob([target.buffer!], { type: format === "webm" ? "video/webm" : format === "wav" ? "audio/wav" : "video/mp4" });
  return format === "gif" ? toGif(result, fps, options) : result;
}
