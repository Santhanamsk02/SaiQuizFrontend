export default function ScoreRing({ percentage = 0, passed = null, size = 96, strokeWidth = 9 }) {
  const safePct = Math.max(0, Math.min(100, Number(percentage) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (safePct / 100) * circumference;

  let strokeColor = "text-brand-600";
  let textColor = "text-slate-900";
  if (passed === true) {
    strokeColor = "text-emerald-600";
    textColor = "text-emerald-700";
  } else if (passed === false) {
    strokeColor = "text-rose-600";
    textColor = "text-rose-700";
  }

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={`Score ${safePct}%`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-200"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className={`${strokeColor} transition-[stroke-dashoffset] duration-500 ease-out`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`font-mono text-lg font-bold leading-none ${textColor}`}>
          {Math.round(safePct)}%
        </span>
      </div>
    </div>
  );
}
