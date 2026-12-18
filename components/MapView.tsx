"use client";

import "leaflet/dist/leaflet.css";
import { MapContainer, TileLayer } from "react-leaflet";
import { mapConfig } from "@/lib/map";

// Leaflet needs `window`, so this is only ever loaded through MapClient (ssr: false).
export default function MapView() {
  const { basemap, view } = mapConfig;
  return (
    <MapContainer center={view.center} zoom={view.zoom} className="map">
      <TileLayer
        url={basemap.tileUrl}
        attribution={basemap.attribution}
        maxZoom={basemap.maxZoom}
      />
    </MapContainer>
  );
}
