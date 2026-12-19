"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { initialVisibility, type Visibility } from "@/lib/features";
import {
  findVisibleItem,
  infoContent,
  type InfoContent,
  type Selection,
} from "@/lib/info";
import type { LayerConfig } from "@/lib/layers";
import InfoBox from "./InfoBox";
import LayerPanel from "./LayerPanel";
import type { LayerState } from "./useLayerData";
import { useLayerData } from "./useLayerData";

// `ssr: false` is only allowed inside a Client Component, hence this wrapper.
const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="map map--loading">Loading map…</div>,
});

// The selected item's content, or null when there is nothing to show: no
// selection, the layer is not ready, the key is gone, or its type is hidden.
function selectedContent(
  layers: readonly LayerConfig[],
  states: Readonly<Record<string, LayerState>>,
  visibility: Visibility,
  selection: Selection | null,
): InfoContent | null {
  if (!selection) return null;
  const layer = layers.find((l) => l.name === selection.layerName);
  const state = states[selection.layerName];
  if (!layer || state?.status !== "ready") return null;
  const item = findVisibleItem(layer, state.data, visibility, selection.key);
  return item ? infoContent(layer, item) : null;
}

// Owns the loaded data, the visibility (spec 0003) and the selection
// (feature 7) for every layer. The panel, map and info box take them as props.
export default function MapClient({
  layers,
}: {
  layers: readonly LayerConfig[];
}) {
  const states = useLayerData(layers);
  const [visibility, setVisibility] = useState<Visibility>(() =>
    initialVisibility(layers),
  );
  const [selection, setSelection] = useState<Selection | null>(null);
  const select = useCallback(
    (layerName: string, key: string) => setSelection({ layerName, key }),
    [],
  );
  const clearSelection = useCallback(() => setSelection(null), []);
  // Derived during render, so hiding a type hides the box with no effect.
  const content = selectedContent(layers, states, visibility, selection);

  return (
    <div className="map-layout">
      <LayerPanel
        layers={layers}
        states={states}
        visibility={visibility}
        onChange={setVisibility}
      />
      <div className="map-area">
        <MapView
          layers={layers}
          states={states}
          visibility={visibility}
          onSelect={select}
          onClearSelection={clearSelection}
        />
        {content && <InfoBox content={content} onClose={clearSelection} />}
      </div>
    </div>
  );
}
