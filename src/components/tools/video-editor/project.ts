import type { Asset, Clip, ClipKind, Keyframe, Look, Project, TextStyle, Track, TrackKind, Transform, Transition } from "./types.ts";

export const MIN_CLIP = 0.1;
export const DEFAULT_LOOK: Look = { brightness: 1, contrast: 1, saturation: 1, hue: 0, sepia: 0, grayscale: 0, blur: 0 };
export const DEFAULT_TRANSFORM: Transform = { x: 0.5, y: 0.5, scale: 1, rotation: 0, opacity: 1 };

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
export const makeId = (): string => Math.random().toString(36).slice(2, 11);
export const clipEnd = (clip: Clip): number => clip.start + clip.duration;
export const trackKindOf = (kind: ClipKind): TrackKind => (kind === "audio" ? "audio" : "visual");
export const isActive = (clip: Clip, time: number): boolean => time >= clip.start - 1e-6 && time < clipEnd(clip) - 1e-6;
export const sourceTime = (clip: Clip, time: number): number => clip.offset + clamp(time - clip.start, 0, clip.duration) * clip.speed;
export const projectDuration = (project: Project): number => project.clips.reduce((end, clip) => Math.max(end, clipEnd(clip)), 0);

export function createTrack(kind: TrackKind): Track {
  return { id: makeId(), kind, hidden: false, muted: false, locked: false };
}

export function emptyProject(): Project {
  return {
    width: 1920,
    height: 1080,
    fps: 30,
    background: { kind: "solid", color: "#000000", color2: "#38bdf8", angle: 135, assetId: null, blur: 0 },
    assets: [],
    tracks: [createTrack("visual"), createTrack("audio")],
    clips: [],
  };
}

export function createClip(kind: ClipKind, trackId: string, start: number, duration: number, values: Partial<Clip> = {}): Clip {
  return {
    id: makeId(),
    trackId,
    kind,
    assetId: null,
    name: kind,
    start,
    duration,
    offset: 0,
    speed: 1,
    volume: 1,
    fadeIn: 0,
    fadeOut: 0,
    transform: { ...DEFAULT_TRANSFORM },
    keyframes: [],
    crop: { left: 0, top: 0, right: 0, bottom: 0 },
    look: { ...DEFAULT_LOOK },
    flipX: false,
    blend: "source-over",
    radius: 0,
    shadow: 0,
    frame: "none",
    enter: "none",
    leave: "none",
    transitionDuration: 0.5,
    text: null,
    zoom: null,
    ...values,
  };
}

export function createText(values: Partial<TextStyle> = {}): TextStyle {
  return {
    content: "Your text",
    font: "Inter",
    size: 80,
    weight: 700,
    italic: false,
    align: "center",
    color: "#ffffff",
    stroke: "#000000",
    strokeWidth: 0,
    background: "#000000",
    backgroundOpacity: 0,
    width: 0.8,
    shadow: true,
    animation: "none",
    ...values,
  };
}

const onTrack = (clips: Clip[], trackId: string, ignoreId?: string): Clip[] =>
  clips.filter((clip) => clip.trackId === trackId && clip.id !== ignoreId).sort((a, b) => a.start - b.start);

export function isFree(clips: Clip[], trackId: string, start: number, duration: number, ignoreId?: string): boolean {
  return start >= 0 && onTrack(clips, trackId, ignoreId).every((clip) => start + duration <= clip.start + 1e-4 || start >= clipEnd(clip) - 1e-4);
}

/** The closest start to the wanted one where the clip does not overlap others on the track. */
export function freeStart(clips: Clip[], trackId: string, start: number, duration: number, ignoreId?: string): number {
  const wanted = Math.max(0, start);
  if (isFree(clips, trackId, wanted, duration, ignoreId)) return wanted;
  const others = onTrack(clips, trackId, ignoreId);
  const options = [0, ...others.flatMap((clip) => [clipEnd(clip), clip.start - duration])].filter((value) => isFree(clips, trackId, value, duration, ignoreId));
  return options.reduce((best, value) => (Math.abs(value - wanted) < Math.abs(best - wanted) ? value : best), options[0]!);
}

export function updateClip(project: Project, id: string, change: Partial<Clip> | ((clip: Clip) => Clip)): Project {
  return { ...project, clips: project.clips.map((clip) => (clip.id !== id ? clip : typeof change === "function" ? change(clip) : { ...clip, ...change })) };
}

