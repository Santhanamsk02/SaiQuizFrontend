import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, X } from "lucide-react";

const BUTTON_VARIANTS = {
  primary:
    "bg-gradient-to-r from-sky-500 to-blue-600 text-white hover:from-sky-600 hover:to-blue-700 active:scale-[0.98] shadow-sm shadow-sky-500/25 disabled:from-sky-300 disabled:to-blue-300",
  secondary:
    "bg-white text-slate-700 border border-sky-200/80 hover:border-sky-300 hover:bg-sky-50/60 active:scale-[0.98] shadow-sm",
  danger:
    "bg-gradient-to-r from-rose-500 to-pink-600 text-white hover:from-rose-600 hover:to-pink-700 active:scale-[0.98] shadow-sm shadow-rose-500/20 disabled:from-rose-300 disabled:to-pink-300",
  ghost:
    "bg-transparent text-slate-600 hover:bg-sky-50 hover:text-sky-900 active:scale-[0.98]",
  emerald:
    "bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:from-emerald-600 hover:to-teal-700 active:scale-[0.98] shadow-sm shadow-emerald-500/20 disabled:from-emerald-300 disabled:to-teal-300",
};

const BUTTON_SIZES = {
  sm: "px-3 py-1.5 text-xs gap-1.5 min-h-[34px]",
  md: "px-4 py-2 text-sm gap-2 min-h-[38px]",
  lg: "px-5 py-2.5 text-sm sm:text-base gap-2 min-h-[44px]",
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  className = "",
  type = "button",
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center rounded-xl font-semibold transition-all duration-150 disabled:cursor-not-allowed disabled:active:scale-100 ${
        BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.primary
      } ${BUTTON_SIZES[size] || BUTTON_SIZES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

const BADGE_VARIANTS = {
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
  info: "bg-sky-50 text-sky-700 border-sky-200",
  violet: "bg-indigo-50 text-indigo-700 border-indigo-200",
  purple: "bg-purple-50 text-purple-700 border-purple-200",
  sky: "bg-cyan-50 text-cyan-700 border-cyan-200",
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  danger: "bg-rose-50 text-rose-700 border-rose-200",
};

export function Badge({ children, variant = "neutral", className = "" }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}

export function Card({ children, className = "", hover = false }) {
  return (
    <div
      className={`rounded-2xl border border-sky-100 bg-white/95 shadow-sm shadow-sky-900/[0.03] ${
        hover
          ? "transition-all duration-200 hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-md hover:shadow-sky-900/[0.06]"
          : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}

const STAT_TONES = {
  brand: {
    bar: "from-brand-500 to-violet-500",
    icon: "bg-gradient-to-br from-brand-50 to-violet-100 text-brand-700 ring-1 ring-brand-200/70",
  },
  emerald: {
    bar: "from-emerald-500 to-teal-500",
    icon: "bg-gradient-to-br from-emerald-50 to-teal-100 text-emerald-700 ring-1 ring-emerald-200/70",
  },
  amber: {
    bar: "from-amber-500 to-orange-500",
    icon: "bg-gradient-to-br from-amber-50 to-orange-100 text-amber-700 ring-1 ring-amber-200/70",
  },
  rose: {
    bar: "from-rose-500 to-pink-500",
    icon: "bg-gradient-to-br from-rose-50 to-pink-100 text-rose-700 ring-1 ring-rose-200/70",
  },
  sky: {
    bar: "from-sky-500 to-cyan-500",
    icon: "bg-gradient-to-br from-sky-50 to-cyan-100 text-sky-700 ring-1 ring-sky-200/70",
  },
  slate: {
    bar: "from-slate-500 to-slate-700",
    icon: "bg-gradient-to-br from-slate-100 to-slate-200 text-slate-700 ring-1 ring-slate-200",
  },
};

export function StatCard({ label, value, hint, icon: Icon, tone = "brand", className = "" }) {
  const palette = STAT_TONES[tone] || STAT_TONES.brand;
  return (
    <Card hover className={`relative overflow-hidden p-4 sm:p-5 ${className}`}>
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${palette.bar}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
          <p className="mt-1.5 truncate font-mono text-xl font-bold tracking-tight text-slate-900 sm:mt-2 sm:text-2xl">
            {value}
          </p>
          {hint && <p className="mt-1 break-words text-xs text-slate-500">{hint}</p>}
        </div>
        {Icon && (
          <div className={`shrink-0 rounded-xl p-2 sm:p-2.5 ${palette.icon}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </Card>
  );
}

const MODAL_MAX_PX = {
  "max-w-sm": "24rem",
  "max-w-md": "28rem",
  "max-w-lg": "32rem",
  "max-w-xl": "36rem",
  "max-w-2xl": "42rem",
  "max-w-3xl": "48rem",
  "max-w-4xl": "56rem",
  "max-w-5xl": "64rem",
  "max-w-6xl": "72rem",
  "max-w-7xl": "80rem",
};

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = "max-w-lg",
  resizable = false,
  children,
}) {
  const [customSize, setCustomSize] = useState(null); // { width: number, height?: number } | null
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setCustomSize(null);
      return undefined;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const resolvedMax = MODAL_MAX_PX[maxWidth]
    ? `min(100%, ${MODAL_MAX_PX[maxWidth]})`
    : undefined;

  const startCornerResize = (e) => {
    if (!resizable || !dialogRef.current) return;
    e.preventDefault();
    const rect = dialogRef.current.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startW = rect.width;
    const startH = rect.height;

    const onMove = (moveEvt) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const nextW = Math.min(Math.max(300, startW + (moveEvt.clientX - startX) * 2), vw - 24);
      const nextH = Math.min(Math.max(320, startH + (moveEvt.clientY - startY)), Math.round(vh * 0.94));
      setCustomSize({ width: Math.round(nextW), height: Math.round(nextH) });
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const dialogStyle = customSize
    ? {
        width: `${customSize.width}px`,
        maxWidth: "calc(100vw - 16px)",
        height: customSize.height ? `${customSize.height}px` : undefined,
        maxHeight: "94dvh",
      }
    : resolvedMax
    ? { maxWidth: resolvedMax }
    : undefined;

  const modalNode = (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-sky-950/30 p-2 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        ref={dialogRef}
        style={dialogStyle}
        className={`animate-scale-in relative flex max-h-[92dvh] w-full ${
          customSize || resolvedMax ? "" : maxWidth
        } flex-col overflow-hidden rounded-2xl border border-sky-100 bg-white shadow-2xl shadow-sky-950/15`}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-sky-100 bg-gradient-to-r from-white via-sky-50/60 to-blue-50/70 px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-4">
          <div className="min-w-0 flex-1">
            <h2 id="modal-title" className="break-words text-base font-bold text-slate-900 sm:text-lg">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 break-words text-xs text-slate-500 sm:text-sm">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 min-w-0 flex-1 overscroll-contain overflow-y-auto overflow-x-hidden px-4 py-4 sm:px-6 sm:py-5">
          {children}
        </div>
        {resizable && (
          <div
            role="button"
            tabIndex={0}
            aria-label="Drag to resize dialog"
            title="Drag corner to resize dialog (double-click to reset)"
            onPointerDown={startCornerResize}
            onDoubleClick={() => setCustomSize(null)}
            className="hidden cursor-nwse-resize select-none sm:flex items-center justify-center absolute bottom-1 right-1 h-4 w-4 rounded-sm text-sky-400 hover:text-sky-700"
          >
            <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M11 3L3 11M11 7L7 11" strokeLinecap="round" />
            </svg>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalNode, document.body) : modalNode;
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="animate-fade-in-up flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/80 px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 rounded-2xl bg-gradient-to-br from-brand-50 to-violet-100 p-3.5 text-brand-700 ring-1 ring-brand-200/60">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <h3 className="text-base font-bold text-slate-900">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-slate-500">{description}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function Spinner({ label = "Loading..." }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-12 text-sm font-medium text-slate-500">
      <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
      <span>{label}</span>
    </div>
  );
}
