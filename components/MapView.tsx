"use client";

import "leaflet/dist/leaflet.css";
import { useState } from "react";
import { MapContainer, TileLayer } from "react-leaflet";
import { initialVisibility, type Visibility } from "@/lib/features";
import type { LayerConfig } from "@/lib/layers";
import { mapConfig } from "@/lib/map";
import LayerFeatures from "./LayerFeatures";
import MapStatus from "./MapStatus";
import { useLayerData } from "./useLayerData";

interface Props {
  layers: readonly LayerConfig[];
}

// Leaflet needs `window`, so this is only ever loaded through MapClient (ssr: false).
export default function MapView({ layers }: Props) {
  const { basemap, view } = mapConfig;
  const states = useLayerData(layers);
  // Feature 6 adds the setter (toggles, show only, show all, hide all).
  const [visibility] = useState<Visibility>(() => initialVisibility(layers));

  return (
    <div className="map-frame">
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
      <MapStatus layers={layers} states={states} />
    </div>
  );
}
