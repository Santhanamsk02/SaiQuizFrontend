import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Award,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Crown,
  Database,
  Flame,
  Hash,
  History,
  Layers,
  Minus,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import PortalLayout from "../../components/layout/PortalLayout";
import {
  FriendlyMatchTrophyShelf,
  MedalBadge,
  QuestionModeBadge,
  TierBadge,
} from "../../components/friendly/FriendlyMatchBadges";
import { Badge, Button, Card, Spinner } from "../../components/ui/Common";
import { useToast } from "../../components/ui/ToastContext";
import { useAuth } from "../../context/AuthContext";
import { friendlyMatchApi } from "../../services/api";
import { formatDateTime } from "../../utils/formatters";

const DIFFICULTIES = [
  { key: "Easy", activeCls: "border-emerald-400 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-200" },
  { key: "Medium", activeCls: "border-amber-400 bg-amber-50 text-amber-900 ring-2 ring-amber-200" },
  { key: "Hard", activeCls: "border-rose-400 bg-rose-50 text-rose-800 ring-2 ring-rose-200" },
];

const QUESTION_MODES = [
  {
    key: "coding",
    title: "Coding Only",
    subtitle: "Java algorithm & DSA challenges",
    icon: Code2,
    activeBorder: "border-sky-500 bg-sky-50/70 ring-2 ring-sky-200",
    iconBg: "bg-sky-100 text-sky-700",
  },
  {
    key: "sql",
    title: "SQL Only",
    subtitle: "PostgreSQL multi-table queries",
    icon: Database,
    activeBorder: "border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-200",
    iconBg: "bg-indigo-100 text-indigo-700",
  },
  {
    key: "both",
    title: "Coding + SQL",
    subtitle: "Hybrid Coding & SQL multi-round duel",
    icon: Layers,
    activeBorder: "border-purple-500 bg-purple-50/70 ring-2 ring-purple-200",
    iconBg: "bg-purple-100 text-purple-700",
  },
];

