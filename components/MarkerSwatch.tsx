import type { HexColor, MarkerKind } from "@/lib/layers";
import { markerSvg } from "@/lib/markers";

interface Props {
  kind: MarkerKind;
  color: HexColor;
}

// Legend icon: the same <svg> string as the map marker (spec 0003). The svg
// carries aria-hidden itself. markerSvg validates the colour, so the markup
// holds nothing but a checked #RRGGBB and a fixed shape.
export default function MarkerSwatch({ kind, color }: Props) {
  return (
    <span
      className="marker-swatch"
      dangerouslySetInnerHTML={{ __html: markerSvg(kind, color) }}
    />
  );
}
