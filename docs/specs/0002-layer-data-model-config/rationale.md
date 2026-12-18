# 0002. Rationale: layer data model and shared layer config

## Context

Two programs in two languages describe the same layer: a Python script writes it into GeoServer, and a TypeScript app reads it back as GeoJSON and draws it. If each keeps its own field names, type values, or colours, they drift, and the symptom is silent: a filter that matches nothing, or a property that reads `undefined`. Spec 0001 already fixed the outline (one JSON per layer, static TS registry, Python reads JSON with stdlib, no hardcoded field names) and left the exact shape to this spec.

Forces:
- Python cannot import TS, and TS cannot read files at runtime (spec 0001). The only shared medium is a JSON file.
- JSON imports in TS lose literal types, so the type system alone cannot prove a config is valid.
- dBase limits field names to 10 characters, and GeoServer returns DBF field names as GeoJSON property names in the case they were written.
- The scope promises a second dataset by config, not code. The deferred layer catalog is the likely second user.
- 59 points, one internal demo. Anything heavier than a JSON file and a small validator is overhead.

## Options considered

### Option 1: one self describing JSON per layer, values as an ordered array, validated on both sides

Everything about a layer, including mapping, geometry columns, bounds, values, labels, colours, and marker, in `config/layers/<name>.json`. `values` is an array of `{ value, label, color }`. TS validates with a small hand written parser; Python validates the same rules.

**Pros**: one edit point; array order gives legend order; labels decoupled from raw data; no new dependency.
**Cons**: validation rules exist twice; config grows keys some readers ignore.

### Option 2: values as an object keyed by raw value, colours in a separate style file

`"values": { "Diagnosis Only": "#984EA3", ... }` in the layer file, or colours in `config/styles/<name>.json`.

**Pros**: shorter; an object keyed by value is a natural lookup.
**Cons**: object key order is a weak contract for legend order; no room for a label without nesting; a second file per layer breaks the "one new JSON" goal.

### Option 3: JSON Schema file plus a validation library on both sides

A `config/layer.schema.json`, validated by `ajv` in TS and `jsonschema` in Python.

**Pros**: one rule set, not two; editor autocomplete.
**Cons**: two new dependencies for a two key file; cross field rules (`typeField` is a field name, unique values) still need code; the TS type must still be kept in step with the schema.

## Rationale

Option 1 keeps the single source of truth with no new tooling, which fits a 59 point demo that will be ported into another project. The duplicated rules are a short, fixed list, and AC-3 and AC-7 test the same cases on each side, so drift is caught. Option 2 loses ordering and labels and splits the layer across files. Option 3 is the right move once there are several layers and a test runner; it is overkill now, and still needs code for the cross field rules.

Smaller calls:
- **Colours `#984EA3` / `#4DAF4A`** (engineer's pick): the ColorBrewer Set1 purple and green, distinct for most colour blind readers and readable on OSM tiles. Runner up: a deeper `#6A1B9A` / `#2E7D32`.
- **Marker `divIcon`** (engineer's pick): matches the dudumapper crosses, and the legend can reuse the same SVG. Runner up: `circleMarker`, simpler but no cross.
- **`bounds` in the layer JSON** (engineer's pick): a dataset outside Ethiopia then needs no code. Runner up: a constant in the script.
- **Lowercase field names enforced**: GeoJSON property case equals DBF case, so forcing lowercase removes a whole class of `undefined` lookups. Runner up: allow any case and document it.
- **`titleField` and `fields[].label`**: the info box must not hardcode `name`, and a second dataset's display name column will differ. Runner up: the first field is the title by convention, which is implicit and easy to break.
- **`fields[].type` fixed to `"C"`**: the key is present now so numeric types can be added later without changing the shape. Runner up: omit it and infer, which hides the schema.
- **Widths computed, not configured**: spec 0001 already decided this. Recorded, not reopened.
- **`parseLayerConfig` instead of a cast**: a cast hides a bad edit until something renders wrong; the parser fails the build with the key named. Runner up: `satisfies` with `as const` JSON, which TS does not support for JSON imports.
- **Registry as an array plus derived record**: duplicate names are detectable and order is explicit. Runner up: a record literal, which makes duplicates a silent overwrite.
