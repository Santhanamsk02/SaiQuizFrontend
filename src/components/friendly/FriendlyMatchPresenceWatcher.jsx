import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Check, Clock, Swords, Users, X } from "lucide-react";
import { friendlyMatchApi } from "../../services/api";
import { useToast } from "../ui/ToastContext";
import { QuestionModeBadge } from "./FriendlyMatchBadges";

/**
 * Global student presence & live Friendly Match invite listener mounted inside PortalLayout.
 * Sends a 15s heartbeat so online opponents appear accurately and surfaces incoming invites anywhere in the portal.
 */
export default function FriendlyMatchPresenceWatcher({ enabled }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { addToast } = useToast();
  const [invites, setInvites] = useState([]);
  const [dismissedIds, setDismissedIds] = useState(() => new Set());
  const [respondingId, setRespondingId] = useState(null);

  const pollPresence = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await friendlyMatchApi.presence();
      setInvites(res?.pending_invites || []);
    } catch {
      // Ignore transient network failures cleanly during background presence poll
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return undefined;
    pollPresence();
    const timer = setInterval(pollPresence, 12000);
    return () => clearInterval(timer);
  }, [enabled, pollPresence]);

  const visibleInvites = invites.filter((inv) => {
    if (dismissedIds.has(inv.match_id)) return false;
    if (location.pathname === `/student/friendly-match/${inv.match_id}`) return false;
    return true;
  });

  if (!enabled || visibleInvites.length === 0) return null;

  const topInvite = visibleInvites[0];

  const handleRespond = async (action) => {
    setRespondingId(topInvite.match_id);
    try {
      await friendlyMatchApi.respondInvite(topInvite.match_id, action);
      setInvites((prev) => prev.filter((i) => i.match_id !== topInvite.match_id));
      if (action === "accept") {
        addToast(`Joined ${topInvite.creator_name}'s arena lobby!`, "success");
        navigate(`/student/friendly-match/${topInvite.match_id}`);
      } else {
        addToast("Declined Friendly Match invite.", "info", 1800);
      }
    } catch (err) {
      addToast(err.message || "Could not respond to invite.", "error");
    } finally {
      setRespondingId(null);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[min(370px,calc(100vw-2rem))] animate-fade-in-up">
      <div className="overflow-hidden rounded-2xl border border-sky-300 bg-white/95 shadow-2xl ring-2 ring-sky-200/70 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 px-4 py-2.5 text-white">
          <div className="flex items-center gap-2 text-xs font-extrabold tracking-wide">
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-300 opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400" />
            </span>
            <Swords className="h-3.5 w-3.5" />
            FRIENDLY MATCH INVITE
          </div>
          <button
            type="button"
            aria-label="Dismiss invite notification"
            onClick={() => setDismissedIds((prev) => new Set([...prev, topInvite.match_id]))}
            className="rounded-lg p-0.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              <strong className="text-slate-900">{topInvite.creator_name}</strong> challenged you to:
            </p>
            <p className="mt-0.5 truncate text-sm font-extrabold text-slate-900">
              {topInvite.title}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <QuestionModeBadge mode={topInvite.question_mode} />
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono font-bold text-slate-700">
              {topInvite.total_questions} Qs
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono font-bold text-slate-700">
              <Clock className="h-3 w-3 text-slate-400" />
              {topInvite.duration_minutes}m
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono font-bold text-emerald-700">
              <Users className="h-3 w-3" />
              {topInvite.joined_count}/{topInvite.max_players}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={respondingId === topInvite.match_id}
              onClick={() => handleRespond("decline")}
              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
            >
              Decline
            </button>
            <button
              type="button"
              disabled={respondingId === topInvite.match_id}
              onClick={() => handleRespond("accept")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition-all hover:from-sky-700 hover:to-blue-700 disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              Accept &amp; Join
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
