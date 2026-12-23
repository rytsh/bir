import { XMLBuilder, XMLParser, XMLValidator } from "fast-xml-parser";

export interface TrackPoint {
  lat: number;
  lon: number;
  elevation?: number;
  time?: number;
}

export interface Track {
  name: string;
  kind: "track" | "route" | "line" | "polygon";
  /** Separate parts are not connected to each other. */
  segments: TrackPoint[][];
}

export interface Waypoint extends TrackPoint {
  name: string;
  description: string;
}

export interface GeoFile {
  name: string;
  tracks: Track[];
  waypoints: Waypoint[];
}

export interface TrackStats {
  distance: number;
  ascent?: number;
  descent?: number;
  minElevation?: number;
  maxElevation?: number;
  start?: number;
  end?: number;
  duration?: number;
  movingTime?: number;
  maxSpeed?: number;
  points: number;
}

export interface ProfilePoint extends TrackPoint {
  /** Meters from the start. */
  distance: number;
}

type Dict = Record<string, unknown>;

const isDict = (value: unknown): value is Dict => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (value === undefined || value === null || value === "" ? [] : Array.isArray(value) ? value : [value]);
const string = (value: unknown): string => (isDict(value) ? string(value["#text"]) : value === undefined || value === null ? "" : String(value).trim());

function createPoint(lat: number, lon: number, elevation?: number, time?: number): TrackPoint {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 540) throw new Error(`Invalid coordinates: ${lat}, ${lon}. GeoJSON uses longitude first.`);
  return {
    lat, lon,
    ...(elevation !== undefined && Number.isFinite(elevation) ? { elevation } : {}),
    ...(time !== undefined && Number.isFinite(time) ? { time } : {}),
  };
}

// ---------------------------------------------------------------------------
// GPX
// ---------------------------------------------------------------------------

export function parseGpx(source: string): GeoFile {
  const valid = XMLValidator.validate(source);
  if (valid !== true) throw new Error(`The XML is not valid: ${valid.err.msg} (line ${valid.err.line})`);
  const document = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", removeNSPrefix: true, parseTagValue: false, parseAttributeValue: false }).parse(source) as Dict;
  if (!isDict(document.gpx)) throw new Error("This XML file is not a GPX file.");
  const gpx = document.gpx;
  const point = (value: unknown): TrackPoint => {
    const node = isDict(value) ? value : {};
    const elevation = string(node.ele);
    const time = string(node.time);
    return createPoint(Number(node["@lat"] ?? NaN), Number(node["@lon"] ?? NaN), elevation ? Number(elevation) : undefined, time ? Date.parse(time) : undefined);
  };
  const tracks: Track[] = [];
  for (const [index, value] of list(gpx.trk).entries()) {
    const track = isDict(value) ? value : {};
    const segments = list(track.trkseg).filter(isDict).map((segment) => list(segment.trkpt).map(point)).filter((segment) => segment.length);
    if (segments.length) tracks.push({ name: string(track.name) || `Track ${index + 1}`, kind: "track", segments });
  }
  for (const [index, value] of list(gpx.rte).entries()) {
    const route = isDict(value) ? value : {};
    const points = list(route.rtept).map(point);
    if (points.length) tracks.push({ name: string(route.name) || `Route ${index + 1}`, kind: "route", segments: [points] });
  }
  const waypoints = list(gpx.wpt).map((value): Waypoint => ({ ...point(value), name: string((value as Dict).name), description: string((value as Dict).desc) || string((value as Dict).cmt) }));
  return { name: string(isDict(gpx.metadata) ? gpx.metadata.name : "") || string(gpx.name), tracks, waypoints };
}

export function toGpx(file: GeoFile): string {
  const point = (item: TrackPoint): Dict => ({
    "@lat": item.lat, "@lon": item.lon,
    ...(item.elevation === undefined ? {} : { ele: item.elevation }),
    ...(item.time === undefined ? {} : { time: new Date(item.time).toISOString() }),
  });
  const builder = new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: "@", format: true, suppressEmptyNode: true });
  return `<?xml version="1.0" encoding="UTF-8"?>\n${builder.build({ gpx: {
    "@version": "1.1", "@creator": "1.tools", "@xmlns": "http://www.topografix.com/GPX/1/1",
    ...(file.name ? { metadata: { name: file.name } } : {}),
    wpt: file.waypoints.map((item) => ({ ...point(item), ...(item.name ? { name: item.name } : {}), ...(item.description ? { desc: item.description } : {}) })),
    rte: file.tracks.filter((track) => track.kind === "route").map((track) => ({ name: track.name, rtept: track.segments.flat().map(point) })),
    trk: file.tracks.filter((track) => track.kind !== "route").map((track) => ({ name: track.name, trkseg: track.segments.map((segment) => ({ trkpt: segment.map(point) })) })),
  } })}`;
}

