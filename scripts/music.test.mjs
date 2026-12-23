import assert from "node:assert/strict";
import test from "node:test";
import { detectPitch, frequencyToNote, midiName, nearestString, tapTempo, TUNINGS } from "../src/lib/music.ts";

test("pitch detection is accurate on every string, with harmonics", () => {
  for (const sampleRate of [44100, 48000]) for (const midi of new Set(TUNINGS.flatMap((tuning) => tuning.strings))) {
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const samples = Float32Array.from({ length: 4096 }, (_, i) => [1, 0.8, 0.5, 0.3].reduce((sum, gain, k) => sum + 0.2 * gain * Math.sin((2 * Math.PI * frequency * (k + 1) * i) / sampleRate + k), 0));
    const note = frequencyToNote(detectPitch(samples, sampleRate).frequency);
    assert.equal(note.midi, midi);
    assert.ok(Math.abs(note.cents) < 3, `${midiName(midi)}: ${note.cents}`);
  }
});

test("silence and noise have no pitch", () => {
  assert.equal(detectPitch(new Float32Array(4096), 48000), null);
  let seed = 1;
  const noise = Float32Array.from({ length: 4096 }, () => ((seed = (seed * 48271) % 2147483647) / 2147483647) - 0.5);
  assert.equal(detectPitch(noise, 48000), null);
});

test("notes, strings, and tapping", () => {
  assert.equal(midiName(69), "A4");
  assert.equal(nearestString(100, [40, 45, 50]), 45);
  assert.equal(tapTempo([0, 500, 1000]), 120);
  assert.equal(tapTempo([0, 500, 9000]), null);
  assert.equal(tapTempo([0, 500, 9000, 10000]), 60);
});
