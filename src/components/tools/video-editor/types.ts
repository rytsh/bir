export type AssetKind = "video" | "audio" | "image";
export type ClipKind = AssetKind | "text" | "zoom";
export type TrackKind = "visual" | "audio";
export type Transition = "none" | "fade" | "slide-left" | "slide-right" | "slide-up" | "slide-down" | "zoom" | "wipe";
export type TextAnimation = "none" | "typewriter" | "words";
export type FrameStyle = "none" | "browser" | "window" | "phone";
export type ExportFormat = "mp4" | "webm" | "gif" | "wav" | "png" | "jpg";
export type ExportQuality = "low" | "medium" | "high" | "very-high";

/** Details of an imported file. The file itself lives outside the project, so undo steps stay small. */
export interface Asset {
  id: string;
  kind: AssetKind;
  name: string;
  duration: number;
  width: number;
  height: number;
  hasAudio: boolean;
}

export interface Transform {
  /** Center, as a fraction of the canvas. */
  x: number;
  y: number;
  /** 1 fits the media inside the canvas. */
  scale: number;
  rotation: number;
  opacity: number;
}

export interface Keyframe extends Transform {
  /** Seconds from the start of the clip. */
  time: number;
}

export interface Crop {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Look {
  brightness: number;
  contrast: number;
  saturation: number;
  hue: number;
  sepia: number;
  grayscale: number;
  blur: number;
}

export interface TextStyle {
  content: string;
  font: string;
  /** Pixels on a canvas whose shorter side is 1080. */
  size: number;
  weight: number;
  italic: boolean;
  align: "left" | "center" | "right";
  color: string;
  stroke: string;
  strokeWidth: number;
  background: string;
  backgroundOpacity: number;
  /** Fraction of the canvas width at which lines wrap. */
  width: number;
  shadow: boolean;
  animation: TextAnimation;
}

export interface Clip {
  id: string;
  trackId: string;
  kind: ClipKind;
  assetId: string | null;
  name: string;
  start: number;
  duration: number;
  /** Where the clip starts inside its source, in seconds. */
  offset: number;
  speed: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
  transform: Transform;
  keyframes: Keyframe[];
  crop: Crop;
  look: Look;
  flipX: boolean;
  blend: GlobalCompositeOperation;
  radius: number;
  shadow: number;
  frame: FrameStyle;
  enter: Transition;
  leave: Transition;
  transitionDuration: number;
  text: TextStyle | null;
  zoom: { scale: number; x: number; y: number } | null;
}

export interface Track {
  id: string;
  kind: TrackKind;
  hidden: boolean;
  muted: boolean;
  locked: boolean;
}

export interface Background {
  kind: "solid" | "gradient" | "image";
  color: string;
  color2: string;
  angle: number;
  assetId: string | null;
  blur: number;
}

export interface Project {
  width: number;
  height: number;
  fps: number;
  background: Background;
  assets: Asset[];
  /** Top of the list is drawn in front. Audio tracks come last. */
  tracks: Track[];
  clips: Clip[];
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  /** How much an active zoom enlarges the box. */
  zoom: number;
}

export interface FrameSource {
  image: CanvasImageSource;
  width: number;
  height: number;
}
