"use client";

import dynamic from "next/dynamic";

// `ssr: false` is only allowed inside a Client Component, hence this wrapper.
const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="map map--loading">Loading map…</div>,
});

export default function MapClient() {
  return <MapView />;
}