const ease = (value: number): number => value * value * (3 - 2 * value);
const mix = (from: number, to: number, amount: number): number => from + (to - from) * amount;

/** Position of a clip at a project time, including its keyframes. */
export function transformAt(clip: Clip, time: number): Transform {
  const frames = clip.keyframes;
  if (!frames.length) return clip.transform;
  const at = time - clip.start;
  const next = frames.findIndex((frame) => frame.time >= at);
  if (next === 0) return frames[0]!;
  if (next === -1) return frames[frames.length - 1]!;
  const from = frames[next - 1]!;
  const to = frames[next]!;
  const amount = ease(clamp((at - from.time) / Math.max(to.time - from.time, 1e-4), 0, 1));
  return {
    x: mix(from.x, to.x, amount),
    y: mix(from.y, to.y, amount),
    scale: mix(from.scale, to.scale, amount),
    rotation: mix(from.rotation, to.rotation, amount),
    opacity: mix(from.opacity, to.opacity, amount),
  };
}

export function setKeyframe(clip: Clip, time: number, transform: Transform): Clip {
  const { x, y, scale, rotation, opacity } = transform;
  const at = clamp(time - clip.start, 0, clip.duration);
  const frame: Keyframe = { time: at, x, y, scale, rotation, opacity };
  return { ...clip, keyframes: [...clip.keyframes.filter((item) => Math.abs(item.time - at) > 0.03), frame].sort((a, b) => a.time - b.time) };
}

/** Moves a clip in the picture. Once a clip is animated, a change records a keyframe. */
export function changeTransform(clip: Clip, time: number, change: Partial<Transform>): Clip {
  const next = { ...transformAt(clip, time), ...change };
  if (clip.keyframes.length) return setKeyframe(clip, time, next);
  const { x, y, scale, rotation, opacity } = next;
  return { ...clip, transform: { x, y, scale, rotation, opacity } };
}

function cutKeyframes(clip: Clip, from: number, to: number): Keyframe[] {
  if (!clip.keyframes.length) return [];
  const inside = clip.keyframes.filter((frame) => frame.time > from + 0.03 && frame.time < to - 0.03);
  const edge = (time: number): Keyframe => {
    const { x, y, scale, rotation, opacity } = transformAt(clip, clip.start + time);
    return { time, x, y, scale, rotation, opacity };
  };
  return [edge(from), ...inside, edge(to)].map((frame) => ({ ...frame, time: frame.time - from }));
}

export function splitClip(project: Project, id: string, time: number): { project: Project; rightId: string } | null {
  const clip = project.clips.find((item) => item.id === id);
  if (!clip) return null;
  const at = time - clip.start;
  if (at < MIN_CLIP || clip.duration - at < MIN_CLIP) return null;
  const left: Clip = { ...clip, duration: at, fadeOut: 0, leave: "none", keyframes: cutKeyframes(clip, 0, at) };
  const right: Clip = {
    ...clip,
    id: makeId(),
    start: time,
    duration: clip.duration - at,
    offset: clip.offset + at * clip.speed,
    fadeIn: 0,
    enter: "none",
    keyframes: cutKeyframes(clip, at, clip.duration),
  };
  return { project: { ...project, clips: project.clips.flatMap((item) => (item.id === id ? [left, right] : [item])) }, rightId: right.id };
}

/** Drags one edge to a time, staying inside the source and off the neighboring clips. */
export function trimClip(project: Project, id: string, edge: "start" | "end", time: number): Project {
  const clip = project.clips.find((item) => item.id === id);
  if (!clip) return project;
  const others = onTrack(project.clips, clip.trackId, id);
  const asset = project.assets.find((item) => item.id === clip.assetId);
  const timed = asset && asset.kind !== "image" ? asset.duration : Infinity;
  const end = clipEnd(clip);
  if (edge === "start") {
    const before = Math.max(0, ...others.filter((item) => item.start < clip.start).map(clipEnd));
    const earliest = timed === Infinity ? 0 : clip.start - clip.offset / clip.speed;
    const start = clamp(time, Math.max(before, earliest), end - MIN_CLIP);
    const shift = start - clip.start;
    return updateClip(project, id, {
      start,
      duration: end - start,
      offset: timed === Infinity ? 0 : Math.max(0, clip.offset + shift * clip.speed),
      keyframes: clip.keyframes.map((frame) => ({ ...frame, time: frame.time - shift })).filter((frame) => frame.time >= 0),
    });
  }
  const after = Math.min(Infinity, ...others.filter((item) => item.start > clip.start).map((item) => item.start));
  const latest = clip.start + (timed - clip.offset) / clip.speed;
  return updateClip(project, id, { duration: clamp(time, clip.start + MIN_CLIP, Math.min(after, latest)) - clip.start });
}

