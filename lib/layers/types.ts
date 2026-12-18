// Shape of one config/layers/<name>.json file. Framework free.
export type HexColor = `#${string}`;
export type MarkerKind = "divIcon" | "circleMarker";

export interface LayerField {
  column: string; // CSV header (upload only)
  name: string; // Shapefile field = GeoJSON property, ^[a-z][a-z0-9_]{0,9}$
  type: "C";
  label: string;
}

export interface TypeValue {
  value: string; // exact trimmed data value
  label: string;
  color: HexColor; // #RRGGBB
}

export interface LayerConfig {
  name: string; // ^[a-z][a-z0-9_]{0,29}$
  title: string;
  description: string;
  source: string;
  geometry: { lon: string; lat: string };
  bounds: { south: number; north: number; west: number; east: number };
  fields: LayerField[];
  titleField: string;
  typeField: string;
  values: TypeValue[];
  marker: MarkerKind;
}
