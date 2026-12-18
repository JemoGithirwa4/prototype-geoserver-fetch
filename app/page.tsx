import MapClient from "@/components/MapClient";
import { layerList } from "@/lib/layers";

// The registry is imported here, in a static Server Component, so
// `npm run build` validates every layer config (spec 0002). The configs are
// plain JSON, so they pass straight to the client map as props.
export default function Home() {
  return (
    <main className="page">
      <MapClient layers={layerList} />
    </main>
  );
}
