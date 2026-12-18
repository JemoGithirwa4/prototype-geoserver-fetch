import {
  groupCount,
  groupKey,
  hideAll,
  showAll,
  showOnly,
  toggleType,
  typeFieldLabel,
  type Visibility,
} from "@/lib/features";
import type { LayerConfig } from "@/lib/layers";
import { wfsErrorMessage } from "@/lib/wfs";
import MarkerSwatch from "./MarkerSwatch";
import type { LayerState } from "./useLayerData";

interface Props {
  layers: readonly LayerConfig[];
  states: Readonly<Record<string, LayerState>>;
  visibility: Visibility;
  onChange: (update: (prev: Visibility) => Visibility) => void;
}

// One card per layer (spec 0003, Panel content). No Leaflet here, so the
// panel renders before the map chunk loads. Every control changes only its
// own layer's keys, always as a functional update.
export default function LayerPanel({
  layers,
  states,
  visibility,
  onChange,
}: Props) {
  return (
    <aside className="layer-panel" aria-label="Map layers">
      {layers.map((layer) => {
        const state = states[layer.name];
        const titleId = `layer-${layer.name}-title`;
        return (
          <section
            key={layer.name}
            className="layer-card"
            aria-labelledby={titleId}
          >
            <h2 id={titleId} className="layer-card__title">
              {layer.title}
            </h2>
            <p className="layer-card__description">{layer.description}</p>

            <div role="status" className="layer-card__status">
              {state?.status === "loading" ? `Loading ${layer.title}…` : null}
            </div>
            {state?.status === "error" && (
              <p role="alert" className="layer-card__error">
                <strong>{layer.title} could not be loaded.</strong>{" "}
                {wfsErrorMessage(state.error)}
              </p>
            )}

            <div className="layer-card__actions">
              <button
                type="button"
                aria-describedby={titleId}
                onClick={() => onChange((v) => showAll(v, layer))}
              >
                Show all
              </button>
              <button
                type="button"
                aria-describedby={titleId}
                onClick={() => onChange((v) => hideAll(v, layer))}
              >
                Hide all
              </button>
            </div>

            <fieldset className="layer-card__types">
              <legend>{typeFieldLabel(layer)}</legend>
              <ul>
                {layer.values.map((v) => (
                  <li key={v.value} className="type-row">
                    <label className="type-row__label">
                      <input
                        type="checkbox"
                        checked={Boolean(
                          visibility[groupKey(layer.name, v.value)],
                        )}
                        onChange={() =>
                          onChange((prev) => toggleType(prev, layer, v.value))
                        }
                      />
                      <MarkerSwatch kind={layer.marker} color={v.color} />
                      <span>{v.label}</span>
                      {state?.status === "ready" && (
                        <span className="type-row__count">
                          ({groupCount(state.data, v.value)})
                        </span>
                      )}
                    </label>
                    <button
                      type="button"
                      aria-label={`Show only ${v.label}`}
                      onClick={() =>
                        onChange((prev) => showOnly(prev, layer, v.value))
                      }
                    >
                      Only
                    </button>
                  </li>
                ))}
              </ul>
            </fieldset>
          </section>
        );
      })}
    </aside>
  );
}