function shiftAfter(project: Project, trackId: string, from: number, amount: number, ignoreId: string): Project {
  return { ...project, clips: project.clips.map((clip) => (clip.trackId === trackId && clip.id !== ignoreId && clip.start >= from - 1e-4 ? { ...clip, start: Math.max(0, clip.start + amount) } : clip)) };
}

export function removeClip(project: Project, id: string, ripple = false): Project {
  const clip = project.clips.find((item) => item.id === id);
  if (!clip) return project;
  const next = ripple ? shiftAfter(project, clip.trackId, clipEnd(clip), -clip.duration, id) : project;
  return { ...next, clips: next.clips.filter((item) => item.id !== id) };
}

/** Changes speed and moves later clips on the track so the edit stays joined up. */
export function setSpeed(project: Project, id: string, speed: number): Project {
  const clip = project.clips.find((item) => item.id === id);
  if (!clip) return project;
  const value = clamp(speed, 0.25, 4);
  const ratio = clip.speed / value;
  const duration = clip.duration * ratio;
  const next = shiftAfter(project, clip.trackId, clipEnd(clip), duration - clip.duration, id);
  return updateClip(next, id, { speed: value, duration, keyframes: clip.keyframes.map((frame) => ({ ...frame, time: frame.time * ratio })) });
}

export function closeGaps(project: Project, trackId: string): Project {
  let at = 0;
  const starts = new Map<string, number>();
  for (const clip of onTrack(project.clips, trackId)) {
    starts.set(clip.id, at);
    at += clip.duration;
  }
  return { ...project, clips: project.clips.map((clip) => (starts.has(clip.id) ? { ...clip, start: starts.get(clip.id)! } : clip)) };
}

/** Finds a track with room at this time, or adds one in front. */
export function trackWithRoom(project: Project, kind: ClipKind, start: number, duration: number): { project: Project; trackId: string } {
  const trackKind = trackKindOf(kind);
  const tracks = project.tracks.filter((track) => track.kind === trackKind && !track.locked);
  const bottom = project.tracks.findLast((track) => track.kind === "visual");
  // Overlays stay off the bottom visual track, which holds the main footage.
  const usable = tracks.filter((track) => trackKind === "audio" || track !== bottom).findLast((track) => isFree(project.clips, track.id, start, duration));
  if (usable) return { project, trackId: usable.id };
  const track = createTrack(trackKind);
  return { project: { ...project, tracks: trackKind === "visual" ? [track, ...project.tracks] : [...project.tracks, track] }, trackId: track.id };
}

/** Volume with fades applied. */
export function volumeAt(clip: Clip, time: number): number {
  const at = time - clip.start;
  if (at < 0 || at > clip.duration) return 0;
  const fadeIn = clip.fadeIn > 0 ? clamp(at / clip.fadeIn, 0, 1) : 1;
  const fadeOut = clip.fadeOut > 0 ? clamp((clip.duration - at) / clip.fadeOut, 0, 1) : 1;
  return clip.volume * Math.min(fadeIn, fadeOut);
}

export interface TransitionState {
  opacity: number;
  /** Offsets as a fraction of the canvas. */
  x: number;
  y: number;
  scale: number;
  /** Visible share from the left edge. */
  reveal: number;
}

export function transitionAt(clip: Clip, time: number): TransitionState {
  const state: TransitionState = { opacity: 1, x: 0, y: 0, scale: 1, reveal: 1 };
  const length = Math.min(clip.transitionDuration, clip.duration / 2);
  if (length <= 0) return state;
  const apply = (kind: Transition, progress: number): void => {
    if (kind === "none" || progress >= 1) return;
    const amount = ease(clamp(progress, 0, 1));
    if (kind === "fade" || kind === "zoom") state.opacity *= amount;
    if (kind === "zoom") state.scale *= 0.6 + amount * 0.4;
    if (kind === "slide-left") state.x += 1 - amount;
    if (kind === "slide-right") state.x -= 1 - amount;
    if (kind === "slide-up") state.y += 1 - amount;
    if (kind === "slide-down") state.y -= 1 - amount;
    if (kind === "wipe") state.reveal = Math.min(state.reveal, amount);
  };
  apply(clip.enter, (time - clip.start) / length);
  apply(clip.leave, (clipEnd(clip) - time) / length);
  return state;
}

