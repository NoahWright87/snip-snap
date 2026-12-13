import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, Folder, Video, VideoStatus } from "../api";
import FolderSection from "../components/FolderSection";
import { Icon, Modal, useToast } from "../components/ui";
import { dirOf, formatDuration } from "../format";

type Filter = "all" | "todo" | "exported";

const STATUS: Record<VideoStatus, { label: string; color: string }> = {
  unprocessed: { label: "Not started", color: "var(--text-muted)" },
  in_progress: { label: "In progress", color: "var(--primary-soft)" },
  exported: { label: "Exported", color: "var(--success)" },
};

export default function LibraryView() {
  const navigate = useNavigate();
  const toast = useToast();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [manualAddOpen, setManualAddOpen] = useState(false);
  const [manualPath, setManualPath] = useState("");
  const [removing, setRemoving] = useState<Folder | null>(null);

  async function refresh() {
    try {
      const [f, v] = await Promise.all([api.listFolders(), api.listVideos()]);
      setFolders(f);
      setVideos(v);
    } catch (err) {
      toast.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function ingest(path: string) {
    try {
      const result = await api.ingest(path);
      toast.success(
        `Added ${result.added.length} video${result.added.length === 1 ? "" : "s"}` +
          (result.skipped_existing ? ` (${result.skipped_existing} already in library)` : ""),
      );
      await refresh();
    } catch (err) {
      toast.error(err);
    }
  }

  // The native folder picker is the common case; typing a path is the fallback
  // for when the picker isn't available.
  async function handleAddFolder() {
    try {
      const result = await api.pickFolder();
      if (result.path) await ingest(result.path);
    } catch {
      setManualAddOpen(true);
    }
  }

  async function confirmRemove() {
    if (!removing) return;
    try {
      await api.removeFolder(removing.id);
      setRemoving(null);
      await refresh();
    } catch (err) {
      toast.error(err);
    }
  }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return videos.filter((v) => {
      if (filter === "todo" && v.status === "exported") return false;
      if (filter === "exported" && v.status !== "exported") return false;
      return !q || v.filename.toLowerCase().includes(q);
    });
  }, [videos, filter, query]);

  const byFolder = useMemo(() => {
    const group = (list: Video[]) => {
      const map = new Map<string, Video[]>();
      for (const v of list) {
        const key = dirOf(v.path);
        map.set(key, [...(map.get(key) ?? []), v]);
      }
      return map;
    };
    return { visible: group(visible), all: group(videos) };
  }, [visible, videos]);

  function renderVideoCard(video: Video) {
    // Client-side navigation on purpose: a full page load fires `pagehide`,
    // which the heartbeat treats as "the app is closing".
    const open = () => navigate(`/videos/${video.id}`);
    const keptFraction =
      video.duration && video.segment_count > 0 ? Math.min(1, video.kept_duration / video.duration) : 0;
    const status = STATUS[video.status];

    return (
      <button
        key={video.id}
        onClick={open}
        style={{
          all: "unset",
          cursor: "pointer",
          background: "var(--bg-raised)",
          border: "1px solid var(--border)",
          borderRadius: 10,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
        className="video-card"
      >
        <div
          style={{
            aspectRatio: "16 / 9",
            background: "linear-gradient(135deg, #2a2e35, #1a1d22)",
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#4b525c",
          }}
        >
          <Icon.film />
          <span
            className="mono"
            style={{
              position: "absolute",
              right: 8,
              bottom: 8,
              background: "rgba(0,0,0,.75)",
              color: "#fff",
              padding: "2px 6px",
              borderRadius: 4,
              fontSize: 12,
            }}
          >
            {formatDuration(video.duration)}
          </span>
        </div>
        <div style={{ height: 4, background: "var(--border)" }}>
          <div
            style={{
              height: 4,
              width: `${(video.status === "exported" ? 1 : keptFraction) * 100}%`,
              background: video.status === "exported" ? "var(--success)" : "var(--kept)",
            }}
          />
        </div>
        <div style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{video.filename}</div>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12 }}>
            <span style={{ color: status.color }}>{status.label}</span>
            <span className="muted">
              {video.segment_count > 0 ? `${formatDuration(video.kept_duration)} kept` : ""}
            </span>
          </div>
        </div>
      </button>
    );
  }

  return (
    <div className="page">
      <header className="topbar" style={{ flexWrap: "wrap" }}>
        <h1 style={{ fontSize: 18, fontWeight: 700, flex: 1 }}>
          ¡Snip Snap! <span style={{ color: "var(--accent)" }}>✂</span>
        </h1>
        <input
          className="input"
          placeholder="Search videos…"
          aria-label="Search videos"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ width: 240 }}
        />
        <div className="segmented" role="group" aria-label="Filter videos">
          {(
            [
              ["all", "All"],
              ["todo", "To do"],
              ["exported", "Exported"],
            ] as const
          ).map(([value, label]) => (
            <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>
              {label}
            </button>
          ))}
        </div>
        <button className="btn btn-primary" onClick={handleAddFolder}>
          + Add folder
        </button>
      </header>

      <main style={{ flex: 1, overflowY: "auto", padding: "20px 24px", display: "flex", flexDirection: "column", gap: 18 }}>
        {loading && <p className="muted">Loading…</p>}

        {!loading && folders.length === 0 && (
          <div style={{ margin: "80px auto", textAlign: "center", maxWidth: 420, display: "flex", flexDirection: "column", gap: 14, alignItems: "center" }}>
            <h2 style={{ fontSize: 20 }}>No videos yet</h2>
            <p className="muted" style={{ margin: 0 }}>
              Point Snip Snap at a folder of videos to get started. Your files are never moved or changed.
            </p>
            <button className="btn btn-primary" onClick={handleAddFolder}>
              + Add folder
            </button>
          </div>
        )}

        {folders.map((folder) => (
          <FolderSection
            key={folder.id}
            folder={folder}
            videos={byFolder.visible.get(folder.path) ?? []}
            totalInFolder={byFolder.all.get(folder.path)?.length ?? 0}
            onRemove={() => setRemoving(folder)}
          >
            {renderVideoCard}
          </FolderSection>
        ))}
      </main>

      <Modal
        open={manualAddOpen}
        title="Add a folder of videos"
        onClose={() => setManualAddOpen(false)}
        actions={
          <>
            <button className="btn" onClick={() => setManualAddOpen(false)}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              disabled={!manualPath.trim()}
              onClick={async () => {
                setManualAddOpen(false);
                await ingest(manualPath.trim());
                setManualPath("");
              }}
            >
              Add
            </button>
          </>
        }
      >
        <p className="muted" style={{ margin: 0 }}>
          The folder picker isn't available, so type the folder's path instead.
        </p>
        <label className="field">
          Folder path
          <input
            className="input"
            autoFocus
            placeholder="C:\Videos\MyFootage"
            value={manualPath}
            onChange={(e) => setManualPath(e.target.value)}
          />
        </label>
      </Modal>

      <Modal
        open={removing != null}
        title="Remove folder from library?"
        onClose={() => setRemoving(null)}
        actions={
          <>
            <button className="btn" onClick={() => setRemoving(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={confirmRemove}>
              Remove
            </button>
          </>
        }
      >
        <p style={{ margin: 0, overflowWrap: "anywhere" }}>
          <b>{removing?.path}</b> will disappear from Snip Snap.
        </p>
        <p className="muted" style={{ margin: 0 }}>
          Your video files and saved edits stay on disk. Add the folder again to pick up where you left off.
        </p>
      </Modal>
    </div>
  );
}
