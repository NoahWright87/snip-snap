import { useFfmpegStatus } from "../hooks/useFfmpegStatus";

export default function FfmpegBanner() {
  const status = useFfmpegStatus();
  if (!status || status.state === "ready") return null;

  const isError = status.state === "error";
  const pct = status.progress != null ? ` (${Math.round(status.progress * 100)}%)` : "";

  return (
    <div
      role="status"
      style={{
        flex: "none",
        padding: "0.5rem 1rem",
        background: isError ? "var(--danger)" : "#2e1065",
        color: "#fff",
        fontSize: 13,
      }}
    >
      {isError ? (
        <>⚠ {status.message}</>
      ) : (
        <>
          Setting up ffmpeg in the background{pct}: {status.message || "this may take a minute"}. You can keep
          editing; export will wait until it's ready.
        </>
      )}
    </div>
  );
}
