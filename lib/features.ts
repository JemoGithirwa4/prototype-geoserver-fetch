// Group a layer's features by its type field (spec 0002, Value sourcing).
// Framework free. Every field name comes from the LayerConfig.
import type { LayerConfig } from "./layers";
import type { LatLng } from "./map";
import type { WfsFeature } from "./wfs";

export interface PointItem {
  key: string;
  latlng: LatLng;
  feature: WfsFeature;
}

export interface GroupedLayer {
  /** One entry per `values[].value`, in config order. */
  groups: ReadonlyMap<string, readonly PointItem[]>;
  /** Features whose type is not in `values` (spec 0002 expects none). */
  skippedType: number;
  /** Features without a usable Point geometry. */
  skippedGeometry: number;
}

/** Key for one type value of one layer: the LayerGroup key and visibility key. */
export const groupKey = (layerName: string, value: string): string =>
  `${layerName}:${value}`;

/** Visibility per `groupKey`. Feature 6 flips these from the panel. */
export type Visibility = Readonly<Record<string, boolean>>;

export function initialVisibility(layers: readonly LayerConfig[]): Visibility {
  const vis: Record<string, boolean> = {};
  for (const layer of layers) {
    for (const v of layer.values) vis[groupKey(layer.name, v.value)] = true;
  }
  return vis;
}

function pointLatLng(feature: WfsFeature): LatLng | null {
  const g = feature.geometry;
  if (g?.type !== "Point" || !Array.isArray(g.coordinates)) return null;
  // WFS 1.0.0 returns [lon, lat] for EPSG:4326 (spec 0001).
  const [lon, lat] = g.coordinates as unknown[];
  if (typeof lon !== "number" || typeof lat !== "number") return null;
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  return [lat, lon];
}

export function groupFeatures(
  layer: LayerConfig,
  features: readonly WfsFeature[],
): GroupedLayer {
  const groups = new Map<string, PointItem[]>(
    layer.values.map((v) => [v.value, []]),
  );
  let skippedType = 0;
  let skippedGeometry = 0;

  features.forEach((feature, i) => {
    const type = feature.properties?.[layer.typeField];
    const bucket = typeof type === "string" ? groups.get(type) : undefined;
    if (!bucket) {
      skippedType += 1;
      return;
    }
    const latlng = pointLatLng(feature);
    if (!latlng) {
      skippedGeometry += 1;
      return;
    }
    bucket.push({ key: String(feature.id ?? i), latlng, feature });
  });

  return { groups, skippedType, skippedGeometry };
}

// Panel actions (spec 0003). Each returns a new object, touches only this
// layer's keys, and counts a missing key as false. A value not in
// layer.values returns `vis` unchanged (same reference).

const hasValue = (layer: LayerConfig, value: string): boolean =>
  layer.values.some((v) => v.value === value);

/** Set every value of the layer to the result of `pick`. */
function setLayer(
  vis: Visibility,
  layer: LayerConfig,
  pick: (value: string) => boolean,
): Visibility {
  const next: Record<string, boolean> = { ...vis };
  for (const v of layer.values)
    next[groupKey(layer.name, v.value)] = pick(v.value);
  return next;
}

export function toggleType(
  vis: Visibility,
  layer: LayerConfig,
  value: string,
): Visibility {
  if (!hasValue(layer, value)) return vis;
  const key = groupKey(layer.name, value);
  return { ...vis, [key]: !vis[key] };
}

export function showOnly(
  vis: Visibility,
  layer: LayerConfig,
  value: string,
): Visibility {
  if (!hasValue(layer, value)) return vis;
  return setLayer(vis, layer, (v) => v === value);
}

export const showAll = (vis: Visibility, layer: LayerConfig): Visibility =>
  setLayer(vis, layer, () => true);

export const hideAll = (vis: Visibility, layer: LayerConfig): Visibility =>
  setLayer(vis, layer, () => false);

/** Number of drawn features of one type. */
export const groupCount = (data: GroupedLayer, value: string): number =>
  data.groups.get(value)?.length ?? 0;

/** Label of the fields[] entry named by typeField (the panel's legend). */
export function typeFieldLabel(layer: LayerConfig): string {
  const field = layer.fields.find((f) => f.name === layer.typeField);
  if (!field) {
    throw new Error(
      `layer ${layer.name}: typeField ${layer.typeField} is not in fields`,
    );
  }
  return field.label;
}