// ---------------------------------------------------------------------------
// GeoJSON
// ---------------------------------------------------------------------------

export function parseGeoJson(source: string): GeoFile {
  const data: unknown = JSON.parse(source);
  const file: GeoFile = { name: isDict(data) ? string(data.name) : "", tracks: [], waypoints: [] };
  const position = (value: unknown, time?: unknown): TrackPoint => {
    if (!Array.isArray(value) || value.length < 2) throw new Error("A GeoJSON position needs a longitude and a latitude.");
    return createPoint(Number(value[1]), Number(value[0]), value[2] === undefined ? undefined : Number(value[2]), time === undefined ? undefined : typeof time === "number" ? time : Date.parse(String(time)));
  };
  const visit = (value: unknown, properties: Dict): void => {
    if (value === null) return;
    if (!isDict(value)) throw new Error("This is not a valid GeoJSON file.");
    const name = string(properties.name ?? properties.title);
    const coordinates = list(value.coordinates);
    const add = (kind: Track["kind"], segments: TrackPoint[][]): void => {
      const filled = segments.filter((segment) => segment.length);
      if (filled.length) file.tracks.push({ name: name || `${kind === "polygon" ? "Area" : "Line"} ${file.tracks.length + 1}`, kind, segments: filled });
    };
    const point = (item: unknown): void => void file.waypoints.push({ ...position(item), name, description: string(properties.description ?? properties.desc) });
    const times = isDict(properties.coordinateProperties) ? properties.coordinateProperties.times : properties.coordTimes;
    switch (value.type) {
      case "FeatureCollection":
        list(value.features).forEach((feature) => visit(feature, {}));
        break;
      case "Feature":
        visit(value.geometry ?? null, isDict(value.properties) ? value.properties : {});
        break;
      case "GeometryCollection":
        list(value.geometries).forEach((geometry) => visit(geometry, properties));
        break;
      case "Point":
        if (coordinates.length) point(coordinates);
        break;
      case "MultiPoint":
        coordinates.forEach(point);
        break;
      case "LineString":
        add("line", [coordinates.map((item, index) => position(item, list(times)[index]))]);
        break;
      case "MultiLineString":
        add("line", coordinates.map((line, part) => list(line).map((item, index) => position(item, list(list(times)[part])[index]))));
        break;
      case "Polygon":
        add("polygon", coordinates.map((ring) => list(ring).map((item) => position(item))));
        break;
      case "MultiPolygon":
        coordinates.forEach((polygon) => add("polygon", list(polygon).map((ring) => list(ring).map((item) => position(item)))));
        break;
      default:
        throw new Error("This JSON file is not GeoJSON.");
    }
  };
  visit(data, {});
  return file;
}

export function toGeoJson(file: GeoFile): string {
  const position = (point: TrackPoint): number[] => [point.lon, point.lat, ...(point.elevation === undefined ? [] : [point.elevation])];
  const feature = (geometry: Dict, properties: Dict): Dict => ({ type: "Feature", properties, geometry });
  return JSON.stringify({
    type: "FeatureCollection",
    ...(file.name ? { name: file.name } : {}),
    features: [
      ...file.waypoints.map((point) => feature({ type: "Point", coordinates: position(point) }, { name: point.name, ...(point.description ? { description: point.description } : {}) })),
      ...file.tracks.map((track) => {
        const single = track.segments.length === 1 && track.kind !== "polygon";
        const coordinates = track.segments.map((segment) => segment.map(position));
        const times = track.segments.map((segment) => segment.map((point) => (point.time === undefined ? null : new Date(point.time).toISOString())));
        const hasTimes = times.every((segment) => segment.every(Boolean));
        return feature(
          { type: track.kind === "polygon" ? "Polygon" : single ? "LineString" : "MultiLineString", coordinates: single ? coordinates[0] : coordinates },
          { name: track.name, ...(hasTimes && track.kind !== "polygon" ? { coordinateProperties: { times: single ? times[0] : times } } : {}) },
        );
      }),
    ],
  }, null, 2) + "\n";
}

