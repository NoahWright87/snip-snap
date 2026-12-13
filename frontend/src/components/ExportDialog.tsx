import { useState } from "react";
import { api, ExportJobStatus, Resolution, Video } from "../api";
import { dirOf, formatDuration } from "../format";
import { Modal, useToast } from "./ui";

function defaultOutputPath(video: Video): string {
  const sep = video.path.includes("\\") ? "\\" : "/";
  const dot = video.filename.lastIndexOf(".");
  const name = dot >= 0 ? `${video.filename.slice(0, dot)}_edited${video.filename.slice(dot)}` : `${video.filename}_edited`;
  return `${dirOf(video.path)}${sep}edited${sep}${name}`;
}

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
  video: Video;
  keptDuration: number;
  job: ExportJobStatus | null;
  onStart: (outputPath: string | null, resolution: Resolution) => void;
}

export default function ExportDialog({ open, onClose, video, keptDuration, job, onStart }: ExportDialogProps) {
  const toast = useToast();
  const [outputPath, setOutputPath] = useState<string | null>(null);
  const [resolution, setResolution] = useState<Resolution>("1080p");
  const running = job?.state === "running";
  const shownPath = outputPath ?? defaultOutputPath(video);

  async function handleChange() {
    try {
      const result = await api.pickSaveFile(dirOf(shownPath), shownPath.slice(dirOf(shownPath).length + 1));
      if (result.path) setOutputPath(result.path);
    } catch {
      const typed = window.prompt("The file picker isn't available. Type the output path:", shownPath);
      if (typed?.trim()) setOutputPath(typed.trim());
    }
  }

  return (
    <Modal
      open={open}
      title="Export edited video"
      onClose={onClose}
      actions={
        <>
          <button className="btn" onClick={onClose}>
            {running ? "Close (keeps exporting)" : "Cancel"}
          </button>
          <button
            className="btn btn-primary"
            disabled={running || keptDuration <= 0}
            onClick={() => onStart(outputPath, resolution)}
          >
            {running ? "Exporting…" : "Export"}
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        The exported video will be <b>{formatDuration(keptDuration)}</b> long (from {formatDuration(video.duration)}).
      </p>

      <div className="field">
        Save to
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <code
            className="mono"
            style={{
              flex: 1,
              padding: "8px 10px",
              background: "var(--bg-sunken)",
              borderRadius: "var(--radius)",
              color: "var(--text)",
              overflowWrap: "anywhere",
              fontSize: 12,
            }}
          >
            {shownPath}
          </code>
          <button className="btn" onClick={handleChange}>
            Change…
          </button>
        </div>
        {outputPath && (
          <button className="btn btn-link" style={{ alignSelf: "flex-start", fontSize: 12 }} onClick={() => setOutputPath(null)}>
            Use the default location
          </button>
        )}
      </div>

      <label className="field">
        Resolution
        <select className="select" value={resolution} onChange={(e) => setResolution(e.target.value as Resolution)}>
          <option value="1080p">1080p (recommended)</option>
          <option value="720p">720p</option>
          <option value="original">Original resolution</option>
        </select>
      </label>

      {running && (
        <div>
          <div style={{ height: 6, background: "var(--border)", borderRadius: 3, overflow: "hidden" }}>
            <div style={{ height: 6, width: `${(job.progress ?? 0) * 100}%`, background: "var(--primary)" }} />
          </div>
          <p className="muted" style={{ margin: "6px 0 0", fontSize: 13 }}>
            Exporting{job.progress != null ? `: ${Math.round(job.progress * 100)}%` : "…"} You can close this and keep
            editing.
          </p>
        </div>
      )}
      {job?.state === "failed" && <p style={{ margin: 0, color: "var(--danger)" }}>Export failed: {job.error}</p>}
      {job?.state === "succeeded" && job.output_path && (
        <p style={{ margin: 0 }}>
          ✓ Exported to{" "}
          <button
            className="btn btn-link"
            onClick={() => api.openFile(job.output_path!).catch((err) => toast.error(err))}
            style={{ overflowWrap: "anywhere", textAlign: "left" }}
          >
            {job.output_path}
          </button>
        </p>
      )}
    </Modal>
  );
}
