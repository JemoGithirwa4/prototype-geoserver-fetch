"use client";

import type { LayerConfig } from "@/lib/layers";
import { wfsErrorMessage } from "@/lib/wfs";
import type { LayerState } from "./useLayerData";

interface Props {
  layers: readonly LayerConfig[];
  states: Readonly<Record<string, LayerState>>;
}

// In map messages: one line per layer still loading or failed.
export default function MapStatus({ layers, states }: Props) {
  const loading = layers.filter((l) => states[l.name]?.status === "loading");
  const failed = layers.flatMap((l) => {
    const s = states[l.name];
    return s?.status === "error" ? [{ layer: l, error: s.error }] : [];
  });

  return (
    <div className="map-status">
      {loading.length > 0 && (
        <p className="map-status__item" role="status">
          Loading {loading.map((l) => l.title).join(", ")}…
        </p>
      )}
      {failed.map(({ layer, error }) => (
        <p
          key={layer.name}
          className="map-status__item map-status__item--error"
          role="alert"
        >
          <strong>{layer.title} could not be loaded.</strong>{" "}
          {wfsErrorMessage(error)}
        </p>
      ))}
    </div>
  );
}
