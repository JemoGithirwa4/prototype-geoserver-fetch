// npm run check:info (feature 7, info box content).
// Checks infoContent, formatLatLng and findVisibleItem from lib/info.ts.
// Exits non zero if any check fails.
import { isDeepStrictEqual } from "node:util";
import {
  groupFeatures,
  groupKey,
  initialVisibility,
  type Visibility,
} from "../lib/features";
import {
  COORDINATES_LABEL,
  findVisibleItem,
  formatLatLng,
  infoContent,
  MISSING_VALUE,
} from "../lib/info";
import type { LayerConfig } from "../lib/layers";
import { parseLayerConfig } from "../lib/layers/validate";
import { validConfig } from "../lib/layers/validate.fixtures";
import type { WfsFeature } from "../lib/wfs";

let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};

// A fixture unlike the real config: titleField sits in the middle of
// fields[], the type field comes first, and value labels differ from values.
const layer: LayerConfig = parseLayerConfig({
  ...structuredClone(validConfig),
  name: "info_fixture",
  fields: [
    { column: "Kind", name: "kind", type: "C", label: "Kind label" },
    { column: "Title", name: "title", type: "C", label: "Title label" },
    { column: "Region", name: "region", type: "C", label: "Region label" },
  ],
  titleField: "title",
  typeField: "kind",
  values: [
    { value: "p", label: "Label P", color: "#000001" },
    { value: "q", label: "Label Q", color: "#000002" },
  ],
});

const feature = (
  id: string,
  coordinates: unknown,
  properties: Record<string, unknown> | null,
): WfsFeature => ({
  type: "Feature",
  id,
  geometry: { type: "Point", coordinates },
  properties,
});

const features: WfsFeature[] = [
  feature("f.1", [38.123456, 9.987654], {
    kind: "p",
    title: "  First  ",
    region: "North",
  }),
  feature("f.2", [40, 7], { kind: "q", title: "Second" }),
  feature("f.3", [-0.000004, -1.5], { kind: "q", title: "", region: null }),
];
const data = groupFeatures(layer, features);
const item = (key: string) => {
  for (const items of data.groups.values()) {
    const found = items.find((i) => i.key === key);
    if (found) return found;
  }
  throw new Error(`fixture item ${key} not found`);
};

// Field order, titleField skipped, type label, coordinates last
{
  const content = infoContent(layer, item("f.1"));
  check(
    content.title === "First",
    "heading is properties[titleField], trimmed",
  );
  check(
    isDeepStrictEqual(
      content.rows.map((r) => r.label),
      ["Kind label", "Region label", COORDINATES_LABEL],
    ),
    "rows follow fields[] order, skip titleField, end with coordinates",
  );
  check(
    content.rows[0].value === "Label P",
    "typeField row shows the values[] label, not the raw value",
  );
  check(content.rows[1].value === "North", "row value is properties[name]");
}

// Coordinates: [lon, lat] in, "lat, lon" out, 5 decimals
{
  check(
    formatLatLng([9.987654, 38.123456]) === "9.98765, 38.12346",
    "formatLatLng gives lat, lon at 5 decimals",
  );
  check(
    infoContent(layer, item("f.1")).rows.at(-1)?.value === "9.98765, 38.12346",
    "geometry [lon, lat] shows as lat, lon",
  );
  check(
    infoContent(layer, item("f.2")).rows.at(-1)?.value === "7.00000, 40.00000",
    "whole numbers keep 5 decimals",
  );
  check(
    infoContent(layer, item("f.3")).rows.at(-1)?.value === "-1.50000, -0.00000",
    "negative coordinates keep their sign",
  );
}

// Missing, null and empty properties show MISSING_VALUE
{
  const second = infoContent(layer, item("f.2"));
  check(
    second.rows[1].value === MISSING_VALUE,
    "missing property shows MISSING_VALUE",
  );
  const third = infoContent(layer, item("f.3"));
  check(third.title === MISSING_VALUE, "empty title shows MISSING_VALUE");
  check(
    third.rows[1].value === MISSING_VALUE,
    "null property shows MISSING_VALUE",
  );
  const bare = {
    ...item("f.1"),
    feature: { ...item("f.1").feature, properties: null },
  };
  const none = infoContent(layer, bare);
  check(
    none.title === MISSING_VALUE &&
      none.rows.slice(0, -1).every((r) => r.value === MISSING_VALUE),
    "null properties object shows MISSING_VALUE everywhere",
  );
}

// findVisibleItem
{
  const all = initialVisibility([layer]);
  check(
    findVisibleItem(layer, data, all, "f.2")?.key === "f.2",
    "findVisibleItem finds a visible item by key",
  );
  check(
    findVisibleItem(layer, data, all, "nope") === null,
    "findVisibleItem is null for an unknown key",
  );
  const hideQ: Visibility = { ...all, [groupKey(layer.name, "q")]: false };
  check(
    findVisibleItem(layer, data, hideQ, "f.2") === null,
    "findVisibleItem is null when the item's type is hidden",
  );
  check(
    findVisibleItem(layer, data, hideQ, "f.1")?.key === "f.1",
    "hiding one type keeps the other type's items",
  );
  check(
    findVisibleItem(layer, data, {}, "f.1") === null,
    "a missing visibility key counts as hidden",
  );
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll info checks passed.");
