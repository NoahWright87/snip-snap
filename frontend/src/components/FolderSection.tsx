import { ReactNode, useState } from "react";
import { Folder, Video } from "../api";
import { plural } from "../format";

interface FolderSectionProps {
  folder: Folder;
  videos: Video[];
  totalInFolder: number;
  children: (video: Video) => ReactNode;
  onRemove: () => void;
}

export default function FolderSection({ folder, videos, totalInFolder, children, onRemove }: FolderSectionProps) {
  const [expanded, setExpanded] = useState(true);
  const todo = videos.filter((v) => v.status !== "exported").length;

  return (
    <section style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <button
          className="btn btn-sm"
          style={{ border: "none", padding: "0 4px" }}
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse folder" : "Expand folder"}
          onClick={() => setExpanded((e) => !e)}
        >
          {expanded ? "▾" : "▸"}
        </button>
        <h2 style={{ fontSize: 15, fontWeight: 600, overflowWrap: "anywhere" }}>{folder.path}</h2>
        <span className="muted" style={{ fontSize: 13 }}>
          {plural(totalInFolder, "video")}
          {totalInFolder > 0 && (todo === 0 && videos.length > 0 ? " · all exported" : ` · ${todo} to do`)}
        </span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button
            className="btn btn-sm btn-ai"
            disabled
            title="Coming soon: auto-edit every video in this folder using what the app has learned from your past edits"
          >
            Batch auto-edit… <span className="soon">soon</span>
          </button>
          <button className="btn btn-sm" onClick={onRemove}>
            Remove from library…
          </button>
        </span>
      </div>

      {expanded && (
        <div style={{ marginTop: 14 }}>
          {videos.length === 0 ? (
            <p className="muted">{totalInFolder === 0 ? "No videos in this folder yet." : "No videos match."}</p>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
                gap: 16,
              }}
            >
              {videos.map(children)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
