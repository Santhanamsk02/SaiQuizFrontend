import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlarmClock,
  ArrowLeft,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Flag,
  MessageSquare,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  XCircle,
} from "lucide-react";
import CodingExamWorkspace from "../../components/student/CodingExamWorkspace";
import SqlExamWorkspace from "../../components/student/SqlExamWorkspace";
import {
  getMedalMeta,
  MedalBadge,
  QuestionModeBadge,
} from "../../components/friendly/FriendlyMatchBadges";
import {
  FriendlyMatchChatDrawer,
  FriendlyMatchSolveAnnouncementBanner,
  FriendlyMatchVoiceControls,
  RemoteVoiceAudioPlayers,
  TypingDotsSymbol,
} from "../../components/friendly/FriendlyMatchCommsUI";
import { Badge, Button, Card, Modal, Spinner } from "../../components/ui/Common";
import ConfettiBurst from "../../components/ui/ConfettiBurst";
import { useToast } from "../../components/ui/ToastContext";
import { useAuth } from "../../context/AuthContext";
import { useSingaari } from "../../singaari/SingaariContext";
import { useFriendlyMatchComms } from "../../hooks/useFriendlyMatchComms";
import { friendlyMatchApi, singaariApi } from "../../services/api";
import { sanitizeSingaariText } from "../../singaari/sanitizer";
import { formatCountdown } from "../../utils/formatters";

