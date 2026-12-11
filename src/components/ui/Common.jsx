import { useEffect } from "react";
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
    <Card hover className={`relative overflow-hidden p-5 ${className}`}>
      <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${palette.bar}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
          <p className="mt-2 truncate font-mono text-2xl font-bold tracking-tight text-slate-900">
            {value}
          </p>
          {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
        </div>
        {Icon && (
          <div className={`shrink-0 rounded-xl p-2.5 ${palette.icon}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </Card>
  );
}

export function Modal({ open, onClose, title, subtitle, maxWidth = "max-w-lg", children }) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const modalNode = (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-sky-950/30 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`animate-scale-in flex max-h-[92dvh] w-full ${maxWidth} flex-col overflow-hidden rounded-t-2xl border border-sky-100 bg-white shadow-2xl shadow-sky-950/15 sm:rounded-2xl`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-sky-100 bg-gradient-to-r from-white via-sky-50/60 to-blue-50/70 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="modal-title" className="text-base font-bold text-slate-900 sm:text-lg">
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overscroll-contain overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">{children}</div>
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
