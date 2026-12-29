import assert from "node:assert/strict";
import test from "node:test";
import {
  changeTransform, clipEnd, closeGaps, createClip, emptyProject, formatTime, freeStart, projectDuration, removeClip, setKeyframe, setSpeed,
  snap, sourceTime, splitClip, stretchAudio, trackWithRoom, transformAt, transitionAt, trimClip, volumeAt, zoomAt,
} from "../src/components/tools/video-editor/project.ts";

function sample() {
  const project = emptyProject();
  const track = project.tracks[0].id;
  project.assets = [{ id: "a", kind: "video", name: "a", duration: 10, width: 100, height: 100, hasAudio: true }];
  project.clips = [
    createClip("video", track, 0, 6, { id: "one", assetId: "a", offset: 2 }),
    createClip("video", track, 6, 4, { id: "two", assetId: "a" }),
  ];
  return { project, track };
}
const find = (project, id) => project.clips.find((clip) => clip.id === id);

test("splitting keeps timing, source position, speed, and motion", () => {
  const { project } = sample();
  project.clips[0] = setKeyframe(setKeyframe({ ...project.clips[0], speed: 0.5 }, 0, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }), 6, { x: 1, y: 0, scale: 1, rotation: 0, opacity: 1 });
  const before = transformAt(project.clips[0], 3).x;
  const { project: next, rightId } = splitClip(project, "one", 3);
  const right = find(next, rightId);
  assert.equal(clipEnd(find(next, "one")), 3);
  assert.equal(right.start, 3);
  assert.equal(right.duration, 3);
  assert.equal(right.offset, 3.5);
  assert.equal(transformAt(right, 3).x, before);
  assert.equal(transformAt(right, 6).x, 1);
  assert.equal(splitClip(project, "one", 0.01), null);
});

test("trimming stops at the source and at neighbors", () => {
  const { project } = sample();
  assert.equal(clipEnd(find(trimClip(project, "one", "end", 9), "one")), 6);
  const alone = { ...project, clips: [project.clips[0]] };
  assert.equal(clipEnd(find(trimClip(alone, "one", "end", 99), "one")), 8);
  const trimmed = find(trimClip(project, "one", "start", 1), "one");
  assert.deepEqual([trimmed.start, trimmed.offset, trimmed.duration], [1, 3, 5]);
  assert.equal(find(trimClip(project, "one", "start", -5), "one").start, 0);
});

test("ripple delete, gaps, speed, and free space", () => {
  const { project, track } = sample();
  assert.equal(find(removeClip(project, "one", true), "two").start, 0);
  assert.equal(find(removeClip(project, "one"), "two").start, 6);
  assert.equal(projectDuration(closeGaps(removeClip(project, "one"), track)), 4);
  const fast = setSpeed(project, "one", 2);
  assert.equal(find(fast, "one").duration, 3);
  assert.equal(find(fast, "two").start, 3);
  assert.equal(sourceTime(find(fast, "one"), 3), 8);
  assert.equal(freeStart(project.clips, track, 5, 2), 10);
  assert.equal(freeStart(project.clips, track, 12, 2), 12);
  const room = trackWithRoom(project, "text", 0, 3);
  assert.equal(room.project.tracks.length, 3);
  assert.equal(room.project.tracks[0].id, room.trackId);
});

test("fades, transitions, zoom, keyframes, and snapping", () => {
  const { project, track } = sample();
  const clip = { ...project.clips[0], fadeIn: 1, fadeOut: 2, volume: 0.5, enter: "fade", leave: "slide-left", transitionDuration: 1 };
  assert.equal(volumeAt(clip, 0.5), 0.25);
  assert.equal(volumeAt(clip, 3), 0.5);
  assert.equal(volumeAt(clip, 5), 0.25);
  assert.equal(transitionAt(clip, 0).opacity, 0);
  assert.equal(transitionAt(clip, 3).opacity, 1);
  assert.equal(transitionAt(clip, 5.5).x, 0.5);
  project.clips.push(createClip("zoom", track, 20, 3, { zoom: { scale: 2, x: 0.2, y: 0.3 } }));
  assert.equal(zoomAt(project, 21.5).scale, 2);
  assert.equal(zoomAt(project, 20).scale, 1);
  assert.equal(changeTransform(clip, 1, { x: 0.1 }).transform.x, 0.1);
  assert.equal(changeTransform(setKeyframe(clip, 0, clip.transform), 1, { x: 0.1 }).keyframes.length, 2);
  assert.equal(snap(1.04, [0, 1, 2], 0.05), 1);
  assert.equal(snap(1.2, [0, 1, 2], 0.05), 1.2);
  assert.equal(formatTime(3661.25), "1:01:01.2");
});

test("changing audio length keeps its pitch", () => {
  const rate = 48000;
  const tone = Float32Array.from({ length: rate * 2 }, (_, index) => Math.sin((2 * Math.PI * 440 * index) / rate));
  for (const speed of [0.5, 1.5, 2]) {
    const [out] = stretchAudio([tone], speed);
    assert.equal(out.length, Math.floor(tone.length / speed));
    let crossings = 0;
    for (let index = 1; index < out.length; index++) if (out[index - 1] < 0 && out[index] >= 0) crossings++;
    assert.ok(Math.abs(crossings / (out.length / rate) - 440) < 6, `${speed}: ${crossings / (out.length / rate)}`);
  }
});
