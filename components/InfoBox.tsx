import { useId } from "react";
import type { InfoContent } from "@/lib/info";

interface Props {
  content: InfoContent;
  onClose: () => void;
}

// The selected feature (feature 7), named by its own heading. Content comes
// from lib/info.ts; this only renders it. Focus is not moved when it opens.
export default function InfoBox({ content, onClose }: Props) {
  const titleId = useId();
  return (
    <section className="info-box" aria-labelledby={titleId}>
      <div className="info-box__header">
        <h2 className="info-box__title" id={titleId}>
          {content.title}
        </h2>
        <button
          type="button"
          className="info-box__close"
          aria-label="Close"
          onClick={onClose}
        >
          <span aria-hidden="true">×</span>
        </button>
      </div>
      <dl className="info-box__rows">
        {/* Rows never reorder, and labels are not checked for uniqueness. */}
        {content.rows.map((row, i) => (
          <div className="info-box__row" key={i}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