function TopicSelectorSection({
  title,
  accentClass,
  topics,
  selectedTopics,
  onToggleTopic,
  onClearAll,
  questionPool,
  questionType,
  selectedDifficulties,
}) {
  const [topicSearch, setTopicSearch] = useState("");
  const diffSet = new Set(selectedDifficulties);

  const countByTopic = useMemo(() => {
    const map = new Map();
    questionPool.forEach((q) => {
      if (q.question_type !== questionType) return;
      if (!diffSet.has(q.difficulty)) return;
      map.set(q.topic, (map.get(q.topic) || 0) + 1);
    });
    return map;
  }, [questionPool, questionType, selectedDifficulties]);

  const filteredTopics = useMemo(() => {
    const term = topicSearch.trim().toLowerCase();
    return topics.filter((t) => !term || t.topic.toLowerCase().includes(term));
  }, [topics, topicSearch]);

  return (
    <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`text-xs font-extrabold uppercase tracking-wider ${accentClass}`}>
          {title} ({selectedTopics.length === 0 ? "All Selected" : `${selectedTopics.length} Selected`})
        </span>
        {selectedTopics.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] font-bold text-sky-700 hover:underline"
          >
            Select All Topics
          </button>
        )}
      </div>

      {topics.length > 6 && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={topicSearch}
            onChange={(e) => setTopicSearch(e.target.value)}
            placeholder={`Filter ${title.toLowerCase()}...`}
            className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
          />
        </div>
      )}

      {filteredTopics.length === 0 ? (
        <p className="py-2 text-xs text-slate-500">No topics available for this track yet.</p>
      ) : (
        <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto pr-1">
          <button
            type="button"
            onClick={onClearAll}
            className={`rounded-xl border px-2.5 py-1 text-xs font-bold transition-all ${
              selectedTopics.length === 0
                ? "border-sky-500 bg-sky-600 text-white shadow-2xs"
                : "border-slate-200 bg-white text-slate-600 hover:border-sky-300"
            }`}
          >
            All Topics
          </button>
          {filteredTopics.map((t) => {
            const isSelected = selectedTopics.includes(t.topic);
            const matchingCount = countByTopic.get(t.topic) || 0;
            return (
              <button
                key={t.topic}
                type="button"
                disabled={matchingCount === 0 && !isSelected}
                onClick={() => onToggleTopic(t.topic)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-semibold transition-all disabled:opacity-40 ${
                  isSelected
                    ? "border-sky-500 bg-sky-100 text-sky-900 ring-1 ring-sky-300"
                    : "border-slate-200 bg-white text-slate-700 hover:border-sky-300"
                }`}
              >
                <span>{t.topic}</span>
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                  {matchingCount}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function StudentFriendlyMatchHubPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToast } = useToast();

  const [activeTab, setActiveTab] = useState("create"); // "create" | "active" | "history" | "leaderboard"
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState(null);
  const [players, setPlayers] = useState([]);
  const [presence, setPresence] = useState({ online_count: 0, pending_invites: [], active_matches: [] });
  const [historyData, setHistoryData] = useState(null);

  // Join by room code
  const [joinCode, setJoinCode] = useState("");
  const [joiningByCode, setJoiningByCode] = useState(false);

  // Create Match Form State
  const [matchTitle, setMatchTitle] = useState("Friendly Arena Duel");
  const [questionMode, setQuestionMode] = useState("coding"); // "coding" | "sql" | "both"
  const [selectedDifficulties, setSelectedDifficulties] = useState(["Easy", "Medium"]);
  const [codingTopics, setCodingTopics] = useState([]);
  const [sqlTopics, setSqlTopics] = useState([]);
  const [codingCount, setCodingCount] = useState(2);
  const [sqlCount, setSqlCount] = useState(1);
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [invitedIds, setInvitedIds] = useState([]);

  // Online Players filter
  const [playerSearch, setPlayerSearch] = useState("");
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [creatingMatch, setCreatingMatch] = useState(false);
  const [refreshingPlayers, setRefreshingPlayers] = useState(false);

  // History filter
  const [historyMedalFilter, setHistoryMedalFilter] = useState("all");

  const loadAll = useCallback(async () => {
    try {
      const [metaRes, playersRes, presRes] = await Promise.all([
        friendlyMatchApi.meta(),
        friendlyMatchApi.listOnlinePlayers(),
        friendlyMatchApi.presence(),
      ]);
      setMeta(metaRes);
      setPlayers(playersRes || []);
      setPresence(presRes || { online_count: 0, pending_invites: [], active_matches: [] });
    } catch (err) {
      addToast(err.message || "Failed to load Friendly Match arena.", "error");
    } finally {
      setLoading(false);
    }
    // Load match history & leaderboard asynchronously after arena unlocks
    friendlyMatchApi
      .history()
      .then((histRes) => setHistoryData(histRes))
      .catch(() => {});
  }, [addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Refresh live online players & pending invites every 8s while on the Hub
  const refreshLiveStatus = useCallback(async () => {
    try {
      const [playersRes, presRes] = await Promise.all([
        friendlyMatchApi.listOnlinePlayers({ search: playerSearch, onlineOnly }),
        friendlyMatchApi.presence(),
      ]);
      setPlayers(playersRes || []);
      setPresence(presRes || { online_count: 0, pending_invites: [], active_matches: [] });
    } catch {
      // Ignore quiet poll glitches
    }
  }, [playerSearch, onlineOnly]);

  useEffect(() => {
    const t = setInterval(refreshLiveStatus, 8000);
    return () => clearInterval(t);
  }, [refreshLiveStatus]);

  useEffect(() => {
    refreshLiveStatus();
  }, [refreshLiveStatus]);

  // Compute live available question counts matching current configurator selection
  const { matchingCodingPoolCount, matchingSqlPoolCount } = useMemo(() => {
    const pool = meta?.question_pool || [];
    const diffSet = new Set(selectedDifficulties);
    const cSet = new Set(codingTopics);
    const sSet = new Set(sqlTopics);

    let cCount = 0;
    let sCount = 0;
    pool.forEach((q) => {
      if (!diffSet.has(q.difficulty)) return;
      if (q.question_type === "coding") {
        if (cSet.size === 0 || cSet.has(q.topic)) cCount += 1;
      } else if (q.question_type === "sql") {
        if (sSet.size === 0 || sSet.has(q.topic)) sCount += 1;
      }
    });
    return { matchingCodingPoolCount: cCount, matchingSqlPoolCount: sCount };
  }, [meta, selectedDifficulties, codingTopics, sqlTopics]);

  // Clamp question steppers cleanly when filters shrink available pool
  useEffect(() => {
    if (questionMode === "coding" || questionMode === "both") {
      if (matchingCodingPoolCount === 0) {
        setCodingCount(0);
      } else if (codingCount === 0 || codingCount > matchingCodingPoolCount) {
        setCodingCount(Math.min(2, matchingCodingPoolCount));
      }
    }
    if (questionMode === "sql" || questionMode === "both") {
      if (matchingSqlPoolCount === 0) {
        setSqlCount(0);
      } else if (sqlCount === 0 || sqlCount > matchingSqlPoolCount) {
        setSqlCount(Math.min(questionMode === "both" ? 1 : 2, matchingSqlPoolCount));
      }
    }
  }, [questionMode, matchingCodingPoolCount, matchingSqlPoolCount, codingCount, sqlCount]);

  const toggleDifficulty = (diff) => {
    setSelectedDifficulties((prev) => {
      if (prev.includes(diff)) {
        if (prev.length === 1) return prev; // Keep at least 1 difficulty
        return prev.filter((d) => d !== diff);
      }
      return [...prev, diff];
    });
  };

  const toggleTopic = (setter, topic) => {
    setter((prev) =>
      prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]
    );
  };

  const toggleInvitePlayer = (studentId) => {
    setInvitedIds((prev) => {
      if (prev.includes(studentId)) return prev.filter((id) => id !== studentId);
      if (prev.length >= 3) {
        addToast("Maximum 4 players per match (You + up to 3 invited players).", "warning");
        return prev;
      }
      return [...prev, studentId];
    });
  };

  const effectiveCodingCount = questionMode === "sql" ? 0 : codingCount;
  const effectiveSqlCount = questionMode === "coding" ? 0 : sqlCount;
  const totalSelectedQuestions = effectiveCodingCount + effectiveSqlCount;

  const canCreateMatch =
    totalSelectedQuestions >= 1 &&
    totalSelectedQuestions <= 12 &&
    (questionMode !== "coding" || effectiveCodingCount >= 1) &&
    (questionMode !== "sql" || effectiveSqlCount >= 1) &&
    (questionMode !== "both" || (effectiveCodingCount >= 1 && effectiveSqlCount >= 1));

  const handleCreateMatch = async () => {
    if (!canCreateMatch) {
      addToast("Please make sure at least 1 matching question is selected.", "warning");
      return;
    }
    setCreatingMatch(true);
    try {
      const created = await friendlyMatchApi.createMatch({
        title: matchTitle.trim() || "Friendly Arena Duel",
        question_mode: questionMode,
        difficulties: selectedDifficulties,
        coding_topics: codingTopics,
        sql_topics: sqlTopics,
        coding_count: effectiveCodingCount,
        sql_count: effectiveSqlCount,
        duration_minutes: durationMinutes,
        invited_student_ids: invitedIds,
      });
      addToast(
        invitedIds.length > 0
          ? `Lobby ${created.match_code} created & ${invitedIds.length} invite(s) sent!`
          : `Open Lobby ${created.match_code} created! Share the code or invite online players.`,
        "success"
      );
      navigate(`/student/friendly-match/${created.id}`);
    } catch (err) {
      addToast(err.message || "Failed to create Friendly Match.", "error");
    } finally {
      setCreatingMatch(false);
    }
  };

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setJoiningByCode(true);
    try {
      const joined = await friendlyMatchApi.joinByCode(joinCode.trim());
      addToast(`Entered room ${joined.match_code}!`, "success");
      navigate(`/student/friendly-match/${joined.id}`);
    } catch (err) {
      addToast(err.message || "Invalid or unavailable room code.", "error");
    } finally {
      setJoiningByCode(false);
    }
  };

  const handleRespondInvite = async (matchId, action) => {
    try {
      await friendlyMatchApi.respondInvite(matchId, action);
      if (action === "accept") {
        addToast("Joined Friendly Match lobby!", "success");
        navigate(`/student/friendly-match/${matchId}`);
      } else {
        addToast("Invite declined.", "info");
        refreshLiveStatus();
      }
    } catch (err) {
      addToast(err.message || "Could not respond to invite.", "error");
    }
  };

  const selectedInvitedPlayers = useMemo(() => {
    const byId = new Map(players.map((p) => [p.id, p]));
    return invitedIds.map((id) => byId.get(id)).filter(Boolean);
  }, [players, invitedIds]);

  const onlineNowCount = useMemo(
    () => players.filter((p) => p.is_online).length,
    [players]
  );

  const activeAlertsCount =
    (presence.pending_invites?.length || 0) + (presence.active_matches?.length || 0);

  const filteredHistoryMatches = useMemo(() => {
    const list = historyData?.matches || [];
    if (historyMedalFilter === "all") return list;
    return list.filter((m) => (m.my_medal || "lost") === historyMedalFilter);
  }, [historyData, historyMedalFilter]);

  const summaryStats = historyData?.summary || meta?.my_summary || {};

  return (
    <PortalLayout
      title="Friendly Match Arena"
      subtitle="Challenge up to 4 online classmates in live Coding & SQL races — 1st Gold, 2nd Silver, 3rd Bronze, 4th Lost."
      actions={
        <form onSubmit={handleJoinByCode} className="flex w-full items-center gap-1.5 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:flex-initial">
            <Hash className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sky-500" />
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Code: FM-4K2P"
              aria-label="Enter room code"
              className="h-9 w-full rounded-xl border border-sky-200 bg-white pl-7 pr-2.5 font-mono text-xs font-bold uppercase text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:text-slate-400 focus:border-sky-500 focus:outline-none sm:w-40"
            />
          </div>
          <Button type="submit" variant="secondary" size="sm" loading={joiningByCode} className="shrink-0">
            Join Room
          </Button>
        </form>
      }
    >
      {loading ? (
        <Card className="p-12">
          <Spinner label="Loading Friendly Match Arena..." />
        </Card>
      ) : (
        <div className="space-y-5">
          {/* Hero: Trophy Cabinet & 4-Player VS Arena Stage */}
          <Card className="hero-mesh overflow-hidden border-sky-200/90 p-4 sm:p-6">
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.25fr_1fr] xl:items-center">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                    {onlineNowCount} Online Peers
                  </span>
                  <span className="text-xs font-medium text-slate-600">
                    Everyone solves at their pace — <strong>fastest wins Gold!</strong>
                  </span>
                </div>

                <FriendlyMatchTrophyShelf stats={summaryStats} />

                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[10px] font-bold text-slate-500">
                  <span className="rounded-md border border-sky-200/70 bg-white/80 px-2 py-0.5">
                    2P: 1st Gold • 2nd Lost
                  </span>
                  <span className="rounded-md border border-sky-200/70 bg-white/80 px-2 py-0.5">
                    3P: Gold • Silver • Lost
                  </span>
                  <span className="rounded-md border border-sky-200/70 bg-white/80 px-2 py-0.5">
                    4P: Gold • Silver • Bronze • Lost
                  </span>
                </div>
              </div>

              {/* Dynamic 4-Player Squad VS Preview */}
              <div className="rounded-2xl border border-sky-200/80 bg-white/90 p-4 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-sky-800">
                    <Swords className="h-3.5 w-3.5 text-sky-600" />
                    4-Player Match Stage Preview
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    <QuestionModeBadge mode={questionMode} />
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                      {totalSelectedQuestions} Qs • {durationMinutes}m
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {/* Seat 1: Host (You) */}
                  <div className="flex flex-col items-center rounded-xl border border-sky-300 bg-gradient-to-b from-sky-50 to-white p-2.5 text-center shadow-2xs">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-blue-600 text-sm font-black text-white shadow-sm ring-2 ring-sky-200">
                      {user?.name?.charAt(0)?.toUpperCase() || "Y"}
                    </div>
                    <p className="mt-1.5 w-full truncate text-[11px] font-extrabold text-slate-900">
                      {user?.name || "You"}
                    </p>
                    <span className="mt-0.5 rounded bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-sky-800">
                      Host
                    </span>
                  </div>

                  {/* Seats 2 - 4 */}
                  {[0, 1, 2].map((slotIdx) => {
                    const opp = selectedInvitedPlayers[slotIdx];
                    return opp ? (
                      <div
                        key={opp.id}
                        className="relative flex flex-col items-center rounded-xl border border-indigo-200 bg-gradient-to-b from-indigo-50/70 to-white p-2.5 text-center shadow-2xs"
                      >
                        <button
                          type="button"
                          onClick={() => toggleInvitePlayer(opp.id)}
                          aria-label={`Remove ${opp.name}`}
                          className="absolute right-1 top-1 rounded-full bg-white p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <X className="h-3 w-3" />
                        </button>
                        <div className="relative flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-sm font-black text-white shadow-sm">
                          {opp.name?.charAt(0)?.toUpperCase()}
                          {opp.is_online && (
                            <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
                          )}
                        </div>
                        <p className="mt-1.5 w-full truncate text-[11px] font-extrabold text-slate-900">
                          {opp.name}
                        </p>
                        <span className="mt-0.5 text-[9px] font-bold text-indigo-700">
                          Invite Ready
                        </span>
                      </div>
                    ) : (
                      <div
                        key={slotIdx}
                        className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-2.5 text-center"
                      >
                        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-dashed border-slate-300 bg-white font-mono text-sm font-bold text-slate-400">
                          ?
                        </div>
                        <p className="mt-1.5 text-[11px] font-bold text-slate-400">
                          Seat #{slotIdx + 2}
                        </p>
                        <span className="text-[9px] font-medium text-slate-400">
                          Invite or Code
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </Card>

          {/* Navigation Tabs */}
          <div className="grid grid-cols-2 gap-2 border-b border-sky-100 pb-2.5 sm:flex sm:flex-wrap sm:items-center">
            {[
              { id: "create", label: "Create Arena", icon: Swords },
              {
                id: "active",
                label: "Active & Invites",
                icon: Users,
                badge: activeAlertsCount,
              },
              { id: "history", label: "Match History", icon: History },
              { id: "leaderboard", label: "Leaderboard", icon: Trophy },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition-all sm:justify-start sm:px-4 sm:text-sm ${
                    isActive
                      ? "bg-gradient-to-r from-sky-600 to-blue-600 text-white shadow-sm"
                      : "border border-sky-100 bg-white text-slate-600 hover:border-sky-300 hover:text-sky-900"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                  {tab.badge > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
                        isActive ? "bg-white/25 text-white" : "bg-rose-500 text-white"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* TAB 1: CREATE MATCH ARENA */}
          {activeTab === "create" && (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.35fr_1fr] xl:items-start">
              {/* LEFT: Match Rules, Mode, Topics, Difficulties, Question Counts */}
              <Card className="space-y-5 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-100 pb-3">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
                      Configure Match Rules
                    </h2>
                    <p className="text-xs text-slate-500">
                      Pick question track (Coding, SQL, or Both), topics, difficulty, and count.
                    </p>
                  </div>
                  <Badge variant="info">
                    <Sparkles className="mr-1 inline h-3 w-3" />
                    Up to 4 Players
                  </Badge>
                </div>

                {/* Room Name */}
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Arena Match Name
                  </label>
                  <input
                    type="text"
                    value={matchTitle}
                    onChange={(e) => setMatchTitle(e.target.value)}
                    placeholder="e.g. DSA + SQL Lightning Showdown"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                {/* Question Track Selector (Coding / SQL / Both) */}
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Question Type
                  </label>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {QUESTION_MODES.map((m) => {
                      const Icon = m.icon;
                      const isSel = questionMode === m.key;
                      const countText =
                        m.key === "coding"
                          ? `${meta?.coding_total || 0} available`
                          : m.key === "sql"
                          ? `${meta?.sql_total || 0} available`
                          : `${(meta?.coding_total || 0) + (meta?.sql_total || 0)} hybrid pool`;
                      return (
                        <button
                          key={m.key}
                          type="button"
                          onClick={() => setQuestionMode(m.key)}
                          className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition-all ${
                            isSel
                              ? m.activeBorder
                              : "border-slate-200 bg-white hover:border-sky-300"
                          }`}
                        >
                          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${m.iconBg}`}>
                            <Icon className="h-4.5 w-4.5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-slate-900">{m.title}</p>
                            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">
                              {m.subtitle}
                            </p>
                            <p className="mt-1 font-mono text-[10px] font-bold text-slate-600">
                              {countText}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Difficulty Selection */}
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Question Difficulties (Select one or more)
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {DIFFICULTIES.map((d) => {
                      const active = selectedDifficulties.includes(d.key);
                      return (
                        <button
                          key={d.key}
                          type="button"
                          onClick={() => toggleDifficulty(d.key)}
                          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-extrabold transition-all ${
                            active
                              ? d.activeCls
                              : "border-slate-200 bg-white text-slate-500 hover:border-slate-300"
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              d.key === "Easy"
                                ? "bg-emerald-500"
                                : d.key === "Hard"
                                ? "bg-rose-500"
                                : "bg-amber-500"
                            }`}
                          />
                          {d.key}
                          {active && <Check className="h-3.5 w-3.5" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Topic Selectors for Coding / SQL / Both */}
                {(questionMode === "coding" || questionMode === "both") && (
                  <TopicSelectorSection
                    title="Coding Topics"
                    accentClass="text-sky-800"
                    topics={meta?.coding_topics || []}
                    selectedTopics={codingTopics}
                    onToggleTopic={(t) => toggleTopic(setCodingTopics, t)}
                    onClearAll={() => setCodingTopics([])}
                    questionPool={meta?.question_pool || []}
                    questionType="coding"
                    selectedDifficulties={selectedDifficulties}
                  />
                )}

                {(questionMode === "sql" || questionMode === "both") && (
                  <TopicSelectorSection
                    title="SQL Topics"
                    accentClass="text-indigo-800"
                    topics={meta?.sql_topics || []}
                    selectedTopics={sqlTopics}
                    onToggleTopic={(t) => toggleTopic(setSqlTopics, t)}
                    onClearAll={() => setSqlTopics([])}
                    questionPool={meta?.question_pool || []}
                    questionType="sql"
                    selectedDifficulties={selectedDifficulties}
                  />
                )}

                {/* Question Count Steppers & Match Timer */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(questionMode === "coding" || questionMode === "both") && (
                    <div className="rounded-2xl border border-sky-200/80 bg-sky-50/40 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-sky-900">Coding Questions</span>
                        <span className="font-mono text-[10px] font-bold text-sky-700">
                          {matchingCodingPoolCount} match filters
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={codingCount <= (questionMode === "both" ? 1 : 1)}
                          onClick={() => setCodingCount((c) => Math.max(1, c - 1))}
                          aria-label="Decrease coding questions"
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-200 bg-white text-slate-700 hover:bg-sky-100 disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="font-mono text-2xl font-black text-slate-900">
                          {codingCount}
                        </span>
                        <button
                          type="button"
                          disabled={
                            codingCount >= matchingCodingPoolCount ||
                            totalSelectedQuestions >= 12
                          }
                          onClick={() =>
                            setCodingCount((c) => Math.min(matchingCodingPoolCount, c + 1))
                          }
                          aria-label="Increase coding questions"
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-200 bg-white text-slate-700 hover:bg-sky-100 disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {(questionMode === "sql" || questionMode === "both") && (
                    <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-indigo-900">SQL Questions</span>
                        <span className="font-mono text-[10px] font-bold text-indigo-700">
                          {matchingSqlPoolCount} match filters
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={sqlCount <= 1}
                          onClick={() => setSqlCount((c) => Math.max(1, c - 1))}
                          aria-label="Decrease SQL questions"
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-white text-slate-700 hover:bg-indigo-100 disabled:opacity-40"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="font-mono text-2xl font-black text-slate-900">
                          {sqlCount}
                        </span>
                        <button
                          type="button"
                          disabled={
                            sqlCount >= matchingSqlPoolCount ||
                            totalSelectedQuestions >= 12
                          }
                          onClick={() =>
                            setSqlCount((c) => Math.min(matchingSqlPoolCount, c + 1))
                          }
                          aria-label="Increase SQL questions"
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-200 bg-white text-slate-700 hover:bg-indigo-100 disabled:opacity-40"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Duration Presets */}
                  <div
                    className={`rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 ${
                      questionMode === "both" ? "sm:col-span-2" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-800">Match Duration</span>
                      <span className="font-mono text-xs font-bold text-sky-700">
                        {durationMinutes} min
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {[15, 25, 40, 60].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setDurationMinutes(mins)}
                          className={`flex-1 rounded-xl border px-2.5 py-1.5 font-mono text-xs font-bold transition-all ${
                            durationMinutes === mins
                              ? "border-sky-500 bg-sky-600 text-white shadow-2xs"
                              : "border-slate-200 bg-white text-slate-700 hover:border-sky-300"
                          }`}
                        >
                          {mins}m
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </Card>

              {/* RIGHT: Online Players Invitation Picker */}
              <Card className="flex flex-col overflow-hidden xl:sticky xl:top-20">
                <div className="border-b border-sky-100 bg-gradient-to-r from-sky-50/85 via-white to-indigo-50/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                        <UserPlus className="h-4 w-4 text-sky-600" />
                        Invite Online Players
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Select up to 3 opponents ({invitedIds.length}/3 selected).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        setRefreshingPlayers(true);
                        await refreshLiveStatus();
                        setRefreshingPlayers(false);
                      }}
                      title="Refresh online players"
                      className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-sky-800 hover:bg-sky-50"
                    >
                      <RefreshCw className={`h-3 w-3 ${refreshingPlayers ? "animate-spin" : ""}`} />
                      Refresh
                    </button>
                  </div>

                  {/* Filter Search + Online-Only Switch */}
                  <div className="mt-3 flex items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={playerSearch}
                        onChange={(e) => setPlayerSearch(e.target.value)}
                        placeholder="Search students..."
                        className="w-full rounded-xl border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setOnlineOnly((v) => !v)}
                      className={`shrink-0 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                        onlineOnly
                          ? "border-emerald-400 bg-emerald-50 text-emerald-800"
                          : "border-slate-200 bg-white text-slate-600 hover:border-sky-300"
                      }`}
                    >
                      Online Only
                    </button>
                  </div>
                </div>

                {/* Players List */}
                <div className="max-h-[380px] divide-y divide-slate-100 overflow-y-auto">
                  {players.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      {onlineOnly
                        ? "No classmates are currently pulsing online right now. Toggle 'Online Only' off to see all students or share your Room Code!"
                        : "No other students registered yet."}
                    </div>
                  ) : (
                    players.map((peer) => {
                      const isInvited = invitedIds.includes(peer.id);
                      return (
                        <div
                          key={peer.id}
                          className={`flex items-center justify-between gap-2.5 px-4 py-2.5 transition-colors ${
                            isInvited ? "bg-sky-50/80" : "hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-xs font-extrabold text-white">
                              {peer.name?.charAt(0)?.toUpperCase()}
                              <span
                                title={peer.is_online ? "Online now" : "Offline"}
                                className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${
                                  peer.is_online ? "bg-emerald-500" : "bg-slate-300"
                                }`}
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <Link
                                  to={`/student/leaderboard/${peer.id}`}
                                  className="truncate text-xs font-extrabold text-slate-900 hover:text-sky-700"
                                >
                                  {peer.name}
                                </Link>
                                {peer.is_online && (
                                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                                    Online
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[10px] text-slate-500">
                                <span>🥇 {peer.gold_count}</span>
                                <span>🥈 {peer.silver_count}</span>
                                <span>🥉 {peer.bronze_count}</span>
                                <span>• {peer.total_solved} solved</span>
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleInvitePlayer(peer.id)}
                            className={`shrink-0 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-all ${
                              isInvited
                                ? "border-sky-500 bg-sky-600 text-white shadow-2xs"
                                : "border-sky-200 bg-white text-sky-800 hover:bg-sky-50"
                            }`}
                          >
                            {isInvited ? "Selected ✓" : "+ Invite"}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Launch Match Footer */}
                <div className="border-t border-sky-100 bg-sky-50/50 p-4">
                  {!canCreateMatch && (
                    <p className="mb-2 text-center text-[11px] font-semibold text-rose-600">
                      Adjust topics, difficulties, or counts so at least 1 valid question can be drawn.
                    </p>
                  )}
                  <Button
                    variant="primary"
                    size="md"
                    disabled={!canCreateMatch}
                    loading={creatingMatch}
                    onClick={handleCreateMatch}
                    className="w-full justify-center"
                  >
                    <Swords className="h-4 w-4" />
                    {invitedIds.length > 0
                      ? `Create Lobby & Invite ${invitedIds.length} Player${invitedIds.length > 1 ? "s" : ""}`
                      : "Create Open Lobby & Get Code"}
                  </Button>
                </div>
              </Card>
            </div>
          )}

          {/* TAB 2: ACTIVE MATCHES & INCOMING INVITES */}
          {activeTab === "active" && (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Card className="p-4 sm:p-5">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <Sparkles className="h-4 w-4 text-sky-600" />
                  Incoming Match Invitations ({presence.pending_invites?.length || 0})
                </h3>
                {(presence.pending_invites || []).length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slate-500">
                    No pending friendly match invitations right now.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {presence.pending_invites.map((inv) => (
                      <div
                        key={inv.match_id}
                        className="rounded-2xl border border-sky-200 bg-gradient-to-r from-sky-50/70 to-white p-4 shadow-2xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-extrabold text-slate-900">{inv.title}</p>
                            <p className="text-xs text-slate-500">
                              Hosted by <strong className="text-slate-800">{inv.creator_name}</strong> • Code{" "}
                              <span className="font-mono font-bold text-sky-700">{inv.match_code}</span>
                            </p>
                          </div>
                          <QuestionModeBadge mode={inv.question_mode} />
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <Badge variant="info">{inv.total_questions} Questions</Badge>
                          <Badge variant="neutral">{inv.duration_minutes}m</Badge>
                          <Badge variant="success">
                            {inv.joined_count}/{inv.max_players} Players
                          </Badge>
                        </div>

                        <div className="mt-3 flex items-center gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleRespondInvite(inv.match_id, "decline")}
                          >
                            Decline
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleRespondInvite(inv.match_id, "accept")}
                          >
                            <Play className="h-3.5 w-3.5" />
                            Accept &amp; Join
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card className="p-4 sm:p-5">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <Swords className="h-4 w-4 text-indigo-600" />
                  Your Active Rooms ({presence.active_matches?.length || 0})
                </h3>
                {(presence.active_matches || []).length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center text-xs text-slate-500">
                    No active lobbies or in-progress matches.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {presence.active_matches.map((m) => (
                      <div
                        key={m.match_id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-white p-4 shadow-2xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm font-extrabold text-slate-900">
                              {m.title}
                            </p>
                            <Badge variant={m.status === "in_progress" ? "success" : "warning"}>
                              {m.status === "in_progress" ? "Live Race" : "Waiting Lobby"}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Code <span className="font-mono font-bold">{m.match_code}</span> •{" "}
                            {m.joined_count}/{m.max_players} Players • {m.total_questions} Qs
                          </p>
                        </div>
                        <Link to={`/student/friendly-match/${m.match_id}`}>
                          <Button variant="primary" size="sm">
                            Enter Arena →
                          </Button>
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          )}

          {/* TAB 3: WINNING & MATCH HISTORY */}
          {activeTab === "history" && (
            <Card className="p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-sky-100 pb-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Friendly Match &amp; Medal History
                  </h2>
                  <p className="text-xs text-slate-500">
                    Full podium history across all completed friendly coding &amp; SQL races.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: "all", label: "All Matches" },
                    { id: "gold", label: "Gold" },
                    { id: "silver", label: "Silver" },
                    { id: "bronze", label: "Bronze" },
                    { id: "lost", label: "Lost" },
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setHistoryMedalFilter(f.id)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                        historyMedalFilter === f.id
                          ? "bg-sky-600 text-white shadow-2xs"
                          : "border border-slate-200 bg-white text-slate-600 hover:border-sky-300"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredHistoryMatches.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center text-xs text-slate-500">
                  No completed friendly matches recorded under this filter yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredHistoryMatches.map((m) => (
                    <div
                      key={m.match_id}
                      className="rounded-2xl border border-sky-100 bg-white p-4 shadow-2xs transition-colors hover:border-sky-300"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <MedalBadge medal={m.my_medal} showRank />
                            <h3 className="text-sm font-extrabold text-slate-900">{m.title}</h3>
                            <QuestionModeBadge mode={m.question_mode} />
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                            <span className="font-mono font-bold text-slate-700">{m.match_code}</span>
                            <span>•</span>
                            <span>
                              Solved {m.my_solved_count}/{m.total_questions}
                            </span>
                            <span>•</span>
                            <span>{m.player_count} Players</span>
                            {m.ended_at && (
                              <>
                                <span>•</span>
                                <span>{formatDateTime(m.ended_at)}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <Link to={`/student/friendly-match/${m.match_id}`}>
                          <Button variant="secondary" size="sm">
                            View Podium
                          </Button>
                        </Link>
                      </div>

                      {/* Podium Chips for all Players in Match */}
                      <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4">
                        {m.participants.map((p) => (
                          <div
                            key={p.student_id}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                              p.is_me
                                ? "border-sky-300 bg-sky-50/70 font-bold"
                                : "border-slate-100 bg-slate-50/70"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <MedalBadge medal={p.medal} compact />
                              <Link
                                to={`/student/leaderboard/${p.student_id}`}
                                className="truncate font-semibold text-slate-900 hover:text-sky-700"
                              >
                                {p.name}
                                {p.is_me ? " (You)" : ""}
                              </Link>
                            </div>
                            <span className="shrink-0 font-mono text-[10px] font-bold text-slate-600">
                              {p.solved_count}/{p.total_questions}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* TAB 4: FRIENDLY ARENA LEADERBOARD */}
          {activeTab === "leaderboard" && (
            <Card className="overflow-hidden">
              <div className="border-b border-sky-100 bg-sky-50/60 p-4 sm:p-5">
                <h2 className="text-base font-extrabold text-slate-900">
                  Friendly Arena Standings
                </h2>
                <p className="text-xs text-slate-500">
                  Ranked by Arena Points (Gold = 100 pts, Silver = 60 pts, Bronze = 30 pts, Match = 5 pts).
                </p>
              </div>
              {/* Desktop / Tablet Arena Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Player</th>
                      <th className="px-4 py-3">Tier</th>
                      <th className="px-4 py-3">Gold</th>
                      <th className="px-4 py-3">Silver</th>
                      <th className="px-4 py-3">Bronze</th>
                      <th className="px-4 py-3">Lost</th>
                      <th className="px-4 py-3">Streak</th>
                      <th className="px-4 py-3 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(historyData?.leaderboard || []).map((row) => (
                      <tr
                        key={row.student_id}
                        className={row.is_current_user ? "bg-sky-50/60" : "hover:bg-slate-50/70"}
                      >
                        <td className="px-4 py-3 font-mono font-extrabold text-slate-800">
                          #{row.rank}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                row.is_online ? "bg-emerald-500" : "bg-slate-300"
                              }`}
                            />
                            <Link
                              to={`/student/leaderboard/${row.student_id}`}
                              className="font-bold text-slate-900 hover:text-sky-700"
                            >
                              {row.name}
                              {row.is_current_user && " (You)"}
                            </Link>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <TierBadge tier={row.tier_label} />
                        </td>
                        <td className="px-4 py-3 font-mono font-extrabold text-amber-700">
                          🥇 {row.gold_count}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-slate-700">
                          🥈 {row.silver_count}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold text-orange-700">
                          🥉 {row.bronze_count}
                        </td>
                        <td className="px-4 py-3 font-mono text-rose-600">{row.loss_count}</td>
                        <td className="px-4 py-3 font-mono font-bold text-amber-600">
                          {row.win_streak > 0 ? `🔥 ${row.win_streak}` : "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-extrabold text-sky-800">
                          {row.rating_points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Arena Leaderboard Cards */}
              <div className="divide-y divide-sky-100 md:hidden">
                {(historyData?.leaderboard || []).map((row) => (
                  <div
                    key={row.student_id}
                    className={`space-y-2.5 p-4 ${row.is_current_user ? "bg-sky-50/70" : "bg-white"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 font-mono text-xs font-extrabold text-sky-800">
                          #{row.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                row.is_online ? "bg-emerald-500" : "bg-slate-300"
                              }`}
                            />
                            <Link
                              to={`/student/leaderboard/${row.student_id}`}
                              className="truncate text-sm font-extrabold text-slate-900 hover:text-sky-700"
                            >
                              {row.name}
                              {row.is_current_user && " (You)"}
                            </Link>
                          </div>
                          <div className="mt-1">
                            <TierBadge tier={row.tier_label} />
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-xl border border-sky-200 bg-white px-2.5 py-1 font-mono text-xs font-extrabold text-sky-800">
                        {row.rating_points} pts
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5 text-center font-mono text-[11px] font-bold">
                      <div className="rounded-lg border border-amber-200 bg-amber-50/60 py-1 text-amber-800">
                        🥇 {row.gold_count}
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 py-1 text-slate-700">
                        🥈 {row.silver_count}
                      </div>
                      <div className="rounded-lg border border-orange-200 bg-orange-50/60 py-1 text-orange-800">
                        🥉 {row.bronze_count}
                      </div>
                      <div className="rounded-lg border border-rose-200 bg-rose-50/60 py-1 text-rose-700">
                        ✕ {row.loss_count}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </PortalLayout>
  );
}
