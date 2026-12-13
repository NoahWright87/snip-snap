import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, ExportJobStatus, Resolution, Segment, Video, videoStreamUrl } from "../api";
import ClipSidebar from "../components/ClipSidebar";
import ExportDialog from "../components/ExportDialog";
import Timeline from "../components/Timeline";
import TransportBar, { FRAME_SECONDS } from "../components/TransportBar";
import { Icon, Modal, useToast } from "../components/ui";

const UNDO_LIMIT = 25;
const MAX_ZOOM = 64;

function flashTitle(message: string) {
  const original = document.title;
  let showingMessage = false;
  const interval = window.setInterval(() => {
    document.title = showingMessage ? original : `🎬 ${message}`;
    showingMessage = !showingMessage;
  }, 1000);
  function stop() {
    window.clearInterval(interval);
    document.title = original;
    window.removeEventListener("focus", stop);
  }
  window.addEventListener("focus", stop);
}

const SHORTCUTS: [string, string][] = [
  ["Space / K", "Play / pause"],
  ["J / L", "Back / forward 5 seconds"],
  ["← / →", "Back / forward 1 frame"],
  ["Shift + ← / →", "Back / forward 1 second"],
  ["S", "Snip at the playhead"],
  ["D or Delete", "Toggle keep / cut for the clip at the playhead"],
  ["+ / −", "Zoom the timeline in / out"],
  ["P", "Toggle preview of the edit (skips cut clips)"],
  ["Ctrl+Z / Ctrl+Shift+Z", "Undo / redo"],
  ["Double-click a clip", "Toggle keep / cut"],
  ["Click a split line", "Remove that split"],
];