export function parseGeoFile(source: string): GeoFile {
  const text = source.replace(/^\uFEFF/, "").trim();
  if (!text) throw new Error("The file is empty.");
  const file = text.startsWith("<") ? parseGpx(text) : parseGeoJson(text);
  if (!file.tracks.length && !file.waypoints.length) throw new Error("The file has no tracks, routes, or points.");
  return file;
}

// ---------------------------------------------------------------------------
// Measurements
// ---------------------------------------------------------------------------

export function distanceBetween(a: TrackPoint, b: TrackPoint): number {
  const radians = Math.PI / 180;
  const latitude = Math.sin(((b.lat - a.lat) * radians) / 2);
  const longitude = Math.sin(((b.lon - a.lon) * radians) / 2);
  const value = latitude ** 2 + Math.cos(a.lat * radians) * Math.cos(b.lat * radians) * longitude ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(value)));
}

/** GPS height is noisy, so changes under this many meters are ignored. */
const ELEVATION_THRESHOLD = 3;
const MOVING_SPEED = 0.5;

export function trackStats(track: Track): TrackStats {
  const stats: TrackStats = { distance: 0, points: 0 };
  let ascent = 0;
  let descent = 0;
  let moving = 0;
  let maxSpeed = 0;
  for (const segment of track.segments) {
    stats.points += segment.length;
    let reference: number | undefined;
    let windowStart = 0;
    let windowDistance = 0;
    const steps: number[] = [0];
    for (const [index, point] of segment.entries()) {
      if (point.elevation !== undefined) {
        stats.minElevation = Math.min(stats.minElevation ?? Infinity, point.elevation);
        stats.maxElevation = Math.max(stats.maxElevation ?? -Infinity, point.elevation);
        reference ??= point.elevation;
        const change = point.elevation - reference;
        if (Math.abs(change) >= ELEVATION_THRESHOLD) {
          if (change > 0) ascent += change;
          else descent -= change;
          reference = point.elevation;
        }
      }
      if (point.time !== undefined) {
        stats.start = Math.min(stats.start ?? Infinity, point.time);
        stats.end = Math.max(stats.end ?? -Infinity, point.time);
      }
      if (index === 0) continue;
      const previous = segment[index - 1]!;
      const step = distanceBetween(previous, point);
      steps.push(step);
      stats.distance += step;
      windowDistance += step;
      if (point.time === undefined || previous.time === undefined) continue;
      const seconds = (point.time - previous.time) / 1000;
      if (seconds > 0 && step / seconds >= MOVING_SPEED) moving += seconds;
      // Top speed over at least 10 seconds, so one bad GPS point does not decide it
      while (windowStart + 1 < index && point.time - (segment[windowStart + 1]!.time ?? 0) >= 10000) windowDistance -= steps[++windowStart]!;
      const windowSeconds = (point.time - (segment[windowStart]!.time ?? point.time)) / 1000;
      if (windowSeconds >= 10) maxSpeed = Math.max(maxSpeed, windowDistance / windowSeconds);
    }
  }
  if (stats.minElevation !== undefined) {
    stats.ascent = ascent;
    stats.descent = descent;
  }
  if (stats.start !== undefined && stats.end !== undefined && stats.end > stats.start) {
    stats.duration = (stats.end - stats.start) / 1000;
    stats.movingTime = moving;
    if (maxSpeed) stats.maxSpeed = maxSpeed;
  }
  return stats;
}

/** Points with elevation, thinned out for drawing while keeping highs and lows. */
export function elevationProfile(track: Track, limit: number = 1000): ProfilePoint[] {
  const points: ProfilePoint[] = [];
  let distance = 0;
  for (const segment of track.segments) {
    for (const [index, point] of segment.entries()) {
      if (index) distance += distanceBetween(segment[index - 1]!, point);
      if (point.elevation !== undefined) points.push({ ...point, distance });
    }
  }
  if (points.length <= limit) return points;
  const size = points.length / (limit / 2);
  const result: ProfilePoint[] = [points[0]!];
  for (let start = 0; start < points.length; start += size) {
    const bucket = points.slice(Math.floor(start), Math.floor(start + size));
    if (!bucket.length) continue;
    const low = bucket.reduce((best, point) => (point.elevation! < best.elevation! ? point : best));
    const high = bucket.reduce((best, point) => (point.elevation! > best.elevation! ? point : best));
    result.push(...(low.distance <= high.distance ? [low, high] : [high, low]));
  }
  result.push(points.at(-1)!);
  return result.filter((point, index) => index === 0 || point !== result[index - 1]);
}
