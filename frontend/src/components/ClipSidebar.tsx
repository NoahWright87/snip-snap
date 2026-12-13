import { Segment } from "../api";
import { formatDuration, formatTimecode } from "../format";
import TagCombobox from "./TagCombobox";

interface ClipSidebarProps {
  segment: Segment | null;
  index: number;
  segments: Segment[];
  duration: number;
  existingTags: string[];
  onSetDecision: (decision: "keep" | "cut") => void;
  onAddTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
}

export default function ClipSidebar({
  segment,
  index,
  segments,
  duration,
  existingTags,
  onSetDecision,
  onAddTag,
  onRemoveTag,
}: ClipSidebarProps) {
  const kept = segments.filter((s) => s.decision === "keep").reduce((t, s) => t + s.end_time - s.start_time, 0);
  const cutCount = segments.filter((s) => s.decision === "cut").length;

  return (
    <aside
      style={{
        width: 300,
        flex: "none",
        borderLeft: "1px solid var(--border)",
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 14,
        overflowY: "auto",
      }}
    >
      {!segment ? (
        <p className="muted">Loading clips…</p>
      ) : (
        <>
          <div className="ai-label" style={{ color: "var(--text-muted)" }}>
            Clip {index + 1} of {segments.length}
          </div>
          <div className="mono" style={{ fontSize: 15 }}>
            {formatTimecode(segment.start_time)} – {formatTimecode(segment.end_time)}{" "}
            <span className="muted">({formatDuration(segment.end_time - segment.start_time)})</span>
          </div>

          <div className="segmented" role="group" aria-label="Keep or cut this clip" style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
            <button aria-pressed={segment.decision === "keep"} style={{ height: 44 }} onClick={() => onSetDecision("keep")}>
              Keep
            </button>
            <button
              aria-pressed={segment.decision === "cut"}
              style={{ height: 44 }}
              onClick={() => onSetDecision("cut")}
              title="Toggle with D"
            >
              Cut <span className="kbd" style={{ marginLeft: 4, color: "inherit" }}>D</span>
            </button>
          </div>

          {/* Placeholder for per-clip AI suggestions. */}
          <div className="ai-box">
            <div className="ai-label">Suggestion</div>
            <div className="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>
              Coming soon: Snip Snap will suggest whether to keep or cut each clip, based on your past edits.
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button className="btn btn-sm" disabled style={{ flex: 1 }}>
                Accept (A)
              </button>
              <button className="btn btn-sm" disabled style={{ flex: 1 }}>
                Reject (R)
              </button>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="muted" style={{ fontSize: 13 }}>
              Tags
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {segment.tags.length === 0 && <span className="muted" style={{ fontSize: 13 }}>No tags yet.</span>}
              {segment.tags.map((tag) => (
                <span key={tag} className="pill">
                  {tag}
                  <button aria-label={`Remove tag ${tag}`} onClick={() => onRemoveTag(tag)}>
                    ×
                  </button>
                </span>
              ))}
            </div>
            <TagCombobox existingTags={existingTags} excludeTags={segment.tags} onAdd={onAddTag} />
          </div>
        </>
      )}

      <div
        style={{
          marginTop: "auto",
          padding: 12,
          background: "var(--bg-raised)",
          borderRadius: 8,
          fontSize: 13,
          lineHeight: 1.6,
          color: "var(--text-dim)",
        }}
      >
        <div style={{ fontWeight: 600 }}>Edit summary</div>
        Keeping <b>{formatDuration(kept)}</b> of {formatDuration(duration)}
        <br />
        {segments.length} clip{segments.length === 1 ? "" : "s"}, {cutCount} cut
      </div>
    </aside>
  );
}
