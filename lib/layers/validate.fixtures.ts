// Invalid layer configs for `npm run check:layers` (spec 0002, AC-3).
// One fixture per invalid case in Key invariants. Each must make
// parseLayerConfig throw an Error whose message contains `path`.
// Exempt from the AC-5 literal grep.

type Json = Record<string, unknown>;

export const validConfig = {
  name: "health_facilities",
  title: "Ethiopia health facilities",
  description:
    "Health facilities offering viral load (VL) testing, by VL facility type.",
  source: "data/Ethiopia_healthfacilities.csv",
  geometry: { lon: "New_Longitude", lat: "New_Latitude" },
  bounds: { south: 3, north: 15, west: 33, east: 48 },
  fields: [
    { column: "Hospital", name: "name", type: "C", label: "Facility" },
    {
      column: "VL_Facility_Type",
      name: "vl_type",
      type: "C",
      label: "VL facility type",
    },
  ],
  titleField: "name",
  typeField: "vl_type",
  values: [
    { value: "Diagnosis Only", label: "Diagnosis Only", color: "#984EA3" },
    {
      value: "Diagnosis and Treatment",
      label: "Diagnosis and Treatment",
      color: "#4DAF4A",
    },
  ],
  marker: "divIcon",
};

export interface InvalidFixture {
  case: string;
  path: string;
  config: Json;
}

type Draft = typeof validConfig;

// Deep copy of the valid config, then one change.
const variant = (change: (c: Draft) => void): Json => {
  const copy = structuredClone(validConfig);
  change(copy);
  return copy;
};

export const invalidFixtures: InvalidFixture[] = [
  {
    case: "bad name",
    path: "name",
    config: variant((c) => (c.name = "Health-Facilities")),
  },
  {
    case: "field name over 10 chars",
    path: "fields[1].name",
    config: variant((c) => (c.fields[1].name = "vl_type_long")),
  },
  {
    case: "uppercase field name",
    path: "fields[0].name",
    config: variant((c) => (c.fields[0].name = "Name")),
  },
  {
    case: "duplicate field name",
    path: "fields[1].name",
    config: variant((c) => (c.fields[1].name = "name")),
  },
  {
    case: "typeField not in fields",
    path: "typeField",
    config: variant((c) => (c.typeField = "kind")),
  },
  {
    case: "titleField not in fields",
    path: "titleField",
    config: variant((c) => (c.titleField = "title")),
  },
  {
    case: "empty values",
    path: "values",
    config: variant((c) => (c.values = [])),
  },
  {
    case: "duplicate value",
    path: "values[1].value",
    config: variant((c) => (c.values[1].value = c.values[0].value)),
  },
  {
    case: "untrimmed value",
    path: "values[0].value",
    config: variant((c) => (c.values[0].value = " Diagnosis Only")),
  },
  {
    case: "colour not #RRGGBB",
    path: "values[1].color",
    config: variant((c) => (c.values[1].color = "#4DAF4")),
  },
  {
    case: "south >= north",
    path: "bounds.south",
    config: variant((c) => (c.bounds.south = 15)),
  },
  {
    case: "west >= east",
    path: "bounds.west",
    config: variant((c) => (c.bounds.west = 50)),
  },
  {
    case: "latitude out of range",
    path: "bounds.north",
    config: variant((c) => (c.bounds.north = 95)),
  },
  {
    case: "unknown marker",
    path: "marker",
    config: variant((c) => (c.marker = "pin")),
  },
  {
    case: "field type other than C",
    path: "fields[0].type",
    config: variant((c) => (c.fields[0].type = "N")),
  },
  {
    case: "geometry column also mapped",
    path: "fields[0].column",
    config: variant((c) => (c.fields[0].column = "New_Latitude")),
  },
  {
    case: "missing required key",
    path: "title",
    config: Object.fromEntries(
      Object.entries(validConfig).filter(([key]) => key !== "title"),
    ),
  },
];
