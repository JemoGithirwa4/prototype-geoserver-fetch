// npm run check:layers (spec 0002, AC-2 and AC-3).
// Loads the layer registry, checks lookups, and feeds every invalid fixture
// to parseLayerConfig. Exits non zero on the first failed check.
import { getLayer, layerList, layers } from "../lib/layers";
import { buildRegistry, parseLayerConfig } from "../lib/layers/validate";
import { invalidFixtures, validConfig } from "../lib/layers/validate.fixtures";

let failures = 0;
const check = (ok: boolean, what: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures++;
};
const throwsWith = (fn: () => unknown, needle: string): string | null => {
  try {
    fn();
  } catch (err) {
    if (err instanceof Error && err.message.includes(needle)) {
      return err.message;
    }
    return null;
  }
  return null;
};

// AC-2: registry
console.log("Registered layers:");
for (const layer of layerList) console.log(`  ${layer.name}`);
check(layerList.length > 0, "layerList is not empty");
check(layers.size === layerList.length, "layers map has one entry per layer");
for (const layer of layerList) {
  check(getLayer(layer.name) === layer, `getLayer("${layer.name}") is defined`);
}
for (const name of ["constructor", "toString", "__proto__"]) {
  check(getLayer(name) === undefined, `getLayer("${name}") is undefined`);
}

// AC-3: valid config comes back unchanged
const parsed = parseLayerConfig(structuredClone(validConfig));
check(
  JSON.stringify(parsed) === JSON.stringify(validConfig),
  "valid fixture parses unchanged",
);

// AC-3: every invalid fixture throws naming its key path
for (const fixture of invalidFixtures) {
  const message = throwsWith(
    () => parseLayerConfig(fixture.config),
    `: ${fixture.path}: `,
  );
  check(
    message !== null,
    `${fixture.case} -> ${message ?? `no error naming "${fixture.path}"`}`,
  );
}

// AC-3: duplicate layer names
const dup = throwsWith(
  () => buildRegistry([validConfig, structuredClone(validConfig)]),
  "duplicate layer name",
);
check(dup !== null, `duplicate layer name -> ${dup ?? "did not throw"}`);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll layer checks passed.");
