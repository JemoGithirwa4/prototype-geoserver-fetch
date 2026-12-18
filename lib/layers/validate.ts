// Runtime check for config/layers/<name>.json (spec 0002, Key invariants).
// JSON imports widen literal types, so the registry passes every import
// through parseLayerConfig instead of casting. Framework free.
// Error format: `layer config <name>: <key path>: <problem>`.
import type { LayerConfig } from "./types";

const LAYER_NAME = /^[a-z][a-z0-9_]{0,29}$/;
const FIELD_NAME = /^[a-z][a-z0-9_]{0,9}$/;
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const MARKERS = ["divIcon", "circleMarker"];
const FIELD_TYPES = ["C"];

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function parseLayerConfig(raw: unknown): LayerConfig {
  const label =
    isObj(raw) && typeof raw.name === "string" && raw.name !== ""
      ? raw.name
      : "<unnamed>";
  const fail = (path: string, problem: string): never => {
    throw new Error(`layer config ${label}: ${path}: ${problem}`);
  };

  const obj = (v: unknown, path: string): Obj => {
    if (v === undefined) fail(path, "missing");
    if (!isObj(v)) fail(path, "must be an object");
    return v as Obj;
  };
  const str = (v: unknown, path: string): string => {
    if (v === undefined) fail(path, "missing");
    if (typeof v !== "string" || v === "") {
      fail(path, "must be a non empty string");
    }
    return v as string;
  };
  const num = (v: unknown, path: string): number => {
    if (v === undefined) fail(path, "missing");
    if (typeof v !== "number" || !Number.isFinite(v)) {
      fail(path, "must be a finite number");
    }
    return v as number;
  };
  const arr = (v: unknown, path: string): unknown[] => {
    if (v === undefined) fail(path, "missing");
    if (!Array.isArray(v)) fail(path, "must be an array");
    if ((v as unknown[]).length === 0) fail(path, "must not be empty");
    return v as unknown[];
  };

  const root = obj(raw, "(root)");

  const name = str(root.name, "name");
  if (!LAYER_NAME.test(name)) fail("name", `must match ${LAYER_NAME}`);
  str(root.title, "title");
  str(root.description, "description");
  str(root.source, "source");

  const geometry = obj(root.geometry, "geometry");
  const lon = str(geometry.lon, "geometry.lon");
  const lat = str(geometry.lat, "geometry.lat");

  const bounds = obj(root.bounds, "bounds");
  const south = num(bounds.south, "bounds.south");
  const north = num(bounds.north, "bounds.north");
  const west = num(bounds.west, "bounds.west");
  const east = num(bounds.east, "bounds.east");
  if (south < -90 || south > 90) fail("bounds.south", "must be in [-90, 90]");
  if (north < -90 || north > 90) fail("bounds.north", "must be in [-90, 90]");
  if (west < -180 || west > 180) fail("bounds.west", "must be in [-180, 180]");
  if (east < -180 || east > 180) fail("bounds.east", "must be in [-180, 180]");
  if (south >= north) fail("bounds.south", "must be less than bounds.north");
  if (west >= east) fail("bounds.west", "must be less than bounds.east");

  const fieldNames = new Set<string>();
  arr(root.fields, "fields").forEach((f, i) => {
    const p = `fields[${i}]`;
    const field = obj(f, p);
    const column = str(field.column, `${p}.column`);
    const fname = str(field.name, `${p}.name`);
    const type = str(field.type, `${p}.type`);
    str(field.label, `${p}.label`);
    if (!FIELD_NAME.test(fname)) fail(`${p}.name`, `must match ${FIELD_NAME}`);
    if (fieldNames.has(fname)) fail(`${p}.name`, `duplicate field "${fname}"`);
    fieldNames.add(fname);
    if (!FIELD_TYPES.includes(type)) fail(`${p}.type`, `must be "C"`);
    if (column === lon || column === lat) {
      fail(`${p}.column`, `"${column}" is already a geometry column`);
    }
  });

  const titleField = str(root.titleField, "titleField");
  if (!fieldNames.has(titleField)) {
    fail("titleField", `"${titleField}" is not a fields[].name`);
  }
  const typeField = str(root.typeField, "typeField");
  if (!fieldNames.has(typeField)) {
    fail("typeField", `"${typeField}" is not a fields[].name`);
  }

  const values = new Set<string>();
  arr(root.values, "values").forEach((v, i) => {
    const p = `values[${i}]`;
    const entry = obj(v, p);
    const value = str(entry.value, `${p}.value`);
    str(entry.label, `${p}.label`);
    const color = str(entry.color, `${p}.color`);
    if (value !== value.trim()) fail(`${p}.value`, "must be trimmed");
    if (values.has(value)) fail(`${p}.value`, `duplicate value "${value}"`);
    values.add(value);
    if (!HEX_COLOR.test(color)) fail(`${p}.color`, "must be #RRGGBB");
  });

  const marker = str(root.marker, "marker");
  if (!MARKERS.includes(marker)) {
    fail("marker", `must be one of ${MARKERS.join(", ")}`);
  }

  // Every key is checked above, so the raw object is a LayerConfig.
  return root as unknown as LayerConfig;
}

export function buildRegistry(raws: unknown[]): LayerConfig[] {
  const seen = new Set<string>();
  return raws.map((raw) => {
    const config = parseLayerConfig(raw);
    if (seen.has(config.name)) {
      throw new Error(`duplicate layer name: ${config.name}`);
    }
    seen.add(config.name);
    return config;
  });
}
