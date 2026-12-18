"use client";

import { useEffect, useState } from "react";
import { groupFeatures, type GroupedLayer } from "@/lib/features";
import type { LayerConfig } from "@/lib/layers";
import { fetchLayer, type WfsClientErrorCode } from "@/lib/wfs";

export type LayerState =
  | { status: "loading" }
  | { status: "ready"; data: GroupedLayer }
  | { status: "error"; error: WfsClientErrorCode };

/** Load every layer once on mount. Results never change after that. */
export function useLayerData(
  layers: readonly LayerConfig[],
): Readonly<Record<string, LayerState>> {
  const [states, setStates] = useState<Record<string, LayerState>>(() =>
    Object.fromEntries(layers.map((l) => [l.name, { status: "loading" }])),
  );

  useEffect(() => {
    const controller = new AbortController();
    const set = (name: string, state: LayerState) =>
      setStates((prev) => ({ ...prev, [name]: state }));

    for (const layer of layers) {
      fetchLayer(layer.name, controller.signal)
        .then((result) => {
          if (!result.ok) {
            set(layer.name, { status: "error", error: result.error });
            return;
          }
          const data = groupFeatures(layer, result.data.features);
          if (data.skippedType > 0 || data.skippedGeometry > 0) {
            console.warn(
              `[map] ${layer.name}: skipped ${data.skippedType} feature(s) with a ${layer.typeField} not in values, ${data.skippedGeometry} without a point`,
            );
          }
          set(layer.name, { status: "ready", data });
        })
        .catch(() => {
          // Only an abort (unmount) rejects; nothing to update.
        });
    }
    return () => controller.abort();
  }, [layers]);

  return states;
}
