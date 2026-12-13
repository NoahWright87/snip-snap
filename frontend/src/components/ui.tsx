import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";

// Small in-app UI primitives (modal, toasts, icons). snip-snap is a desktop
// app with its own look, so these live here rather than in a shared package.

export function Modal({
  open,
  title,
  onClose,
  children,
  actions,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2 style={{ fontSize: 18 }}>{title}</h2>
        {children}
        {actions && <div className="modal-actions">{actions}</div>}
      </div>
    </div>
  );
}

type ToastKind = "error" | "success" | "info";
interface ToastItem {
  id: number;
  kind: ToastKind;
  content: ReactNode;
}

const ToastContext = createContext<(kind: ToastKind, content: ReactNode) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const push = useCallback(
    (kind: ToastKind, content: ReactNode) => {
      const id = Date.now() + Math.random();
      setToasts((t) => [...t.slice(-3), { id, kind, content }]);
      // Errors stay until dismissed; everything else fades on its own.
      if (kind !== "error") window.setTimeout(() => dismiss(id), 8000);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="status">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            <div>{t.content}</div>
            <button aria-label="Dismiss" onClick={() => dismiss(t.id)}>
              ✕
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const push = useContext(ToastContext);
  return {
    error: (err: unknown) => push("error", err instanceof Error ? err.message : String(err)),
    success: (content: ReactNode) => push("success", content),
    info: (content: ReactNode) => push("info", content),
  };
}

const iconProps = {
  width: 16,
  height: 16,
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export const Icon = {
  back2: () => (
    <svg {...iconProps}>
      <path d="M8 3 3 8l5 5M13 3 8 8l5 5" />
    </svg>
  ),
  back: () => (
    <svg {...iconProps}>
      <path d="M10 3 5 8l5 5" />
    </svg>
  ),
  fwd: () => (
    <svg {...iconProps}>
      <path d="m6 3 5 5-5 5" />
    </svg>
  ),
  fwd2: () => (
    <svg {...iconProps}>
      <path d="m3 3 5 5-5 5M8 3l5 5-5 5" />
    </svg>
  ),
  play: () => (
    <svg {...iconProps} fill="currentColor" stroke="none">
      <path d="M4 2.5v11l9.5-5.5z" />
    </svg>
  ),
  pause: () => (
    <svg {...iconProps} fill="currentColor" stroke="none">
      <rect x="3.5" y="2.5" width="3" height="11" rx="0.5" />
      <rect x="9.5" y="2.5" width="3" height="11" rx="0.5" />
    </svg>
  ),
  scissors: () => (
    <svg {...iconProps}>
      <circle cx="4" cy="4" r="2" />
      <circle cx="4" cy="12" r="2" />
      <path d="M5.6 5.2 14 12M5.6 10.8 14 4" />
    </svg>
  ),
  sparkle: () => (
    <svg {...iconProps}>
      <path d="M8 2v3M8 11v3M2 8h3M11 8h3M4 4l1.5 1.5M10.5 10.5 12 12M12 4l-1.5 1.5M5.5 10.5 4 12" />
    </svg>
  ),
  film: () => (
    <svg {...iconProps} width={28} height={28}>
      <rect x="2" y="3" width="12" height="10" rx="1.5" />
      <path d="M5 3v10M11 3v10M2 6h3M2 10h3M11 6h3M11 10h3" />
    </svg>
  ),
};
