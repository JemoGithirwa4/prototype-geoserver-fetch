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
  onClick: () => void;
}

// A marker click must not reach the map, whose click clears the selection.
// Leaflet's Marker already defaults to bubblingMouseEvents: false; a
// CircleMarker (a Path) defaults to true, so it is switched off here.
export default function FeatureMarker({
  kind,
  color,
  position,
  onClick,
}: Props) {
  const eventHandlers = { click: onClick };
  if (kind === "circleMarker") {
    const { radius, ...pathOptions } = circleStyle(color);
    return (
      <CircleMarker
        center={position}
        radius={radius}
        pathOptions={pathOptions}
        bubblingMouseEvents={false}
        eventHandlers={eventHandlers}
      />
    );
  }
  return (
    <Marker
      position={position}
      icon={crossIcon(color)}
      eventHandlers={eventHandlers}
    />
  );
}
