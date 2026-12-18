// Static layer registry (spec 0002). To add a layer: one import line and one
// array entry below. Relative imports so lib/ ports without the @/ alias.
import type { LayerConfig } from "./types";
import { buildRegistry } from "./validate";
import healthFacilities from "../../config/layers/health_facilities.json";

export const layerList: readonly LayerConfig[] = buildRegistry([
  healthFacilities,
]);
// A Map, not a plain object, so getLayer("toString") and friends are undefined.
export const layers: ReadonlyMap<string, LayerConfig> = new Map(
  layerList.map((l) => [l.name, l]),
);
export const getLayer = (name: string): LayerConfig | undefined =>
  layers.get(name);
export type {
  LayerConfig,
  LayerField,
  TypeValue,
  MarkerKind,
  HexColor,
} from "./types";