function formatElapsed(sec) {
  const s = Math.max(0, Number(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return m > 0 ? `${m}m ${rem}s` : `${rem}s`;
}

function difficultyDotClass(diff) {
  if (diff === "Easy") return "bg-emerald-500 text-emerald-700 border-emerald-200 bg-emerald-50";
  if (diff === "Hard") return "bg-rose-500 text-rose-700 border-rose-200 bg-rose-50";
  return "bg-amber-500 text-amber-800 border-amber-200 bg-amber-50";
}

export default function StudentFriendlyMatchRoomPage() {
  const { matchId } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { user } = useAuth();
  const { state: singaariState, emitEvent } = useSingaari();
  const singaariReplyLang = singaariState?.settings?.tanglish_enabled ? "ta" : "en";
  const singaariMatchNotifiedRef = useRef(false);
  const [matchRecap, setMatchRecap] = useState({ loading: false, data: null, error: "" });
  const recapFetchedRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [match, setMatch] = useState(null);
  const [error, setError] = useState("");
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);
  const [reviewProblemsMode, setReviewProblemsMode] = useState(false);

  // Squad Voice & Live Chat Drawer
  const [chatOpen, setChatOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const chatOpenRef = useRef(false);
  const prevMsgCountRef = useRef(0);

  useEffect(() => {
    chatOpenRef.current = chatOpen;
    if (chatOpen) setUnreadCount(0);
  }, [chatOpen]);

  // Action loading states
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Host invite more players modal
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [onlinePeers, setOnlinePeers] = useState([]);
  const [peerSearch, setPeerSearch] = useState("");
  const [sendingInviteId, setSendingInviteId] = useState(null);

  // Confetti once when player earns gold/silver/bronze
  const [showConfetti, setShowConfetti] = useState(false);
  const confettiShownRef = useRef(false);

  // Preserve per-question code & evaluation state across question tab switches
  const answerByQidRef = useRef({});
  const [, setAnswerSyncVersion] = useState(0);

  // Track live match transition so all players automatically exit once everyone finishes
  const wasLiveMatchRef = useRef(false);
  const autoExitStartedRef = useRef(false);
  const leaveVoiceRef = useRef(null);
  const [autoLeaveSec, setAutoLeaveSec] = useState(null);

  const loadMatch = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const res = await friendlyMatchApi.getMatch(matchId);
        setMatch(res);
        setRemainingSec(res.remaining_seconds ?? 0);
        setError("");

        // Hydrate answers cache on first load without overwriting unsaved typed code
        (res.questions || []).forEach((q) => {
          if (!answerByQidRef.current[q.id]) {
            const starter =
              q.payload?.starter_code || q.payload?.method_definition?.starter_code || "";
            const savedCode = q.my_progress?.code ?? starter;
            answerByQidRef.current[q.id] = {
              code: savedCode,
              passed_count: q.my_progress?.passed_count || 0,
              total_count:
                q.my_progress?.total_count || (q.payload?.test_cases?.length || 0),
              overall_status:
                q.my_progress?.status === "solved"
                  ? "Accepted"
                  : q.my_progress?.status === "attempted"
                  ? "Attempted"
                  : "NOT_EVALUATED",
              evaluated_code: null,
              test_results: [],
            };
          }
        });

        if (
          !confettiShownRef.current &&
          res.my_medal &&
          ["gold", "silver", "bronze"].includes(res.my_medal)
        ) {
          confettiShownRef.current = true;
          setShowConfetti(true);
        }
      } catch (err) {
        if (!silent) setError(err.message || "Could not load Friendly Match room.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [matchId]
  );

  useEffect(() => {
    answerByQidRef.current = {};
    confettiShownRef.current = false;
    wasLiveMatchRef.current = false;
    autoExitStartedRef.current = false;
    setAutoLeaveSec(null);
    setShowConfetti(false);
    setReviewProblemsMode(false);
    setActiveQuestionIdx(0);
    loadMatch();
  }, [matchId, loadMatch]);

  // Fast polling while lobby is waiting or match is live
  useEffect(() => {
    if (!match || (match.status !== "waiting" && match.status !== "in_progress")) {
      return undefined;
    }
    const timer = setInterval(() => {
      loadMatch({ silent: true });
    }, 2000);
    return () => clearInterval(timer);
  }, [match?.status, loadMatch]);

  // Smooth 1s countdown clock synced to server remaining_seconds
  useEffect(() => {
    if (match?.status !== "in_progress") return undefined;
    const t = setInterval(() => {
      setRemainingSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [match?.status]);

  const loadInvitePeers = useCallback(async () => {
    try {
      const list = await friendlyMatchApi.listOnlinePlayers({ search: peerSearch });
      setOnlinePeers(list || []);
    } catch {
      // ignore
    }
  }, [peerSearch]);

  useEffect(() => {
    if (inviteModalOpen) loadInvitePeers();
  }, [inviteModalOpen, loadInvitePeers]);

  const handleCopyCode = async () => {
    if (!match?.match_code) return;
    try {
      await navigator.clipboard.writeText(match.match_code);
      addToast(`Copied room code ${match.match_code}!`, "success", 1800);
    } catch {
      addToast(`Room Code: ${match.match_code}`, "info");
    }
  };

  const handleStartMatch = async () => {
    setStarting(true);
    try {
      const started = await friendlyMatchApi.startMatch(matchId);
      setMatch(started);
      setRemainingSec(started.remaining_seconds ?? 0);
      addToast("Match started! Solve all questions first to win Gold!", "success");
    } catch (err) {
      addToast(err.message || "Could not start match.", "error");
    } finally {
      setStarting(false);
    }
  };

  const handleCancelMatch = async () => {
    if (!window.confirm("Cancel this waiting lobby?")) return;
    setCancelling(true);
    try {
      await friendlyMatchApi.cancelMatch(matchId);
      addToast("Lobby cancelled.", "info");
      navigate("/student/friendly-match");
    } catch (err) {
      addToast(err.message || "Could not cancel lobby.", "error");
    } finally {
      setCancelling(false);
    }
  };

  const handleLeaveOrForfeit = async () => {
    const msg =
      match?.status === "in_progress"
        ? "Forfeiting an active match records it as Lost. Continue?"
        : "Leave this waiting lobby?";
    if (!window.confirm(msg)) return;
    setLeaving(true);
    try {
      const updated = await friendlyMatchApi.leaveMatch(matchId);
      setMatch(updated);
      if (match?.status === "waiting") {
        navigate("/student/friendly-match");
      } else {
        addToast("You forfeited the match.", "info");
      }
    } catch (err) {
      addToast(err.message || "Could not leave match.", "error");
    } finally {
      setLeaving(false);
    }
  };

  const handleInviteSinglePeer = async (peerId) => {
    setSendingInviteId(peerId);
    try {
      const updated = await friendlyMatchApi.invitePlayers(matchId, [peerId]);
      setMatch(updated);
      addToast("Invitation sent!", "success", 1600);
    } catch (err) {
      addToast(err.message || "Could not invite player.", "error");
    } finally {
      setSendingInviteId(null);
    }
  };

  const myParticipant = useMemo(
    () => (match?.participants || []).find((p) => p.is_me) || null,
    [match]
  );
  const myStudentId = myParticipant?.student_id || user?.id;

  useEffect(() => {
    const shouldFetch = Boolean(
      match?.id && (match.status === "completed" || myParticipant?.all_solved_at)
    );
    if (!shouldFetch || recapFetchedRef.current) return;
    recapFetchedRef.current = true;
    setMatchRecap({ loading: true, data: null, error: "" });
    singaariApi
      .getMatchRecap(match.id, singaariReplyLang)
      .then((res) => setMatchRecap({ loading: false, data: res, error: "" }))
      .catch(() => setMatchRecap({ loading: false, data: null, error: "" }));
  }, [match?.id, match?.status, myParticipant?.all_solved_at, singaariReplyLang]);

  const handleSolveAnnouncement = useCallback(
    (msg) => {
      // Immediately refresh match scoreboard when any friend solves a question
      loadMatch({ silent: true });
      if (msg?.meta?.student_id && Number(msg.meta.student_id) !== Number(myStudentId)) {
        addToast(msg.content, "info", 4000);
      }
    },
    [loadMatch, myStudentId, addToast]
  );

  const handleWsMatchCompleted = useCallback(() => {
    loadMatch({ silent: true });
  }, [loadMatch]);

  const comms = useFriendlyMatchComms({
    matchId,
    myStudentId,
    enabled: Boolean(match && match.status !== "cancelled"),
    onAnnouncement: handleSolveAnnouncement,
    onMatchCompleted: handleWsMatchCompleted,
    onVoiceError: (msg) => addToast(msg, "error"),
  });

  useEffect(() => {
    leaveVoiceRef.current = comms.leaveVoice;
  }, [comms.leaveVoice]);

  useEffect(() => {
    if (!match) return;
    if (match.status === "waiting" || match.status === "in_progress") {
      wasLiveMatchRef.current = true;
    } else if (
      match.status === "completed" &&
      wasLiveMatchRef.current &&
      !autoExitStartedRef.current
    ) {
      autoExitStartedRef.current = true;
      setReviewProblemsMode(false);
      setAutoLeaveSec(6);
    }
  }, [match?.status]);

  useEffect(() => {
    if (autoLeaveSec === null) return undefined;
    if (autoLeaveSec <= 0) {
      try {
        leaveVoiceRef.current?.();
      } catch {
        // ignore voice cleanup failure
      }
      addToast(
        "All players completed the match! Returning everyone to Friendly Match Arena.",
        "success",
        3500
      );
      navigate("/student/friendly-match", { replace: true });
      return undefined;
    }
    const timer = setTimeout(() => {
      setAutoLeaveSec((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);
    return () => clearTimeout(timer);
  }, [autoLeaveSec, navigate, addToast]);

  useEffect(() => {
    const curCount = comms.messages.length;
    if (curCount > prevMsgCountRef.current) {
      const added = comms.messages.slice(prevMsgCountRef.current);
      if (!chatOpenRef.current && prevMsgCountRef.current > 0) {
        const fromOthers = added.filter(
          (m) => Number(m.student_id) !== Number(myStudentId)
        ).length;
        if (fromOthers > 0) setUnreadCount((u) => u + fromOthers);
      }
    }
    prevMsgCountRef.current = curCount;
  }, [comms.messages, myStudentId]);

  const typingByStudentId = useMemo(() => {
    const map = new Map();
    comms.otherTypingUsers.forEach((tu) => {
      const prev = map.get(Number(tu.student_id));
      if (!prev || tu.scope === "chat") map.set(Number(tu.student_id), tu);
    });
    return map;
  }, [comms.otherTypingUsers]);

  const voiceByStudentId = useMemo(
    () => new Map(comms.voiceStates.map((v) => [Number(v.student_id), v])),
    [comms.voiceStates]
  );

  const handleQuestionAnswerChange = useCallback(
    (qid, nextAns) => {
      const prevCode = answerByQidRef.current[qid]?.code;
      answerByQidRef.current[qid] = nextAns;
      if (
        match?.status === "in_progress" &&
        typeof nextAns?.code === "string" &&
        prevCode !== undefined &&
        nextAns.code !== prevCode
      ) {
        comms.notifyTyping("code", true);
      }
    },
    [match?.status, comms]
  );

  const handleQuestionSubmissionComplete = useCallback(
    async (qid, { code, passed, total, isAccepted }) => {
      comms.notifyTyping("code", false);
      const startedAtMs = match?.started_at ? new Date(match.started_at).getTime() : Date.now();
      const elapsedSec = Math.max(0, Math.round((Date.now() - startedAtMs) / 1000));

      answerByQidRef.current[qid] = {
        ...(answerByQidRef.current[qid] || {}),
        code,
        passed_count: passed,
        total_count: total,
        overall_status: isAccepted ? "Accepted" : "Attempted",
      };
      setAnswerSyncVersion((v) => v + 1);

      try {
        const updated = await friendlyMatchApi.submitQuestion(matchId, qid, {
          code,
          passed_count: passed,
          total_count: total,
          elapsed_seconds: elapsedSec,
        });
        setMatch(updated);

        if (isAccepted) {
          const me = updated.participants.find((p) => p.is_me);
          if (updated.my_medal && ["gold", "silver", "bronze"].includes(updated.my_medal)) {
            if (!confettiShownRef.current) {
              confettiShownRef.current = true;
              setShowConfetti(true);
            }
            if (!singaariMatchNotifiedRef.current) {
              singaariMatchNotifiedRef.current = true;
              emitEvent(updated.my_medal === "gold" ? "match_win" : "match_loss");
            }
            const medalMeta = getMedalMeta(updated.my_medal);
            addToast(
              `All ${updated.questions.length} problems solved! You claimed ${medalMeta.shortLabel}!`,
              "success",
              4500
            );
          } else if (me?.all_solved_at) {
            if (!singaariMatchNotifiedRef.current) {
              singaariMatchNotifiedRef.current = true;
              emitEvent("match_loss");
            }
            addToast(
              `All ${updated.questions.length} problems solved! Finished #${me.finish_rank || ""}.`,
              "info",
              4000
            );
          } else {
            addToast(
              `Problem accepted! Progress: ${me?.solved_count || 0}/${updated.questions.length} solved.`,
              "success"
            );
          }
        }
      } catch (err) {
        addToast(err.message || "Could not submit match score.", "error");
      }
    },
    [matchId, match?.started_at, addToast, comms, emitEvent]
  );

  const joinedPlayers = useMemo(
    () => (match?.participants || []).filter((p) => p.invite_status === "joined"),
    [match]
  );
  const activeQuestions = useMemo(() => match?.questions || [], [match]);
  const currentQuestion = activeQuestions[activeQuestionIdx] || null;

  const voiceToolbarProps = {
    inVoice: comms.inVoice,
    micMuted: comms.micMuted,
    deafened: comms.deafened,
    speaking: comms.speaking,
    voiceCount: comms.voiceCount,
    onJoinVoice: comms.joinVoice,
    onLeaveVoice: comms.leaveVoice,
    onToggleMute: comms.toggleMute,
    onToggleDeafen: comms.toggleDeafen,
  };

  const renderCommsOverlays = () => (
    <>
      <RemoteVoiceAudioPlayers streams={comms.remoteAudioStreams} deafened={comms.deafened} />
      <FriendlyMatchSolveAnnouncementBanner
        announcement={comms.latestAnnouncement}
        onDismiss={comms.dismissAnnouncement}
      />
      <FriendlyMatchChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        participants={match?.participants || []}
        myStudentId={myStudentId}
        messages={comms.messages}
        otherTypingUsers={comms.otherTypingUsers}
        voiceStates={comms.voiceStates}
        wsConnected={comms.wsConnected}
        onSendMessage={comms.sendChatMessage}
        onNotifyTyping={comms.notifyTyping}
        voiceProps={voiceToolbarProps}
      />
    </>
  );

  const renderChatButton = () => (
    <button
      type="button"
      onClick={() => setChatOpen(true)}
      className="relative inline-flex h-8 items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-2.5 text-xs font-bold text-sky-900 shadow-2xs transition-colors hover:bg-sky-50"
    >
      <MessageSquare className="h-3.5 w-3.5 text-sky-600" />
      <span>Chat</span>
      {comms.otherTypingUsers.length > 0 ? (
        <TypingDotsSymbol className="text-sky-600" />
      ) : unreadCount > 0 ? (
        <span className="rounded-full bg-rose-500 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white">
          {unreadCount}
        </span>
      ) : null}
    </button>
  );

  if (loading) {
    return (
      <div className="portal-canvas flex min-h-screen items-center justify-center p-6">
        <Spinner label="Connecting to Friendly Match Arena..." />
      </div>
    );
  }

  if (error || !match) {
    return (
      <div className="portal-canvas flex min-h-screen items-center justify-center p-6">
        <Card className="max-w-md space-y-4 p-6 text-center">
          <XCircle className="mx-auto h-10 w-10 text-rose-500" />
          <p className="text-base font-extrabold text-slate-900">{error || "Match not found."}</p>
          <Link to="/student/friendly-match">
            <Button variant="primary">Back to Friendly Match Arena</Button>
          </Link>
        </Card>
      </div>
    );
  }

  if (match.status === "cancelled") {
    return (
      <div className="portal-canvas flex min-h-screen items-center justify-center p-6">
        <Card className="max-w-md space-y-4 p-6 text-center">
          <XCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h2 className="text-lg font-extrabold text-slate-900">Lobby Cancelled</h2>
          <p className="text-xs text-slate-500">
            The host cancelled <strong>{match.title}</strong> before it started.
          </p>
          <Link to="/student/friendly-match">
            <Button variant="primary">Return to Arena Hub</Button>
          </Link>
        </Card>
      </div>
    );
  }

  // PHASE 1: WAITING LOBBY
  if (match.status === "waiting") {
    const seats = [0, 1, 2, 3].map((idx) => match.participants[idx] || null);
    const invitedPendingCount = match.participants.filter((p) => p.invite_status === "invited").length;
    const canStart = match.is_creator && joinedPlayers.length >= 2;

    return (
      <div className="portal-canvas min-h-screen px-3 py-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl space-y-5">
          {/* Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/student/friendly-match"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3 py-2 text-xs font-bold text-sky-800 shadow-2xs hover:bg-sky-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Arena Hub
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <FriendlyMatchVoiceControls {...voiceToolbarProps} />
              {renderChatButton()}
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-2 rounded-xl border border-sky-300 bg-white px-3.5 py-2 font-mono text-xs font-black text-sky-900 shadow-2xs hover:bg-sky-50"
              >
                <span>CODE: {match.match_code}</span>
                <Copy className="h-3.5 w-3.5 text-sky-600" />
              </button>
              <button
                type="button"
                onClick={() => loadMatch({ silent: true })}
                title="Refresh lobby"
                className="rounded-xl border border-sky-200 bg-white p-2 text-sky-700 hover:bg-sky-50"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {renderCommsOverlays()}

          {/* Match Lobby Banner */}
          <Card className="overflow-hidden border-sky-200 bg-gradient-to-br from-white via-sky-50/75 to-indigo-50/50 p-5 sm:p-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="warning">
                    <Sparkles className="mr-1 inline h-3 w-3" />
                    Waiting for Players ({joinedPlayers.length}/4 Joined)
                  </Badge>
                  <QuestionModeBadge mode={match.question_mode} />
                </div>
                <h1 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
                  {match.title}
                </h1>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600">
                  {match.coding_count > 0 && (
                    <span className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-sky-800">
                      <Code2 className="mr-1 inline h-3.5 w-3.5" />
                      {match.coding_count} Coding Qs
                    </span>
                  )}
                  {match.sql_count > 0 && (
                    <span className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-indigo-800">
                      <Database className="mr-1 inline h-3.5 w-3.5" />
                      {match.sql_count} SQL Qs
                    </span>
                  )}
                  <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                    <AlarmClock className="mr-1 inline h-3.5 w-3.5 text-slate-500" />
                    {match.duration_minutes} Minutes
                  </span>
                  {match.difficulties.map((d) => (
                    <Badge key={d} variant={d === "Easy" ? "success" : d === "Hard" ? "danger" : "warning"}>
                      {d}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {match.is_creator ? (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setInviteModalOpen(true)}
                    >
                      <UserPlus className="h-4 w-4" />
                      Invite Players
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={cancelling}
                      onClick={handleCancelMatch}
                    >
                      Cancel Lobby
                    </Button>
                    <Button
                      variant="primary"
                      size="md"
                      disabled={!canStart}
                      loading={starting}
                      onClick={handleStartMatch}
                    >
                      <Play className="h-4 w-4" />
                      Start Match ({joinedPlayers.length}/4)
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={leaving}
                    onClick={handleLeaveOrForfeit}
                  >
                    Leave Lobby
                  </Button>
                )}
              </div>
            </div>

            {match.is_creator && joinedPlayers.length < 2 && (
              <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-xs font-semibold text-amber-800">
                Share code <strong className="font-mono">{match.match_code}</strong> or invite online classmates above — at least <strong>2 players</strong> must join before you can start.
                {invitedPendingCount > 0 && ` (${invitedPendingCount} pending invite waiting for response)`}
              </p>
            )}
          </Card>

          {/* 4-Player Seat Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {seats.map((p, idx) => {
              if (!p) {
                return (
                  <Card
                    key={idx}
                    className="flex flex-col items-center justify-center border-dashed border-sky-200 bg-white/70 p-6 text-center"
                  >
                    <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-sky-200 bg-sky-50 font-mono text-lg font-black text-sky-400">
                      ?
                    </div>
                    <p className="mt-3 text-sm font-bold text-slate-500">Open Seat #{idx + 1}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Invite online player or share {match.match_code}
                    </p>
                  </Card>
                );
              }

              const isJoined = p.invite_status === "joined";
              const isDeclined = p.invite_status === "declined" || p.invite_status === "left";
              const vInfo = voiceByStudentId.get(Number(p.student_id));
              const tInfo = typingByStudentId.get(Number(p.student_id));
              const isSpeaking = Boolean(vInfo?.in_voice && !vInfo?.muted && vInfo?.speaking);

              return (
                <Card
                  key={p.student_id}
                  className={`flex flex-col items-center p-5 text-center transition-all ${
                    isSpeaking
                      ? "border-emerald-400 bg-gradient-to-b from-emerald-50 to-white ring-2 ring-emerald-300"
                      : isJoined
                      ? "border-emerald-300 bg-gradient-to-b from-emerald-50/50 to-white ring-1 ring-emerald-200"
                      : isDeclined
                      ? "border-rose-200 bg-rose-50/30 opacity-75"
                      : "border-amber-200 bg-amber-50/30"
                  }`}
                >
                  <div className="relative">
                    <div
                      className={`flex h-16 w-16 items-center justify-center rounded-full text-xl font-black text-white shadow-md ${
                        p.is_creator
                          ? "bg-gradient-to-br from-sky-500 to-blue-600"
                          : isJoined
                          ? "bg-gradient-to-br from-emerald-500 to-teal-600"
                          : "bg-gradient-to-br from-slate-400 to-slate-500"
                      }`}
                    >
                      {p.name?.charAt(0)?.toUpperCase()}
                    </div>
                    {p.is_online && (
                      <span
                        title="Online now"
                        className="absolute bottom-0 right-0 h-4 w-4 rounded-full border-2 border-white bg-emerald-500"
                      />
                    )}
                  </div>

                  <p className="mt-3 w-full truncate text-sm font-extrabold text-slate-900">
                    {p.name}
                    {p.is_me ? " (You)" : ""}
                  </p>

                  <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                    {p.is_creator && <Badge variant="info">Host</Badge>}
                    {isJoined ? (
                      <Badge variant="success">Ready</Badge>
                    ) : p.invite_status === "invited" ? (
                      <Badge variant="warning">Invited...</Badge>
                    ) : (
                      <Badge variant="danger">{p.invite_status}</Badge>
                    )}
                    {vInfo?.in_voice && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                          vInfo.muted
                            ? "border-rose-200 bg-rose-50 text-rose-700"
                            : "border-emerald-200 bg-emerald-50 text-emerald-800"
                        }`}
                      >
                        {vInfo.muted ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                        {vInfo.muted ? "Muted" : isSpeaking ? "Speaking" : "Mic On"}
                      </span>
                    )}
                    {tInfo && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                        <span>Typing</span>
                        <TypingDotsSymbol className="text-sky-600" />
                      </span>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Medal Reward Reference Strip (adapts dynamically for 2, 3, or 4 players) */}
          <Card className="border-sky-100 bg-white/90 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                Podium Rewards ({Math.max(2, joinedPlayers.length)} Players — First to Solve All Wins)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <MedalBadge medal="gold" showRank />
                {joinedPlayers.length >= 3 && <MedalBadge medal="silver" showRank />}
                {joinedPlayers.length >= 4 && <MedalBadge medal="bronze" showRank />}
                <MedalBadge medal="lost" showRank />
              </div>
            </div>
          </Card>
        </div>

        {/* Invite More Players Modal for Host */}
        <Modal
          open={inviteModalOpen}
          onClose={() => setInviteModalOpen(false)}
          title="Invite Online Classmates"
          subtitle={`Room ${match.match_code} • Up to 4 players total`}
          maxWidth="max-w-lg"
        >
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={peerSearch}
                onChange={(e) => setPeerSearch(e.target.value)}
                placeholder="Search online classmates..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
              {onlinePeers.map((peer) => {
                const part = match.participants.find((x) => x.student_id === peer.id);
                const statusLabel = part?.invite_status;
                return (
                  <div key={peer.id} className="flex items-center justify-between gap-2 p-3 text-xs">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          peer.is_online ? "bg-emerald-500" : "bg-slate-300"
                        }`}
                      />
                      <span className="truncate font-bold text-slate-900">{peer.name}</span>
                      {peer.is_online && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          Online
                        </span>
                      )}
                    </div>
                    {statusLabel === "joined" ? (
                      <Badge variant="success">Joined</Badge>
                    ) : statusLabel === "invited" ? (
                      <Badge variant="warning">Pending</Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant="primary"
                        loading={sendingInviteId === peer.id}
                        onClick={() => handleInviteSinglePeer(peer.id)}
                      >
                        Invite
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // PHASE 3: PODIUM RESULTS VIEW (When completed or when finisher toggles podium vs review)
  const showPodiumView =
    (match.status === "completed" || Boolean(myParticipant?.all_solved_at)) && !reviewProblemsMode;

  if (showPodiumView) {
    const finishersSorted = [...match.participants].filter((p) =>
      ["joined", "left"].includes(p.invite_status)
    );
    const totalQ = activeQuestions.length || 1;
    const isStillRacing = match.status === "in_progress";

    return (
      <div className="portal-canvas min-h-screen px-3 py-6 sm:px-6 lg:px-8">
        <ConfettiBurst trigger={showConfetti} />
        <div className="mx-auto max-w-4xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/student/friendly-match"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-xs font-bold text-sky-800 shadow-2xs hover:bg-sky-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Friendly Match Arena
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <FriendlyMatchVoiceControls {...voiceToolbarProps} />
              {renderChatButton()}
              {isStillRacing && (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">
                  <Sparkles className="h-3.5 w-3.5 animate-spin" />
                  Waiting for remaining players to finish ({formatCountdown(remainingSec)} left)
                </span>
              )}
              {autoLeaveSec === null && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setReviewProblemsMode(true)}
                >
                  Review Match Problems
                </Button>
              )}
            </div>
          </div>

          {renderCommsOverlays()}

          {/* Auto-exit banner once all players finish solving */}
          {autoLeaveSec !== null && (
            <Card className="border-emerald-200 bg-gradient-to-r from-emerald-50 via-sky-50 to-indigo-50 p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-emerald-900">
                    All players finished solving! Leaving room in{" "}
                    <span className="font-mono text-base text-sky-700">{autoLeaveSec}s</span>...
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Everyone is automatically returning to the Friendly Match Arena.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => {
                    try {
                      leaveVoiceRef.current?.();
                    } catch {
                      // ignore
                    }
                    navigate("/student/friendly-match", { replace: true });
                  }}
                >
                  Leave Room Now
                </Button>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/80 ring-1 ring-emerald-200/70">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-all duration-1000"
                  style={{ width: `${Math.min(100, Math.round((autoLeaveSec / 6) * 100))}%` }}
                />
              </div>
            </Card>
          )}

          {/* Celebration Card */}
          <Card className="hero-mesh overflow-hidden border-sky-200 p-5 text-center sm:p-8">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-500 text-white shadow-md shadow-amber-400/30">
              <Trophy className="h-7 w-7" />
            </div>
            <div className="flex justify-center">
              {myParticipant?.medal && <MedalBadge medal={myParticipant.medal} showRank />}
            </div>
            <h1 className="mt-3 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
              {match.title} — Podium Results
            </h1>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Room {match.match_code} • {totalQ} {totalQ === 1 ? "Problem" : "Problems"} ({match.question_mode.toUpperCase()})
            </p>
          </Card>

          {/* 4-Player Standings & Podium Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {finishersSorted.map((p, idx) => {
              const medalKey = p.medal || (p.finish_rank ? getMedalMeta(p.finish_rank === 1 ? "gold" : p.finish_rank === 2 ? "silver" : p.finish_rank === 3 ? "bronze" : "lost").key : null);
              const meta = medalKey ? getMedalMeta(medalKey) : null;
              return (
                <Card
                  key={p.student_id}
                  className={`p-5 transition-all ${
                    meta
                      ? meta.cardClass
                      : "border-sky-200 bg-white"
                  } ${p.is_me ? "ring-2 ring-sky-400" : ""}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white font-mono text-lg font-black text-slate-900 shadow-xs ring-1 ring-black/5">
                        #{p.finish_rank || idx + 1}
                      </div>
                      <div className="min-w-0">
                        <Link
                          to={`/student/leaderboard/${p.student_id}`}
                          className="block truncate text-base font-extrabold text-slate-900 hover:text-sky-700"
                        >
                          {p.name}
                          {p.is_me && " (You)"}
                        </Link>
                        <p className="font-mono text-xs text-slate-600">
                          {p.solved_count}/{totalQ} Solved • {formatElapsed(p.elapsed_seconds)}
                        </p>
                      </div>
                    </div>

                    {medalKey ? (
                      <MedalBadge medal={medalKey} showRank />
                    ) : (
                      <Badge variant="warning">Racing...</Badge>
                    )}
                  </div>

                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/80 ring-1 ring-black/5">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all"
                      style={{ width: `${Math.round((p.solved_count / totalQ) * 100)}%` }}
                    />
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Singaari Match Recap */}
          {(matchRecap.loading || matchRecap.data) && (
            <Card className="border-indigo-200 bg-gradient-to-br from-indigo-50/60 via-white to-sky-50/60 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-600" />
                  <h2 className="text-sm font-extrabold text-indigo-950">
                    Singaari Match Recap
                  </h2>
                </div>
                <Link
                  to="/student/singaari"
                  className="text-xs font-bold text-indigo-700 hover:text-indigo-900"
                >
                  Open Singaari Buddy
                </Link>
              </div>
              {matchRecap.loading ? (
                <p className="mt-2 text-xs text-slate-600">
                  Singaari is preparing your post-match practice recap...
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  <p className="text-xs leading-relaxed text-slate-700">
                    {sanitizeSingaariText(matchRecap.data?.summary_line || "")}
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(matchRecap.data?.players || []).map((pl) => (
                      <div
                        key={pl.student_id}
                        className="rounded-xl border border-indigo-100 bg-white/90 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-slate-900">{pl.name}</span>
                          <span className="font-mono text-[11px] font-bold text-slate-600">
                            {pl.solved_count}/{pl.total_questions} solved
                          </span>
                        </div>
                        {pl.missed_topics?.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {pl.missed_topics.map((t) => (
                              <span
                                key={t}
                                className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                          {sanitizeSingaariText(pl.suggestion || "")}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    );
  }

  // PHASE 2: LIVE MATCH IDE (IN-PROGRESS OR POST-MATCH PROBLEM REVIEW)
  const isReviewMode = reviewProblemsMode;
  const totalQ = activeQuestions.length || 1;
  const cachedAns = currentQuestion
    ? answerByQidRef.current[currentQuestion.id] || {}
    : {};

  return (
    <div className="portal-canvas flex min-h-screen flex-col">
      <ConfettiBurst trigger={showConfetti} />
      {renderCommsOverlays()}

      {/* Top Competitive Arena Header */}
      <header className="border-b border-sky-200/80 bg-white/95 px-3 py-2.5 shadow-2xs backdrop-blur-md sm:px-5 lg:sticky lg:top-0 lg:z-30">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Exit/Back + Title + Live Timer */}
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {isReviewMode ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setReviewProblemsMode(false)}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Podium
              </Button>
            ) : (
              <Link
                to="/student/friendly-match"
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-sky-200 bg-sky-50/70 px-2.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Arena
              </Link>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Swords className="h-4 w-4 shrink-0 text-sky-600" />
                <h1 className="max-w-[200px] truncate text-sm font-black text-slate-900 sm:max-w-xs">
                  {match.title}
                </h1>
                <span className="hidden rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600 sm:inline">
                  {match.match_code}
                </span>
              </div>
            </div>

            {!isReviewMode && (
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-xs font-extrabold ${
                  remainingSec <= 120
                    ? "border-rose-300 bg-rose-50 text-rose-700"
                    : "border-sky-200 bg-sky-50 text-sky-900"
                }`}
              >
                <AlarmClock className="h-3.5 w-3.5" />
                {formatCountdown(remainingSec)}
              </span>
            )}
          </div>

          {/* Center/Right: Live 4-Player Race Scoreboard + Mic/Chat + Typing Profiles */}
          <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto sm:gap-2">
            {joinedPlayers.map((p) => {
              const pct = Math.round((p.solved_count / totalQ) * 100);
              const tInfo = typingByStudentId.get(Number(p.student_id));
              const vInfo = voiceByStudentId.get(Number(p.student_id));
              const isSpeaking = Boolean(vInfo?.in_voice && !vInfo?.muted && vInfo?.speaking);
              return (
                <div
                  key={p.student_id}
                  className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] transition-all ${
                    isSpeaking
                      ? "border-emerald-400 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-200"
                      : tInfo
                      ? "border-sky-400 bg-sky-50 text-sky-950 ring-1 ring-sky-200"
                      : p.is_me
                      ? "border-sky-400 bg-sky-50/90 font-bold text-sky-950"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  {/* Profile Initial Avatar Badge with Live Online Dot */}
                  <div className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-[9px] font-black text-white">
                    {p.name?.charAt(0)?.toUpperCase()}
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-white ${
                        p.is_online ? "bg-emerald-500" : "bg-slate-300"
                      }`}
                    />
                  </div>
                  <span className="max-w-[74px] truncate font-bold">
                    {p.name.split(" ")[0]}
                    {p.is_me ? " (You)" : ""}
                  </span>
                  {tInfo && (
                    <span
                      title={`${p.name} is ${tInfo.scope === "code" ? "coding" : "typing"}...`}
                      className="inline-flex items-center gap-0.5 rounded-md bg-sky-100 px-1 py-0.5 text-[9px] font-extrabold text-sky-700"
                    >
                      <TypingDotsSymbol className="text-sky-600" />
                    </span>
                  )}
                  {vInfo?.in_voice && (
                    vInfo.muted ? (
                      <MicOff className="h-3 w-3 shrink-0 text-rose-500" />
                    ) : (
                      <Mic
                        className={`h-3 w-3 shrink-0 ${
                          isSpeaking ? "animate-pulse text-emerald-600" : "text-emerald-600"
                        }`}
                      />
                    )
                  )}
                  <span className="font-mono text-[10px] font-extrabold text-slate-900">
                    {p.solved_count}/{totalQ}
                  </span>
                  <div className="hidden h-1.5 w-10 overflow-hidden rounded-full bg-slate-200 sm:block">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {p.medal && <MedalBadge medal={p.medal} compact />}
                </div>
              );
            })}

            {/* Mic Voice Controls + Chat Toggle */}
            <FriendlyMatchVoiceControls {...voiceToolbarProps} />
            {renderChatButton()}

            {!isReviewMode && match.status === "in_progress" && (
              <button
                type="button"
                disabled={leaving}
                onClick={handleLeaveOrForfeit}
                className="inline-flex h-8 items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
              >
                <Flag className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Forfeit</span>
              </button>
            )}
          </div>
        </div>

          {/* Question Selector Bar */}
          <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 pt-2 sm:flex-wrap sm:overflow-visible">
          {activeQuestions.map((q, idx) => {
            const isSel = idx === activeQuestionIdx;
            const isSolved = myParticipant?.solved_question_ids?.includes(q.id);
            const cachedSolved = answerByQidRef.current[q.id]?.overall_status === "Accepted";
            const done = isSolved || cachedSolved;
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setActiveQuestionIdx(idx)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-all ${
                  isSel
                    ? "border-sky-600 bg-sky-600 text-white shadow-sm"
                    : done
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "border-slate-200 bg-white text-slate-700 hover:border-sky-300"
                }`}
              >
                {done ? (
                  <CheckCircle2 className={`h-3.5 w-3.5 ${isSel ? "text-emerald-200" : "text-emerald-600"}`} />
                ) : q.question_type === "sql" ? (
                  <Database className={`h-3.5 w-3.5 ${isSel ? "text-sky-100" : "text-indigo-600"}`} />
                ) : (
                  <Code2 className={`h-3.5 w-3.5 ${isSel ? "text-sky-100" : "text-sky-600"}`} />
                )}
                <span>Q{idx + 1}</span>
                <span className="max-w-[120px] truncate font-semibold opacity-90 sm:max-w-[160px]">
                  {q.payload?.title || q.prompt}
                </span>
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold ${
                    isSel ? "bg-white/20 text-white" : difficultyDotClass(q.difficulty)
                  }`}
                >
                  {q.difficulty}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Question IDE Surface */}
      <main className="w-full min-w-0 flex-1 px-2 py-2 sm:px-5 sm:py-3">
        {!currentQuestion ? (
          <Card className="p-8 text-center text-xs text-slate-500">
            No questions loaded in this match.
          </Card>
        ) : currentQuestion.question_type === "sql" ? (
          <SqlExamWorkspace
            key={`fm-${match.id}-q-${currentQuestion.id}`}
            question={currentQuestion}
            answer={cachedAns}
            showAnswerEnabled={isReviewMode}
            practiceMode={true}
            onAnswerChange={(nextAns) =>
              handleQuestionAnswerChange(currentQuestion.id, nextAns)
            }
            onSubmissionComplete={(result) =>
              handleQuestionSubmissionComplete(currentQuestion.id, result)
            }
          />
        ) : (
          <CodingExamWorkspace
            key={`fm-${match.id}-q-${currentQuestion.id}`}
            question={currentQuestion}
            answer={cachedAns}
            showAnswerEnabled={isReviewMode}
            practiceMode={true}
            onAnswerChange={(nextAns) =>
              handleQuestionAnswerChange(currentQuestion.id, nextAns)
            }
            onSubmissionComplete={(result) =>
              handleQuestionSubmissionComplete(currentQuestion.id, result)
            }
          />
        )}
      </main>
    </div>
  );
}
