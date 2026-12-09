export function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDurationSeconds(seconds) {
  if (seconds == null || Number.isNaN(seconds)) return "—";
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}

export function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n) => String(n).padStart(2, "0");
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function statusMeta(status) {
  switch (status) {
    case "pending":
      return { label: "Pending", variant: "neutral" };
    case "in_progress":
      return { label: "In Progress", variant: "info" };
    case "completed":
    case "submitted":
      return { label: "Submitted", variant: "success" };
    case "timed_out":
      return { label: "Timed Out", variant: "warning" };
    case "terminated":
    case "terminated_malpractice":
      return { label: "Terminated (Malpractice)", variant: "danger" };
    default:
      return { label: status || "Unknown", variant: "neutral" };
  }
}

export function questionTypeLabel(type) {
  switch (type) {
    case "mcq":
      return "Multiple Choice";
    case "fillup":
      return "Fill in the Blank";
    case "match":
      return "Match the Following";
    case "true_false":
      return "True / False";
    case "coding":
      return "Java Coding";
    default:
      return type;
  }
}
