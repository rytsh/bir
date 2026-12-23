import assert from "node:assert/strict";
import test from "node:test";
import { distanceBetween, elevationProfile, parseGeoFile, toGeoJson, toGpx, trackStats } from "../src/lib/geo-tracks.ts";

const GPX = `<?xml version="1.0"?><gpx version="1.1"><metadata><name>A &amp; B</name></metadata><wpt lat="52" lon="4"><name>Start</name></wpt><trk><name>T</name><trkseg>
<trkpt lat="52" lon="4"><ele>0</ele><time>2026-01-01T00:00:00Z</time></trkpt><trkpt lat="52.001" lon="4"><ele>2</ele><time>2026-01-01T00:00:20Z</time></trkpt>
<trkpt lat="52.002" lon="4"><ele>10</ele><time>2026-01-01T00:00:40Z</time></trkpt><trkpt lat="52.002" lon="4"><ele>4</ele><time>2026-01-01T00:01:40Z</time></trkpt></trkseg></trk></gpx>`;

test("GPX statistics", () => {
  const file = parseGeoFile(GPX);
  assert.equal(file.name, "A & B");
  const stats = trackStats(file.tracks[0]);
  assert.ok(Math.abs(stats.distance - 222.39) < 0.1);
  assert.deepEqual([stats.ascent, stats.descent, stats.duration, stats.movingTime, stats.points], [10, 6, 100, 40, 4]);
  assert.ok(Math.abs(stats.maxSpeed - 5.56) < 0.01);
});

test("both formats keep the data", () => {
  const file = parseGeoFile(GPX);
  assert.deepEqual(parseGeoFile(toGpx(file)), file);
  const again = parseGeoFile(toGeoJson(file));
  assert.deepEqual(again.tracks[0].segments, file.tracks[0].segments);
  assert.deepEqual(again.waypoints, file.waypoints);
});

test("GeoJSON geometry types", () => {
  const file = parseGeoFile(JSON.stringify({ type: "GeometryCollection", geometries: [
    { type: "Point", coordinates: [4, 52] }, { type: "MultiPoint", coordinates: [[1, 2], [3, 4]] },
    { type: "MultiLineString", coordinates: [[[0, 0], [1, 1]], [[2, 2], [3, 3]]] },
    { type: "MultiPolygon", coordinates: [[[[0, 0], [1, 0], [1, 1], [0, 0]]], [[[5, 5], [6, 5], [6, 6], [5, 5]]]] },
  ] }));
  assert.equal(file.waypoints.length, 3);
  assert.deepEqual(file.tracks.map((track) => [track.kind, track.segments.length]), [["line", 2], ["polygon", 1], ["polygon", 1]]);
  assert.equal(parseGeoFile('{"type":"Feature","geometry":{"type":"Point","coordinates":[1,2]},"properties":null}').waypoints[0].lat, 2);
});

test("bad files are explained", () => {
  assert.throws(() => parseGeoFile("<a/>"), /not a GPX/);
  assert.throws(() => parseGeoFile('{"a":1}'), /not GeoJSON/);
  assert.throws(() => parseGeoFile('{"type":"Point","coordinates":[4,152]}'), /longitude first/);
  assert.throws(() => parseGeoFile('{"type":"FeatureCollection","features":[]}'), /no tracks/);
});

test("large profiles are thinned and keep the peak", () => {
  const segment = Array.from({ length: 50000 }, (_, index) => ({ lat: index / 1e5, lon: 0, elevation: index === 777 ? 999 : 1 }));
  const profile = elevationProfile({ name: "", kind: "track", segments: [segment] });
  assert.ok(profile.length <= 1005);
  assert.ok(profile.some((point) => point.elevation === 999));
  assert.ok(Math.abs(distanceBetween({ lat: 0, lon: 179.5 }, { lat: 0, lon: -179.5 }) - 111195) < 10);
});
