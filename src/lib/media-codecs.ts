export type AudioCodec = "aac" | "opus" | "mp3" | "vorbis";
export type VideoCodec = "h264" | "vp9";

// Codecs each container can hold. The first one is used for "auto" and for unsupported choices.
const AUDIO: Record<string, AudioCodec[]> = {
  webm: ["opus"],
  ogv: ["vorbis", "opus"],
  mkv: ["aac", "opus", "mp3"],
  mp4: ["aac", "opus", "mp3"],
  mov: ["aac", "mp3"],
  avi: ["mp3", "aac"],
  ts: ["aac", "mp3"],
};
const VIDEO: Record<string, VideoCodec[]> = {
  webm: ["vp9"],
  mkv: ["h264", "vp9"],
  mp4: ["h264", "vp9"],
  mov: ["h264"],
  ts: ["h264"],
  "3gp": ["h264"],
};

export const audioCodecs = (format: string): AudioCodec[] => AUDIO[format] ?? ["aac"];
export const videoCodecs = (format: string): VideoCodec[] => VIDEO[format] ?? [];

export const chooseAudioCodec = (format: string, wanted: string): AudioCodec => audioCodecs(format).find((codec) => codec === wanted) ?? audioCodecs(format)[0];
export const chooseVideoCodec = (format: string, wanted: string): VideoCodec | undefined => videoCodecs(format).find((codec) => codec === wanted) ?? videoCodecs(format)[0];

export const AUDIO_ENCODERS: Record<AudioCodec, string> = { aac: "aac", opus: "libopus", mp3: "libmp3lame", vorbis: "libvorbis" };
