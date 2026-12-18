// npm run check:panel (spec 0003, AC-7, Pure function checks).
// Checks the panel's visibility functions, groupCount, typeFieldLabel and the
// marker markup. Exits non zero if any check fails.
import { isDeepStrictEqual } from "node:util";
import {
  groupCount,
  groupKey,
  hideAll,
  showAll,
  showOnly,
  toggleType,
  typeFieldLabel,
  type GroupedLayer,
  type PointItem,
  type Visibility,
} from "../lib/features";
import type { HexColor, LayerConfig } from "../lib/layers";
import { parseLayerConfig } from "../lib/layers/validate";
import { validConfig } from "../lib/layers/validate.fixtures";
import { circleStyle, markerSvg } from "../lib/markers";

let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const throws = (fn: () => unknown): boolean => {
  try {
    fn();
  } catch {
    return true;
  }
  return false;
};

// Two fixture layers from validConfig. Both have a value "x", which proves
// the keys do not collide across layers.
const fixture = (
  name: string,
  values: string[],
  marker: "divIcon" | "circleMarker",
): LayerConfig => {
  const raw = structuredClone(validConfig);
  return parseLayerConfig({
    ...raw,
    name,
    marker,
    values: values.map((value, i) => ({
      value,
      label: `Label ${value}`,
      color: `#00000${i}`,
    })),
  });
};
const a = fixture("a", ["x", "y", "z"], "divIcon");
const b = fixture("b", ["x", "y"], "circleMarker");

const keys = (layer: LayerConfig) =>
  layer.values.map((v) => groupKey(layer.name, v.value));
const state = (aVals: boolean[], bVals: boolean[]): Visibility => ({
  ...Object.fromEntries(keys(a).map((k, i) => [k, aVals[i]])),
  ...Object.fromEntries(keys(b).map((k, i) => [k, bVals[i]])),
});
const layerOf = (vis: Visibility, layer: LayerConfig) =>
  keys(layer).map((k) => vis[k]);
const sameB = (before: Visibility, after: Visibility) =>
  keys(b).every((k) => Object.is(before[k], after[k]));

// toggleType
{
  const start = state([true, false, true], [true, false]);
  const copy = structuredClone(start);
  const once = toggleType(start, a, "x");
  check(
    isDeepStrictEqual(layerOf(once, a), [false, false, true]),
    "toggleType flips only a:x",
  );
  check(once["b:x"] === true && sameB(start, once), "toggleType keeps b:x");
  check(
    isDeepStrictEqual(toggleType(once, a, "x"), start),
    "toggleType twice gives the start state back",
  );
  check(isDeepStrictEqual(start, copy), "toggleType does not mutate its input");
  check(once !== start, "toggleType returns a new object");
}

// showOnly
for (const [name, start] of [
  ["all false", state([false, false, false], [true, false])],
  ["all true", state([true, true, true], [false, true])],
  ["a:y false before", state([true, false, true], [true, true])],
] as const) {
  const copy = structuredClone(start);
  const next = showOnly(start, a, "y");
  check(
    isDeepStrictEqual(layerOf(next, a), [false, true, false]),
    `showOnly(a, "y") from ${name} leaves only a:y`,
  );
  check(sameB(start, next), `showOnly from ${name} keeps every b:* key`);
  check(
    isDeepStrictEqual(start, copy),
    `showOnly from ${name} does not mutate its input`,
  );
}

// showAll and hideAll
{
  const start = state([true, false, true], [false, true]);
  const copy = structuredClone(start);
  const all = showAll(start, a);
  const none = hideAll(start, a);
  check(
    layerOf(all, a).every((v) => v === true),
    "showAll sets every a:* true",
  );
  check(
    layerOf(none, a).every((v) => v === false),
    "hideAll sets every a:* false",
  );
  check(sameB(start, all) && sameB(start, none), "showAll/hideAll keep b:*");
  check(all !== start && none !== start, "showAll/hideAll return new objects");
  check(isDeepStrictEqual(start, copy), "showAll/hideAll do not mutate input");
}

// Unknown value and missing key
{
  const start = state([true, true, true], [true, true]);
  check(
    toggleType(start, a, "nope") === start,
    "toggleType with an unknown value returns the same reference",
  );
  check(
    showOnly(start, a, "nope") === start,
    "showOnly with an unknown value returns the same reference",
  );
  const empty: Visibility = {};
  check(
    toggleType(empty, a, "x")["a:x"] === true,
    "a missing key counts as false, so toggleType sets it true",
  );
}

// groupCount
{
  const items = (n: number): PointItem[] =>
    Array.from({ length: n }, (_, i) => ({
      key: String(i),
      latlng: [0, 0],
      feature: { type: "Feature", geometry: null, properties: null },
    }));
  const data: GroupedLayer = {
    groups: new Map([
      ["x", items(2)],
      ["y", items(0)],
      ["z", items(5)],
    ]),
    skippedType: 0,
    skippedGeometry: 0,
  };
  check(
    groupCount(data, "x") === 2 &&
      groupCount(data, "y") === 0 &&
      groupCount(data, "z") === 5,
    "groupCount returns each group's length",
  );
  check(groupCount(data, "nope") === 0, "groupCount is 0 for an unknown value");
}

// typeFieldLabel
{
  const expected = a.fields.find((f) => f.name === a.typeField)?.label;
  check(
    expected !== undefined && typeFieldLabel(a) === expected,
    "typeFieldLabel returns the label of the typeField entry",
  );
  check(
    throws(() => typeFieldLabel({ ...a, typeField: "missing" })),
    "typeFieldLabel throws when typeField is not in fields",
  );
}

// markerSvg and circleStyle
{
  const c = "#123456" as HexColor;
  const cross = markerSvg("divIcon", c);
  check(cross.includes('viewBox="0 0 16 16"'), 'cross has viewBox="0 0 16 16"');
  check(
    cross.includes('stroke="#FFFFFF" stroke-width="6"'),
    "cross has the white halo stroke, width 6",
  );
  check(
    cross.includes(`stroke="${c}" stroke-width="3.5"`),
    "cross has the colour stroke, width 3.5",
  );
  check(cross.includes('d="M8 3v10M3 8h10"'), "cross has M8 3v10M3 8h10");
  check(cross.includes('aria-hidden="true"'), "svg is aria-hidden");
  const circle = markerSvg("circleMarker", c);
  check(circle.includes('r="6"'), 'circle has r="6"');
  check(
    markerSvg("divIcon", c) === cross &&
      markerSvg("circleMarker", c) === circle,
    "markerSvg gives the same string for the same input",
  );
  for (const bad of ["red", "#12345", '#123456"><script>']) {
    check(
      throws(() => markerSvg("divIcon", bad as HexColor)),
      `markerSvg throws for ${JSON.stringify(bad)}`,
    );
  }
  const style = circleStyle(c);
  check(
    circle.includes(`r="${style.radius}"`) &&
      circle.includes(`stroke-width="${style.weight}"`) &&
      circle.includes(`fill-opacity="${style.fillOpacity}"`) &&
      circle.includes(`fill="${style.fillColor}"`) &&
      circle.includes(`stroke="${style.color}"`),
    "circleStyle matches the numbers markerSvg writes",
  );
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll panel checks passed.");
