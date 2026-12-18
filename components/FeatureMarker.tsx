"use client";

import L from "leaflet";
import { CircleMarker, Marker } from "react-leaflet";
import type { LatLng } from "@/lib/map";
import type { HexColor, MarkerKind } from "@/lib/layers";
import { circleStyle, MARKER_SIZE, markerSvg } from "@/lib/markers";

// Marker look lives in lib/markers.ts, shared with the legend (spec 0003).
// No default PNG markers.
const icons = new Map<HexColor, L.DivIcon>();

function crossIcon(color: HexColor): L.DivIcon {
  let icon = icons.get(color);
  if (!icon) {
    icon = L.divIcon({
      className: "feature-marker",
      html: markerSvg("divIcon", color),
      iconSize: [MARKER_SIZE, MARKER_SIZE],
      iconAnchor: [MARKER_SIZE / 2, MARKER_SIZE / 2],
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
    const { radius, ...pathOptions } = circleStyle(color);
    return (
      <CircleMarker
        center={position}
        radius={radius}
        pathOptions={pathOptions}
      />
    );
  }
  return <Marker position={position} icon={crossIcon(color)} />;
}
