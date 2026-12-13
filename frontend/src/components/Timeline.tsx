import { useCallback, useEffect, useMemo, useRef } from "react";
import { Segment } from "../api";
import { formatDuration } from "../format";

interface TimelineProps {
  duration: number;
  currentTime: number;
  segments: Segment[];
  activeSegmentId: string | null;
  zoom: number;
  playing: boolean;
  onSeek: (time: number) => void;
  onToggleCut: (segment: Segment) => void;
  onRemoveBoundary: (time: number) => void;
}

const TRACK_HEIGHT = 64;
const LANE_HEIGHT = 22;
const RULER_HEIGHT = 20;
const HATCH = "repeating-linear-gradient(45deg, #2a2e35 0 6px, #1c1f24 6px 12px)";
const TICK_STEPS = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];

export default function Timeline({
  duration,
  currentTime,
  segments,
  activeSegmentId,
  zoom,
  playing,
  onSeek,
  onToggleCut,
  onRemoveBoundary,
}: TimelineProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const timeFromClientX = useCallback(
    (clientX: number) => {
      const el = contentRef.current;
      if (!el || duration <= 0) return 0;
      const rect = el.getBoundingClientRect();
      return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * duration;
    },
    [duration],
  );

  // Press anywhere on the ruler or track to seek; drag to scrub.
  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      onSeek(timeFromClientX(e.clientX));
      const move = (ev: PointerEvent) => onSeek(timeFromClientX(ev.clientX));
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    },
    [onSeek, timeFromClientX],
  );

  // When zoomed in, keep the playhead in view while playing or stepping.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || zoom <= 1 || duration <= 0) return;
    const x = (currentTime / duration) * scroller.scrollWidth;
    const margin = scroller.clientWidth * 0.1;
    if (x < scroller.scrollLeft + margin || x > scroller.scrollLeft + scroller.clientWidth - margin) {
      scroller.scrollLeft = x - (playing ? margin : scroller.clientWidth / 2);
    }
  }, [currentTime, duration, zoom, playing]);

  const ticks = useMemo(() => {
    if (duration <= 0) return [];
    const width = (scrollRef.current?.clientWidth ?? 1000) * zoom;
    const target = (duration / width) * 90; // ~90px between labels
    const step = TICK_STEPS.find((s) => s >= target) ?? 3600;
    const out: number[] = [];
    for (let t = 0; t <= duration; t += step) out.push(t);
    return out;
  }, [duration, zoom]);

  const pct = (t: number) => (duration > 0 ? `${(t / duration) * 100}%` : "0%");

  return (
    <div ref={scrollRef} style={{ overflowX: "auto", overflowY: "hidden", paddingBottom: 4 }}>
      <div ref={contentRef} style={{ position: "relative", width: `${zoom * 100}%`, minWidth: "100%" }}>
        {/* Ruler */}
        <div
          onPointerDown={handlePointerDown}
          style={{ position: "relative", height: RULER_HEIGHT, cursor: "pointer", touchAction: "none" }}
        >
          {ticks.map((t) => (
            <span
              key={t}
              className="mono"
              style={{
                position: "absolute",
                left: pct(t),
                top: 0,
                fontSize: 11,
                color: "var(--text-muted)",
                paddingLeft: 3,
                borderLeft: "1px solid var(--border-strong)",
                height: 14,
                lineHeight: "14px",
                whiteSpace: "nowrap",
              }}
            >
              {formatDuration(t)}
            </span>
          ))}
        </div>

        {/* AI suggestion lane: placeholder until the suggestion pipeline exists. */}
        <div
          style={{
            position: "relative",
            height: LANE_HEIGHT,
            marginBottom: 4,
            borderRadius: 4,
            background: "var(--ai-soft)",
            border: "1px dashed rgba(251,146,60,.35)",
          }}
          title="Coming soon: suggested snips and cuts, learned from your past edits"
        >
          <span style={{ position: "sticky", left: 6, top: 3, fontSize: 11, color: "var(--ai)", paddingLeft: 6, lineHeight: `${LANE_HEIGHT - 2}px` }}>
            Suggestions: coming soon
          </span>
        </div>

        {/* Clip track */}
        <div
          onPointerDown={handlePointerDown}
          style={{ position: "relative", height: TRACK_HEIGHT, cursor: "pointer", touchAction: "none" }}
        >
          {segments.map((seg) => {
            const cut = seg.decision === "cut";
            const active = seg.id === activeSegmentId;
            return (
              <div
                key={seg.id}
                onDoubleClick={() => onToggleCut(seg)}
                title={`${cut ? "Cut" : "Kept"}${seg.tags.length ? ` · ${seg.tags.join(", ")}` : ""} (double-click to ${cut ? "keep" : "cut"})`}
                style={{
                  position: "absolute",
                  left: pct(seg.start_time),
                  width: pct(seg.end_time - seg.start_time),
                  top: 0,
                  bottom: 0,
                  padding: "0 1px",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    borderRadius: 4,
                    background: cut ? HATCH : active ? "var(--kept-selected)" : "var(--kept)",
                    border: cut ? "1px dashed #4b525c" : "none",
                    outline: active ? "2px solid var(--accent)" : "none",
                    outlineOffset: 1,
                    overflow: "hidden",
                    fontSize: 11,
                    padding: "4px 6px",
                    color: cut ? "var(--text-muted)" : "rgba(255,255,255,.85)",
                    whiteSpace: "nowrap",
                  }}
                >
                  {seg.tags.join(", ")}
                </div>
              </div>
            );
          })}

          {/* Split points: click to merge the clips back together (undo restores). */}
          {segments.slice(0, -1).map((seg) => (
            <button
              key={`split-${seg.id}`}
              aria-label={`Remove split at ${formatDuration(seg.end_time)}`}
              title="Click to remove this split"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onRemoveBoundary(seg.end_time)}
              className="split-handle"
              style={{ left: pct(seg.end_time) }}
            />
          ))}

          {/* Playhead */}
          <div
            style={{
              position: "absolute",
              left: pct(currentTime),
              top: -(LANE_HEIGHT + 10),
              bottom: -4,
              width: 2,
              marginLeft: -1,
              background: "#fff",
              pointerEvents: "none",
              boxShadow: "0 0 4px rgba(0,0,0,.6)",
            }}
          />
        </div>
      </div>
    </div>
  );
}
