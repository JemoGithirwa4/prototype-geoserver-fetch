// Typed access to config/map.json (basemap + initial view). Framework free.
import raw from "@/config/map.json";

export type LatLng = [lat: number, lng: number];

export interface MapConfig {
  basemap: {
    tileUrl: string;
    attribution: string;
    maxZoom: number;
  };
  view: {
    center: LatLng;
    zoom: number;
  };
}

export const mapConfig: MapConfig = {
  basemap: raw.basemap,
  view: {
    center: [raw.view.center[0], raw.view.center[1]],
    zoom: raw.view.zoom,
  },
};
