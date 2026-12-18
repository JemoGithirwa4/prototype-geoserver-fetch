"use client";

import "leaflet/dist/leaflet.css";
import { MapContainer, TileLayer } from "react-leaflet";
import type { Visibility } from "@/lib/features";
import type { LayerConfig } from "@/lib/layers";
import { mapConfig } from "@/lib/map";
import LayerFeatures from "./LayerFeatures";
import type { LayerState } from "./useLayerData";

interface Props {
  layers: readonly LayerConfig[];
  states: Readonly<Record<string, LayerState>>;
  visibility: Visibility;
}

// Leaflet needs `window`, so this is only ever loaded through MapClient (ssr: false).
// No state of its own: data and visibility come from MapClient.
export default function MapView({ layers, states, visibility }: Props) {
  const { basemap, view } = mapConfig;

  return (
    <MapContainer center={view.center} zoom={view.zoom} className="map">
      <TileLayer
        url={basemap.tileUrl}
        attribution={basemap.attribution}
        maxZoom={basemap.maxZoom}
      />
      {layers.map((layer) => {
        const state = states[layer.name];
        return state?.status === "ready" ? (
          <LayerFeatures
            key={layer.name}
            layer={layer}
            data={state.data}
            visibility={visibility}
          />
        ) : null;
      })}
    </MapContainer>
  );
}
