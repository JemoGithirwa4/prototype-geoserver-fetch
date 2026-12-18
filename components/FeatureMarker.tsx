"use client";

import L from "leaflet";
import { CircleMarker, Marker } from "react-leaflet";
import type { LatLng } from "@/lib/map";
import type { HexColor, MarkerKind } from "@/lib/layers";

// The one place the marker look lives. Feature 6 finalises it (and the legend
// reuses it). No default PNG markers.
const SIZE = 14;
const icons = new Map<HexColor, L.DivIcon>();

function crossIcon(color: HexColor): L.DivIcon {
  let icon = icons.get(color);
  if (!icon) {
    // color is validated as #RRGGBB by parseLayerConfig, safe in markup.
    icon = L.divIcon({
      className: "feature-marker",
      iconSize: [SIZE, SIZE],
      iconAnchor: [SIZE / 2, SIZE / 2],
      html: `<svg width="${SIZE}" height="${SIZE}" viewBox="0 0 14 14" aria-hidden="true"><path d="M7 1v12M1 7h12" stroke="${color}" stroke-width="4" stroke-linecap="round"/></svg>`,
    });
    icons.set(color, icon);
  }
  return icon;
}

interface Props {
  kind: MarkerKind;
  color: HexColor;
  position: LatLng;
}

export default function FeatureMarker({ kind, color, position }: Props) {
  if (kind === "circleMarker") {
    return (
      <CircleMarker
        center={position}
        radius={SIZE / 2}
        pathOptions={{ color, fillColor: color, fillOpacity: 0.8, weight: 1 }}
      />
    );
  }
  return <Marker position={position} icon={crossIcon(color)} />;
}
