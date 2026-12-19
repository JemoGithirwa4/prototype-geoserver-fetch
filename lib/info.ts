// Info box content and lookup (feature 7, spec 0002 Value sourcing).
// Framework free. Every field name and label comes from the LayerConfig.
import {
  groupKey,
  type GroupedLayer,
  type PointItem,
  type Visibility,
} from "./features";
import type { LayerConfig } from "./layers";
import type { LatLng } from "./map";

/** The selected feature: its layer and its PointItem.key. */
export interface Selection {
  layerName: string;
  key: string;
}

export interface InfoRow {
  label: string;
  value: string;
}

export interface InfoContent {
  title: string;
  rows: InfoRow[];
}

/** Shown for a property that is missing, null or an empty string. */
export const MISSING_VALUE = "—";

/** Fixed UI label for the coordinates row (not a layer field). */
export const COORDINATES_LABEL = "Coordinates";

/** "lat, lon" at 5 decimals. */
export const formatLatLng = ([lat, lon]: LatLng): string =>
  `${lat.toFixed(5)}, ${lon.toFixed(5)}`;

function propertyText(item: PointItem, name: string): string {
  const raw = item.feature.properties?.[name];
  if (raw === undefined || raw === null) return MISSING_VALUE;
  const text = String(raw).trim();
  return text === "" ? MISSING_VALUE : text;
}

/**
 * Heading = properties[titleField]. Then one row per fields[] entry in
 * order, skipping titleField; the typeField row shows the values[] label.
 * Last, the coordinates. `item.latlng` comes from geometry.coordinates
 * [lon, lat] (lib/features.ts), so it is already [lat, lon].
 */
export function infoContent(layer: LayerConfig, item: PointItem): InfoContent {
  const rows: InfoRow[] = [];
  for (const field of layer.fields) {
    if (field.name === layer.titleField) continue;
    let value = propertyText(item, field.name);
    if (field.name === layer.typeField) {
      value = layer.values.find((v) => v.value === value)?.label ?? value;
    }
    rows.push({ label: field.label, value });
  }
  rows.push({ label: COORDINATES_LABEL, value: formatLatLng(item.latlng) });
  return { title: propertyText(item, layer.titleField), rows };
}

/**
 * The selected item if it is drawn: found by key in a type group that is
 * visible. Null otherwise (hidden type, or key not in this layer's data).
 */
export function findVisibleItem(
  layer: LayerConfig,
  data: GroupedLayer,
  visibility: Visibility,
  key: string,
): PointItem | null {
  for (const v of layer.values) {
    if (!visibility[groupKey(layer.name, v.value)]) continue;
    const item = data.groups.get(v.value)?.find((i) => i.key === key);
    if (item) return item;
  }
  return null;
}
