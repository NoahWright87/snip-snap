import { formatTimecode } from "../format";
import { Icon } from "./ui";

// No per-video frame-rate probing: an approximate step is close enough for
// landing on the right spot.
export const FRAME_SECONDS = 1 / 30;

interface TransportBarProps {
  playing: boolean;
  currentTime: number;
  duration: number;
  onTogglePlay: () => void;
  onStep: (deltaSeconds: number) => void;
  onSnip: () => void;
  onShowShortcuts: () => void;
}

export default function TransportBar({
  playing,
  currentTime,
  duration,
  onTogglePlay,
  onStep,
  onSnip,
  onShowShortcuts,
}: TransportBarProps) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <span className="mono" style={{ fontSize: 14, minWidth: 170 }}>
        {formatTimecode(currentTime)} <span className="muted">/ {formatTimecode(duration)}</span>
      </span>
      <span style={{ flex: 1, display: "flex", gap: 6, justifyContent: "center", alignItems: "center" }}>
        <button className="btn btn-icon" aria-label="Back 1 second" title="Back 1 second (Shift+←)" onClick={() => onStep(-1)}>
          <Icon.back2 />
        </button>
        <button className="btn btn-icon" aria-label="Back 1 frame" title="Back 1 frame (←)" onClick={() => onStep(-FRAME_SECONDS)}>
          <Icon.back />
        </button>
        <button
          className="btn"
          aria-label={playing ? "Pause" : "Play"}
          title={playing ? "Pause (Space)" : "Play (Space)"}
          onClick={onTogglePlay}
          style={{ width: 52, height: 40, background: "var(--text)", color: "var(--bg)", border: "none", borderRadius: 8 }}
        >
          {playing ? <Icon.pause /> : <Icon.play />}
        </button>
        <button className="btn btn-icon" aria-label="Forward 1 frame" title="Forward 1 frame (→)" onClick={() => onStep(FRAME_SECONDS)}>
          <Icon.fwd />
        </button>
        <button className="btn btn-icon" aria-label="Forward 1 second" title="Forward 1 second (Shift+→)" onClick={() => onStep(1)}>
          <Icon.fwd2 />
        </button>
        <button className="btn btn-accent" style={{ marginLeft: 12 }} onClick={onSnip} title="Split the clip at the playhead (S)">
          <Icon.scissors /> Snip here <span className="kbd" style={{ color: "inherit", borderColor: "rgba(0,0,0,.3)" }}>S</span>
        </button>
      </span>
      <button className="btn-link btn" style={{ minWidth: 170, justifyContent: "flex-end", fontSize: 12 }} onClick={onShowShortcuts}>
        Keyboard shortcuts (?)
      </button>
    </div>
  );
}
