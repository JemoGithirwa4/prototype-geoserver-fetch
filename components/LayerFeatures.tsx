"use client";

import { LayerGroup } from "react-leaflet";
import { groupKey, type GroupedLayer, type Visibility } from "@/lib/features";
import type { LayerConfig } from "@/lib/layers";
import FeatureMarker from "./FeatureMarker";

interface Props {
  layer: LayerConfig;
  data: GroupedLayer;
  visibility: Visibility;
  onSelect: (key: string) => void;
}

// One LayerGroup per values[] entry. Hiding a type unmounts its group.
export default function LayerFeatures({
  layer,
  data,
  visibility,
  onSelect,
}: Props) {
  return layer.values.map((v) => {
    const key = groupKey(layer.name, v.value);
    if (!visibility[key]) return null;
    return (
      <LayerGroup key={key}>
        {(data.groups.get(v.value) ?? []).map((item) => (
          <FeatureMarker
            key={item.key}
            kind={layer.marker}
            color={v.color}
            position={item.latlng}
            onClick={() => onSelect(item.key)}
          />
        ))}
      </LayerGroup>
    );
  });
}