export default function EditorView() {
  const { id } = useParams();
  const videoId = id as string;
  const navigate = useNavigate();
  const toast = useToast();
  const videoRef = useRef<HTMLVideoElement>(null);
  const initTriggered = useRef(false);

  const [video, setVideo] = useState<Video | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [segments, setSegments] = useState<Segment[]>([]);
  const [existingTags, setExistingTags] = useState<string[]>([]);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [previewEdit, setPreviewEdit] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [exportOpen, setExportOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [exportJob, setExportJob] = useState<ExportJobStatus | null>(null);
  const [undoStack, setUndoStack] = useState<Segment[][]>([]);
  const [redoStack, setRedoStack] = useState<Segment[][]>([]);
  const [saving, setSaving] = useState(false);

  // Wraps a server mutation: tracks the "saving" indicator and reports errors.
  async function save<T>(fn: () => Promise<T>): Promise<T | undefined> {
    setSaving(true);
    try {
      return await fn();
    } catch (err) {
      toast.error(err);
      return undefined;
    } finally {
      setSaving(false);
    }
  }

  const refreshSegmentsAndTags = useCallback(async () => {
    const [segs, tags] = await Promise.all([api.listSegments(videoId), api.listTags()]);
    setSegments(segs);
    setExistingTags(tags);
  }, [videoId]);

  useEffect(() => {
    (async () => {
      try {
        setVideo(await api.getVideo(videoId));
        await refreshSegmentsAndTags();
      } catch (err) {
        setLoadError(String(err));
      }
    })();
    api.getExportStatus(videoId).then(setExportJob).catch(() => {});
  }, [videoId, refreshSegmentsAndTags]);

  useEffect(() => {
    if (exportJob?.state !== "running") return;
    const timer = window.setTimeout(async () => {
      try {
        const next = await api.getExportStatus(videoId);
        setExportJob(next);
        if (next.state === "succeeded" || next.state === "failed") notifyExportFinished(next);
      } catch (err) {
        toast.error(err);
      }
    }, 1000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exportJob, videoId]);

  function notifyExportFinished(job: ExportJobStatus) {
    const ok = job.state === "succeeded";
    if (ok) {
      toast.success(
        <>
          Export complete.{" "}
          <button className="btn btn-link" onClick={() => api.openFile(job.output_path!).catch((e) => toast.error(e))}>
            Open file
          </button>
        </>,
      );
    } else {
      toast.error(`Export failed: ${job.error ?? "unknown error"}`);
    }
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      new Notification(ok ? "Export complete" : "Export failed", {
        body: ok ? `Saved to ${job.output_path}` : job.error ?? undefined,
      });
    }
    if (document.hidden || !document.hasFocus()) flashTitle(ok ? "Export complete" : "Export failed");
  }

  // The timeline is always a full partition of the video: seed one
  // full-length "keep" clip once the <video> element knows the real duration
  // (ffprobe may not have succeeded or finished yet).
  async function handleLoadedMetadata() {
    const el = videoRef.current;
    if (!el) return;
    setCurrentTime(el.currentTime);
    if (segments.length === 0 && !initTriggered.current && el.duration > 0) {
      initTriggered.current = true;
      const segs = await save(() => api.initSegments(videoId, el.duration));
      if (segs) setSegments(segs);
    }
  }

  const duration = video?.duration ?? videoRef.current?.duration ?? 0;

  // The "current" clip is always the one under the playhead.
  const activeIndex = useMemo(() => {
    const i = segments.findIndex((s) => currentTime >= s.start_time && currentTime < s.end_time);
    return i >= 0 ? i : segments.length - 1;
  }, [segments, currentTime]);
  const activeSegment = segments[activeIndex] ?? null;

  const keptDuration = useMemo(
    () => segments.filter((s) => s.decision === "keep").reduce((t, s) => t + s.end_time - s.start_time, 0),
    [segments],
  );

  // Smooth playhead while playing (timeupdate only fires ~4x/second), and
  // skip over cut clips when previewing the edit.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const el = videoRef.current;
      if (el) {
        if (previewEdit) {
          const cut = segments.find((s) => s.decision === "cut" && el.currentTime >= s.start_time && el.currentTime < s.end_time);
          if (cut) el.currentTime = cut.end_time >= duration ? duration : cut.end_time;
        }
        setCurrentTime(el.currentTime);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, previewEdit, segments, duration]);

  function seekTo(time: number) {
    const clamped = Math.min(duration, Math.max(0, time));
    if (videoRef.current) videoRef.current.currentTime = clamped;
    setCurrentTime(clamped);
  }

  function togglePlay() {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) el.play();
    else el.pause();
  }

  function pushUndo() {
    setUndoStack((stack) => [...stack.slice(-(UNDO_LIMIT - 1)), segments]);
    setRedoStack([]);
  }

  async function restoreSnapshot(snapshot: Segment[]) {
    const segs = await save(() =>
      api.replaceSegments(
        videoId,
        snapshot.map(({ start_time, end_time, decision, tags }) => ({ start_time, end_time, decision, tags })),
      ),
    );
    if (segs) setSegments(segs);
  }

  async function handleUndo() {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r.slice(-(UNDO_LIMIT - 1)), segments]);
    await restoreSnapshot(previous);
  }

  async function handleRedo() {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s.slice(-(UNDO_LIMIT - 1)), segments]);
    await restoreSnapshot(next);
  }

  async function handleSnip() {
    if (duration <= 0) return;
    if (segments.some((s) => Math.abs(s.start_time - currentTime) < 0.05 || Math.abs(s.end_time - currentTime) < 0.05)) {
      return; // already a split here
    }
    pushUndo();
    const segs = await save(() => api.splitSegment(videoId, currentTime, duration));
    if (segs) setSegments(segs);
  }

  async function handleRemoveBoundary(time: number) {
    pushUndo();
    const segs = await save(() => api.mergeSegments(videoId, time));
    if (segs) setSegments(segs);
  }

  // Updates the clip locally first so the timeline responds immediately.
  async function setDecision(segment: Segment, decision: "keep" | "cut") {
    if (segment.decision === decision) return;
    pushUndo();
    setSegments((segs) => segs.map((s) => (s.id === segment.id ? { ...s, decision } : s)));
    const ok = await save(() => api.updateSegment(segment.id, { decision }));
    if (!ok) await refreshSegmentsAndTags().catch(() => {});
  }

  async function handleAddTag(tag: string) {
    if (!activeSegment) return;
    pushUndo();
    await save(() => api.addTag(activeSegment.id, tag));
    await refreshSegmentsAndTags().catch((err) => toast.error(err));
  }

  async function handleRemoveTag(tag: string) {
    if (!activeSegment) return;
    pushUndo();
    await save(() => api.removeTag(activeSegment.id, tag));
    await refreshSegmentsAndTags().catch((err) => toast.error(err));
  }

  async function handleStartExport(outputPath: string | null, resolution: Resolution) {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      Notification.requestPermission();
    }
    const job = await save(() => api.startExport(videoId, { output_path: outputPath, resolution }));
    if (job) setExportJob(job);
  }

  const zoomBy = (factor: number) => setZoom((z) => Math.min(MAX_ZOOM, Math.max(1, z * factor)));

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (exportOpen || shortcutsOpen) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && !e.shiftKey && key === "z") {
        e.preventDefault();
        handleUndo();
      } else if (mod && (key === "y" || (e.shiftKey && key === "z"))) {
        e.preventDefault();
        handleRedo();
      } else if (mod || e.altKey) {
        return;
      } else if (e.key === " " || key === "k") {
        e.preventDefault();
        if (key === "k") videoRef.current?.pause();
        else togglePlay();
      } else if (key === "j") {
        seekTo(currentTime - 5);
      } else if (key === "l") {
        seekTo(currentTime + 5);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        seekTo(currentTime - (e.shiftKey ? 1 : FRAME_SECONDS));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        seekTo(currentTime + (e.shiftKey ? 1 : FRAME_SECONDS));
      } else if (key === "s") {
        handleSnip();
      } else if ((key === "d" || e.key === "Delete") && activeSegment) {
        setDecision(activeSegment, activeSegment.decision === "cut" ? "keep" : "cut");
      } else if (e.key === "+" || e.key === "=") {
        zoomBy(2);
      } else if (e.key === "-" || e.key === "_") {
        zoomBy(0.5);
      } else if (key === "p") {
        setPreviewEdit((p) => !p);
      } else if (e.key === "?") {
        setShortcutsOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!video) {
    return <p style={{ padding: 24 }} className="muted">{loadError ?? "Loading…"}</p>;
  }

  const exportRunning = exportJob?.state === "running";

  return (
    <div className="page">
      <header className="topbar">
        <button className="btn btn-sm" style={{ border: "none" }} onClick={() => navigate("/")}>
          ← Library
        </button>
        <h1 style={{ fontSize: 16, fontWeight: 600, flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {video.filename}{" "}
          <span className="muted" style={{ fontWeight: 400, fontSize: 13 }}>
            · {saving ? "saving…" : "saved"}
          </span>
        </h1>
        <button className="btn" onClick={handleUndo} disabled={undoStack.length === 0} title="Undo (Ctrl+Z)">
          Undo
        </button>
        <button className="btn" onClick={handleRedo} disabled={redoStack.length === 0} title="Redo (Ctrl+Shift+Z)">
          Redo
        </button>
        <button className="btn btn-ai" disabled title="Coming soon: suggest snips and keep/cut decisions based on your past edits">
          <Icon.sparkle /> Suggest edits <span className="soon">soon</span>
        </button>
        <button
          className="btn"
          aria-pressed={previewEdit}
          onClick={() => setPreviewEdit((p) => !p)}
          title="Play back only the kept clips (P)"
          style={previewEdit ? { borderColor: "var(--primary-soft)", color: "var(--primary-soft)" } : undefined}
        >
          {previewEdit ? "Previewing edit" : "Preview edit"}
        </button>
        <button className="btn btn-primary" onClick={() => setExportOpen(true)}>
          {exportRunning ? `Exporting ${Math.round((exportJob.progress ?? 0) * 100)}%` : "Export…"}
        </button>
      </header>

      <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", padding: "16px 16px 10px", gap: 10 }}>
          {/* No native controls: the timeline is the only seek UI, so two
              scrubbers can't disagree. */}
          <video
            ref={videoRef}
            src={videoStreamUrl(video.id)}
            onClick={togglePlay}
            style={{ flex: 1, minHeight: 0, width: "100%", background: "#000", borderRadius: 8 }}
            onTimeUpdate={() => !playing && setCurrentTime(videoRef.current?.currentTime ?? 0)}
            onLoadedMetadata={handleLoadedMetadata}
            onPlay={() => setPlaying(true)}
            onPause={() => {
              setPlaying(false);
              setCurrentTime(videoRef.current?.currentTime ?? 0);
            }}
          />
          <TransportBar
            playing={playing}
            currentTime={currentTime}
            duration={duration}
            onTogglePlay={togglePlay}
            onStep={(d) => seekTo(currentTime + d)}
            onSnip={handleSnip}
            onShowShortcuts={() => setShortcutsOpen(true)}
          />
        </div>

        <ClipSidebar
          segment={activeSegment}
          index={activeIndex}
          segments={segments}
          duration={duration}
          existingTags={existingTags}
          onSetDecision={(d) => activeSegment && setDecision(activeSegment, d)}
          onAddTag={handleAddTag}
          onRemoveTag={handleRemoveTag}
        />
      </div>

      <div style={{ flex: "none", borderTop: "1px solid var(--border)", background: "#181b20", padding: "8px 16px 10px" }}>
        <Timeline
          duration={duration}
          currentTime={currentTime}
          segments={segments}
          activeSegmentId={activeSegment?.id ?? null}
          zoom={zoom}
          playing={playing}
          onSeek={seekTo}
          onToggleCut={(s) => setDecision(s, s.decision === "cut" ? "keep" : "cut")}
          onRemoveBoundary={handleRemoveBoundary}
        />
        <div style={{ display: "flex", gap: 16, alignItems: "center", fontSize: 12, marginTop: 6, flexWrap: "wrap" }} className="muted">
          <span>
            <Swatch style={{ background: "var(--kept)" }} /> Kept
          </span>
          <span>
            <Swatch style={{ background: "#2a2e35", border: "1px dashed #4b525c" }} /> Cut
          </span>
          <span>
            <Swatch style={{ border: "1px dashed var(--ai)" }} /> Suggested
          </span>
          <span>Click to seek · Double-click a clip to keep/cut · Click a split line to remove it</span>
          <span style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center" }}>
            Zoom
            <button className="btn btn-sm btn-icon" style={{ width: 28, height: 24 }} aria-label="Zoom out" onClick={() => zoomBy(0.5)} disabled={zoom <= 1}>
              −
            </button>
            <span className="mono" style={{ minWidth: 30, textAlign: "center" }}>{zoom}×</span>
            <button className="btn btn-sm btn-icon" style={{ width: 28, height: 24 }} aria-label="Zoom in" onClick={() => zoomBy(2)} disabled={zoom >= MAX_ZOOM}>
              +
            </button>
          </span>
        </div>
      </div>

      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        video={video}
        keptDuration={keptDuration}
        job={exportJob}
        onStart={handleStartExport}
      />

      <Modal
        open={shortcutsOpen}
        title="Keyboard shortcuts"
        onClose={() => setShortcutsOpen(false)}
        actions={
          <button className="btn" onClick={() => setShortcutsOpen(false)}>
            Close
          </button>
        }
      >
        <table style={{ borderCollapse: "collapse", fontSize: 13 }}>
          <tbody>
            {SHORTCUTS.map(([keys, action]) => (
              <tr key={keys}>
                <td style={{ padding: "5px 16px 5px 0", whiteSpace: "nowrap" }}>
                  <span className="kbd">{keys}</span>
                </td>
                <td className="muted" style={{ padding: "5px 0" }}>
                  {action}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Modal>
    </div>
  );
}

function Swatch({ style }: { style: React.CSSProperties }) {
  return (
    <span
      style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, verticalAlign: "-1px", marginRight: 4, ...style }}
    />
  );
}