/** Zoom clips ease in, hold, and ease back out. */
export function zoomAt(project: Project, time: number): { scale: number; x: number; y: number } {
  const hidden = new Set(project.tracks.filter((track) => track.hidden).map((track) => track.id));
  const clip = project.clips.find((item) => item.kind === "zoom" && item.zoom && !hidden.has(item.trackId) && isActive(item, time));
  if (!clip?.zoom) return { scale: 1, x: 0.5, y: 0.5 };
  const ramp = Math.min(0.6, clip.duration / 3);
  const amount = ease(clamp(Math.min(time - clip.start, clipEnd(clip) - time) / ramp, 0, 1));
  return { scale: 1 + (clip.zoom.scale - 1) * amount, x: clip.zoom.x, y: clip.zoom.y };
}

export function snapPoints(project: Project, ignoreId: string, playhead: number): number[] {
  return [0, playhead, ...project.clips.filter((clip) => clip.id !== ignoreId).flatMap((clip) => [clip.start, clipEnd(clip)])];
}

export function snap(value: number, points: number[], threshold: number): number {
  const best = points.reduce((near, point) => (Math.abs(point - value) < Math.abs(near - value) ? point : near), Infinity);
  return Math.abs(best - value) <= threshold ? best : value;
}

export function removeAsset(project: Project, id: string): Project {
  return {
    ...project,
    assets: project.assets.filter((asset) => asset.id !== id),
    clips: project.clips.filter((clip) => clip.assetId !== id),
    background: project.background.assetId === id ? { ...project.background, kind: "solid", assetId: null } : project.background,
  };
}

export const getAsset = (project: Project, id: string | null): Asset | undefined => project.assets.find((asset) => asset.id === id);

/** Seconds between ruler labels so that they stay readable at any zoom. */
export function rulerStep(pixelsPerSecond: number): number {
  return [0.1, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((step) => step * pixelsPerSecond >= 70) ?? 1800;
}

export function formatTime(seconds: number, decimals = 1): string {
  const unit = 10 ** decimals;
  const total = Math.floor(Math.max(0, seconds) * unit + 1e-6);
  const whole = Math.floor(total / unit);
  const pad = (value: number): string => String(value).padStart(2, "0");
  const hours = Math.floor(whole / 3600);
  const base = `${hours ? `${hours}:${pad(Math.floor(whole / 60) % 60)}` : Math.floor(whole / 60)}:${pad(whole % 60)}`;
  return decimals ? `${base}.${String(total % unit).padStart(decimals, "0")}` : base;
}

/** Changes the length of audio without changing its pitch, by overlapping similar pieces (WSOLA). */
export function stretchAudio(channels: Float32Array[], speed: number): Float32Array[] {
  const input = channels[0];
  if (!input || speed === 1) return channels;
  const size = 2048;
  const hop = size / 2;
  const reach = 480;
  const length = Math.max(1, Math.floor(input.length / speed));
  const output = channels.map(() => new Float32Array(length));
  let previous = 0;
  for (let index = 0; index * hop < length; index++) {
    const ideal = Math.round(index * hop * speed);
    let position = ideal;
    if (index > 0) {
      const follow = previous + hop;
      let best = -Infinity;
      for (let shift = -reach; shift <= reach; shift += 6) {
        const candidate = ideal + shift;
        if (candidate < 0) continue;
        let score = 0;
        for (let sample = 0; sample < hop; sample += 6) score += (input[candidate + sample] ?? 0) * (input[follow + sample] ?? 0);
        if (score > best) {
          best = score;
          position = candidate;
        }
      }
    }
    for (let sample = 0; sample < size; sample++) {
      const target = index * hop + sample;
      if (target >= length) break;
      const weight = index === 0 && sample < hop ? 1 : 0.5 - 0.5 * Math.cos((2 * Math.PI * sample) / size);
      channels.forEach((channel, number) => (output[number]![target]! += (channel[position + sample] ?? 0) * weight));
    }
    previous = position;
  }
  return output;
}
