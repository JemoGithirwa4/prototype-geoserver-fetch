import MapClient from "@/components/MapClient";
import { layerList } from "@/lib/layers";

// Importing the registry here makes `npm run build` validate every layer
// config (spec 0002). Only the names go into the page for now; the map gets
// the configs in feature 5.
const layerNames = layerList.map((l) => l.name).join(" ");

export default function Home() {
  return (
    <main className="page" data-layers={layerNames}>
      <MapClient />
    </main>
  );
}
