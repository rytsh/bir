import { ALL_FORMATS, AudioBufferSink, BlobSource, CanvasSink, Input } from "mediabunny";
import { makeId } from "./project.ts";
import type { Asset, AssetKind } from "./types.ts";

export const PEAKS_PER_SECOND = 40;

export interface AssetPreview {
  peaks?: number[];
  thumbs?: { time: number; url: string }[];
}

export const openInput = (blob: Blob): Input => new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) });

export function kindOf(file: File): AssetKind | null {
  if (/^image\//.test(file.type)) return "image";
  if (/^audio\//.test(file.type)) return "audio";
  if (/^video\//.test(file.type)) return "video";
  if (/\.(mkv|mov|m4v|ts|avi)$/i.test(file.name)) return "video";
  if (/\.(flac|opus|m4a)$/i.test(file.name)) return "audio";
  return null;
}

export async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

function readElement(url: string, kind: "video" | "audio"): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const element = document.createElement(kind);
    element.preload = "metadata";
    element.onerror = () => reject(new Error("the browser cannot play this format"));
    element.onloadedmetadata = () =>
      resolve({
        duration: element.duration,
        width: element instanceof HTMLVideoElement ? element.videoWidth : 0,
        height: element instanceof HTMLVideoElement ? element.videoHeight : 0,
      });
    element.src = url;
  });
}

export async function readAsset(file: File, kind: AssetKind, url: string): Promise<Asset> {
  const asset: Asset = { id: makeId(), kind, name: file.name, duration: 0, width: 0, height: 0, hasAudio: kind === "audio" };
  if (kind === "image") {
    const image = await loadImage(url);
    // An SVG without a size reports zero.
    return { ...asset, width: image.naturalWidth || 512, height: image.naturalHeight || 512 };
  }
  const element = await readElement(url, kind);
  Object.assign(asset, element);
  try {
    const input = openInput(file);
    const [first, end, audio] = await Promise.all([input.getFirstTimestamp(), input.computeDuration(), input.getPrimaryAudioTrack()]);
    asset.hasAudio = Boolean(audio);
    // Recordings often have no duration in their header, so the packets decide.
    if (!Number.isFinite(asset.duration) || asset.duration <= 0) asset.duration = end - Math.max(0, first);
    input.dispose();
  } catch {
    asset.hasAudio = true;
  }
  if (!Number.isFinite(asset.duration) || asset.duration <= 0) throw new Error("its duration could not be read");
  if (kind === "video" && !asset.width) return { ...asset, kind: "audio", hasAudio: true };
  return asset;
}

/** Loudest sample per slice, scaled so the loudest part of the file is 1. */
export async function readPeaks(blob: Blob, duration: number): Promise<number[]> {
  const peaks = new Array<number>(Math.max(1, Math.ceil(duration * PEAKS_PER_SECOND))).fill(0);
  const input = openInput(blob);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) return [];
    const first = Math.max(0, await input.getFirstTimestamp());
    for await (const { buffer, timestamp } of new AudioBufferSink(track).buffers()) {
      const samples = buffer.getChannelData(0);
      for (let index = 0; index < samples.length; index += 4) {
        const slot = Math.floor((timestamp - first + index / buffer.sampleRate) * PEAKS_PER_SECOND);
        const level = Math.abs(samples[index]!);
        if (slot >= 0 && slot < peaks.length && level > peaks[slot]!) peaks[slot] = level;
      }
    }
  } finally {
    input.dispose();
  }
  const loudest = peaks.reduce((max, value) => Math.max(max, value), 0.01);
  return peaks.map((value) => value / loudest);
}

export async function readThumbs(blob: Blob, duration: number): Promise<{ time: number; url: string }[]> {
  const input = openInput(blob);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) return [];
    const first = Math.max(0, await input.getFirstTimestamp());
    const count = Math.min(40, Math.max(2, Math.ceil(duration)));
    const times = Array.from({ length: count }, (_, index) => (index / count) * duration);
    const sink = new CanvasSink(track, { height: 72, poolSize: 1 });
    const thumbs: { time: number; url: string }[] = [];
    for await (const frame of sink.canvasesAtTimestamps(times.map((time) => first + time))) {
      const time = times[thumbs.length]!;
      if (!frame) {
        thumbs.push({ time, url: "" });
        continue;
      }
      const canvas = document.createElement("canvas");
      canvas.width = frame.canvas.width;
      canvas.height = frame.canvas.height;
      canvas.getContext("2d")!.drawImage(frame.canvas, 0, 0);
      thumbs.push({ time, url: canvas.toDataURL("image/jpeg", 0.6) });
    }
    return thumbs.filter((thumb) => thumb.url);
  } finally {
    input.dispose();
  }
}
