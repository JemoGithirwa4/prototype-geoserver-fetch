"use client";

import "leaflet/dist/leaflet.css";
import { MapContainer, TileLayer, useMapEvents } from "react-leaflet";
import type { Visibility } from "@/lib/features";
import type { LayerConfig } from "@/lib/layers";
import { mapConfig } from "@/lib/map";
import LayerFeatures from "./LayerFeatures";
import type { LayerState } from "./useLayerData";

interface Props {
  layers: readonly LayerConfig[];
  states: Readonly<Record<string, LayerState>>;
  visibility: Visibility;
  onSelect: (layerName: string, key: string) => void;
  onClearSelection: () => void;
}

// A click on the map itself (not on a marker, which does not bubble).
function MapClickClear({ onClick }: { onClick: () => void }) {
  useMapEvents({ click: onClick });
  return null;
}

// Leaflet needs `window`, so this is only ever loaded through MapClient (ssr: false).
// No state of its own: data, visibility and selection come from MapClient.
export default function MapView({
  layers,
  states,
  visibility,
  onSelect,
  onClearSelection,
}: Props) {
  const { basemap, view } = mapConfig;

  return (
    <MapContainer center={view.center} zoom={view.zoom} className="map">
      <TileLayer
        url={basemap.tileUrl}
        attribution={basemap.attribution}
        maxZoom={basemap.maxZoom}
      />
      <MapClickClear onClick={onClearSelection} />
      {layers.map((layer) => {
        const state = states[layer.name];
        return state?.status === "ready" ? (
          <LayerFeatures
            key={layer.name}
            layer={layer}
            data={state.data}
            visibility={visibility}
            onSelect={(key) => onSelect(layer.name, key)}
          />
        ) : null;
      })}
    </MapContainer>
  );
}
