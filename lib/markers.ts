// Marker look (spec 0003, Marker look). Framework free, no Leaflet. The one
// source for marker geometry and style: the map's divIcon and the panel's
// legend icon use the same markerSvg string, and circleStyle feeds Leaflet's
// vector circle from the same numbers.
import type { HexColor, MarkerKind } from "./layers";

export const MARKER_SIZE = 16;

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/; // same as lib/layers/validate.ts
const HALO = "#FFFFFF";
const CROSS_PATH = "M8 3v10M3 8h10";
const CROSS_HALO_WIDTH = 6;
const CROSS_WIDTH = 3.5;
const CIRCLE_RADIUS = 6;
const CIRCLE_WEIGHT = 1.5;
const CIRCLE_FILL_OPACITY = 0.85;

/** One SVG string for a marker. Throws on a colour that is not #RRGGBB. */
export function markerSvg(kind: MarkerKind, color: HexColor): string {
  // The string goes into innerHTML, so check again even after parseLayerConfig.
  if (!HEX_COLOR.test(color)) {
    throw new Error(`markerSvg: colour must match ${HEX_COLOR}`);
  }
  const c = MARKER_SIZE / 2;
  const body =
    kind === "circleMarker"
      ? `<circle cx="${c}" cy="${c}" r="${CIRCLE_RADIUS}" fill="${color}" fill-opacity="${CIRCLE_FILL_OPACITY}" stroke="${HALO}" stroke-width="${CIRCLE_WEIGHT}"/>`
      : `<path d="${CROSS_PATH}" fill="none" stroke="${HALO}" stroke-width="${CROSS_HALO_WIDTH}" stroke-linecap="round"/>` +
        `<path d="${CROSS_PATH}" fill="none" stroke="${color}" stroke-width="${CROSS_WIDTH}" stroke-linecap="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${MARKER_SIZE}" height="${MARKER_SIZE}" viewBox="0 0 ${MARKER_SIZE} ${MARKER_SIZE}" aria-hidden="true" focusable="false">${body}</svg>`;
}

/** Leaflet CircleMarker options matching markerSvg("circleMarker", color). */
export function circleStyle(color: HexColor): {
  radius: number;
  color: string;
  weight: number;
  fillColor: string;
  fillOpacity: number;
} {
  return {
    radius: CIRCLE_RADIUS,
    color: HALO,
    weight: CIRCLE_WEIGHT,
    fillColor: color,
    fillOpacity: CIRCLE_FILL_OPACITY,
  };
}
