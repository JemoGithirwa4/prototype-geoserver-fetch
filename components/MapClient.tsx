"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { initialVisibility, type Visibility } from "@/lib/features";
import type { LayerConfig } from "@/lib/layers";
import LayerPanel from "./LayerPanel";
import { useLayerData } from "./useLayerData";

// `ssr: false` is only allowed inside a Client Component, hence this wrapper.
const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="map map--loading">Loading map…</div>,
});

// Owns the loaded data and the visibility for every layer (spec 0003). The
// panel and the map only take them as props.
export default function MapClient({
  layers,
}: {
  layers: readonly LayerConfig[];
}) {
  const states = useLayerData(layers);
  const [visibility, setVisibility] = useState<Visibility>(() =>
    initialVisibility(layers),
  );

  return (
    <div className="map-layout">
      <LayerPanel
        layers={layers}
        states={states}
        visibility={visibility}
        onChange={setVisibility}
      />
      <div className="map-area">
        <MapView layers={layers} states={states} visibility={visibility} />
      </div>
    </div>
  );
}
