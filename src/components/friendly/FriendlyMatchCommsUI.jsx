import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Code2,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { MedalBadge } from "./FriendlyMatchBadges";

function AudioStreamElement({ stream, muted }) {
  const audioRef = useRef(null);
  useEffect(() => {
    if (audioRef.current && stream) {
      audioRef.current.srcObject = stream;
    }
  }, [stream]);

  return <audio ref={audioRef} autoPlay playsInline muted={muted} className="hidden" />;
}

export function RemoteVoiceAudioPlayers({ streams = [], deafened = false }) {
  if (!streams.length) return null;
  return (
    <div aria-hidden="true" className="hidden">
      {streams.map((item) => (
        <AudioStreamElement key={item.student_id} stream={item.stream} muted={deafened} />
      ))}
    </div>
  );
}

/**
 * Animated 3-dot typing symbol ("•••") shown alongside player profile avatars.
 */
export function TypingDotsSymbol({ className = "" }) {
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} aria-label="Typing">
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.3s]" />
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current [animation-delay:-0.15s]" />
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-current" />
    </span>
  );
}

/**
 * Compact Voice Mic toolbar for Friendly Match Lobby & Live IDE Header.
 */
export function FriendlyMatchVoiceControls({
  inVoice,
  micMuted,
  deafened,
  speaking,
  voiceCount = 0,
  onJoinVoice,
  onLeaveVoice,
  onToggleMute,
  onToggleDeafen,
}) {
  if (!inVoice) {
    return (
      <button
        type="button"
        onClick={onJoinVoice}
        title="Join live microphone voice chat with your match squad"
        className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/80 px-2.5 text-xs font-bold text-emerald-800 shadow-2xs transition-all hover:bg-emerald-100"
      >
        <Mic className="h-3.5 w-3.5 text-emerald-600" />
        <span>Join Mic</span>
        {voiceCount > 0 && (
          <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white">
            {voiceCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-white p-0.5 shadow-2xs">
      <button
        type="button"
        onClick={onToggleMute}
        title={micMuted ? "Unmute microphone" : "Mute microphone"}
        className={`inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-bold transition-all ${
          micMuted
            ? "bg-rose-50 text-rose-700 hover:bg-rose-100"
            : speaking
            ? "bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-300"
            : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
        }`}
      >
        {micMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        <span className="hidden sm:inline">{micMuted ? "Muted" : speaking ? "Speaking" : "Mic On"}</span>
      </button>

      <button
        type="button"
        onClick={onToggleDeafen}
        aria-label={deafened ? "Unmute match voice audio" : "Mute match voice audio"}
        title={deafened ? "Unmute incoming voice" : "Mute incoming voice"}
        className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
          deafened ? "bg-amber-100 text-amber-800" : "text-slate-600 hover:bg-sky-50"
        }`}
      >
        {deafened ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
      </button>

      <button
        type="button"
        onClick={onLeaveVoice}
        aria-label="Leave microphone voice chat"
        title="Leave voice chat"
        className="flex h-7 w-7 items-center justify-center rounded-lg text-rose-600 transition-colors hover:bg-rose-50"
      >
        <PhoneOff className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/**
 * Floating celebratory live announcement when ANY player finishes a problem or claims a podium medal.
 */
export function FriendlyMatchSolveAnnouncementBanner({ announcement, onDismiss }) {
  if (!announcement) return null;
  const meta = announcement.meta || {};
  const isPodium = announcement.message_type === "podium" && meta.medal;
  const senderName = meta.student_name || announcement.sender_name || "Player";

  return (
    <div className="fixed left-1/2 top-20 z-50 w-[min(460px,calc(100vw-1.5rem))] -translate-x-1/2 animate-fade-in-up">
      <div
        className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-md ${
          isPodium
            ? "border-amber-300 bg-gradient-to-r from-amber-50/95 via-white/95 to-yellow-50/95 ring-2 ring-amber-200/80"
            : "border-emerald-300 bg-gradient-to-r from-emerald-50/95 via-white/95 to-sky-50/95 ring-2 ring-emerald-200/80"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          {/* Friend Profile Avatar with Burst Badge */}
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-sm font-black text-white shadow-sm">
            {senderName.charAt(0).toUpperCase()}
            <span
              className={`absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white ${
                isPodium ? "bg-amber-500" : "bg-emerald-500"
              }`}
            >
              {isPodium ? (
                <Trophy className="h-2.5 w-2.5 text-white" />
              ) : (
                <Zap className="h-2.5 w-2.5 text-white" />
              )}
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-extrabold text-slate-900">{senderName}</span>
              {isPodium ? (
                <MedalBadge medal={meta.medal} showRank compact />
              ) : (
                <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-emerald-800">
                  Solved Q{meta.question_order || 1} ({meta.solved_count || 1}/{meta.total_questions || 1})
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs font-semibold text-slate-600">
              {meta.question_title || announcement.content}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss solve notification"
          className="rounded-lg p-1 text-slate-400 hover:bg-black/5 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

const QUICK_REACTIONS = ["🔥 Good luck!", "⚡ Nice solve!", "💪 Almost done!", "🎉 GG!"];

function formatMessageTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

/**
 * Responsive Slide-Over Squad Chat Drawer with Typing User Profile Avatars, Voice Status, & Live Solve Feed.
 */
export function FriendlyMatchChatDrawer({
  open,
  onClose,
  participants = [],
  myStudentId,
  messages = [],
  otherTypingUsers = [],
  voiceStates = [],
  wsConnected = false,
  onSendMessage,
  onNotifyTyping,
  voiceProps,
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const feedEndRef = useRef(null);

  useEffect(() => {
    if (open) {
      feedEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, messages.length]);

  if (!open) return null;

  const voiceById = new Map(voiceStates.map((v) => [Number(v.student_id), v]));
  const typingById = new Map();
  otherTypingUsers.forEach((t) => {
    const prev = typingById.get(Number(t.student_id));
    if (!prev || t.scope === "chat") typingById.set(Number(t.student_id), t);
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    setSending(true);
    try {
      await onSendMessage(clean);
      setDraft("");
      onNotifyTyping?.("chat", false);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Subtle Backdrop */}
      <div
        className="fixed inset-0 bg-sky-950/20 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Sheet */}
      <aside className="relative z-10 flex h-full w-full flex-col border-l border-sky-200 bg-white shadow-2xl sm:max-w-md">
        {/* Drawer Header */}
        <div className="border-b border-sky-100 bg-gradient-to-r from-sky-50/90 via-white to-indigo-50/60 px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-600 text-white shadow-2xs">
                <MessageSquare className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">Squad Chat &amp; Live Feed</h2>
                <p className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      wsConnected ? "bg-emerald-500" : "bg-amber-400"
                    }`}
                  />
                  {wsConnected ? "Real-time Live Socket" : "Sync Polling Active"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {voiceProps && <FriendlyMatchVoiceControls {...voiceProps} />}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close chat panel"
                className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Squad Profile Avatars Strip showing Voice & Typing Badges */}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {participants
              .filter((p) => p.invite_status === "joined")
              .map((p) => {
                const vState = voiceById.get(Number(p.student_id));
                const tState = typingById.get(Number(p.student_id));
                const isSpeaking = Boolean(vState?.in_voice && !vState?.muted && vState?.speaking);
                return (
                  <div
                    key={p.student_id}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-bold transition-all ${
                      isSpeaking
                        ? "border-emerald-400 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-200"
                        : tState
                        ? "border-sky-400 bg-sky-50 text-sky-900"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-[10px] font-black text-white">
                      {p.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="max-w-[85px] truncate">
                      {p.name.split(" ")[0]}
                      {p.is_me ? " (You)" : ""}
                    </span>
                    {vState?.in_voice && (
                      vState.muted ? (
                        <MicOff className="h-3 w-3 text-rose-500" />
                      ) : (
                        <Mic className={`h-3 w-3 ${isSpeaking ? "animate-pulse text-emerald-600" : "text-emerald-600"}`} />
                      )
                    )}
                    {tState && (
                      <TypingDotsSymbol className="text-sky-600" />
                    )}
                  </div>
                );
              })}
          </div>
        </div>

        {/* Messages & Live Solve Announcements Feed */}
        <div className="flex-1 space-y-2.5 overflow-y-auto bg-slate-50/50 p-4">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center p-6 text-center text-xs text-slate-400">
              <Sparkles className="mb-2 h-8 w-8 text-sky-300" />
              <p className="font-bold text-slate-600">Say hello to your squad!</p>
              <p className="mt-1">
                Chat live, turn on Mic voice chat, and see real-time problem finishes here.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isMe = Number(msg.student_id) === Number(myStudentId);
              if (msg.message_type === "problem_solved" || msg.message_type === "podium") {
                const meta = msg.meta || {};
                const isPodium = msg.message_type === "podium";
                return (
                  <div
                    key={msg.id}
                    className={`rounded-2xl border p-3 text-xs shadow-2xs ${
                      isPodium
                        ? "border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50/70"
                        : "border-emerald-200 bg-gradient-to-r from-emerald-50/80 to-sky-50/60"
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-[11px] font-black text-white">
                        {(msg.sender_name || "P").charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-extrabold text-slate-900">{msg.sender_name}</span>
                          {isPodium && meta.medal ? (
                            <MedalBadge medal={meta.medal} showRank compact />
                          ) : (
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-extrabold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              {meta.solved_count}/{meta.total_questions}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] font-semibold text-slate-700">
                          {msg.content}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2 ${isMe ? "flex-row-reverse" : ""}`}
                >
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-black text-white ${
                      isMe
                        ? "bg-gradient-to-br from-sky-500 to-blue-600"
                        : "bg-gradient-to-br from-indigo-500 to-purple-600"
                    }`}
                  >
                    {(msg.sender_name || "P").charAt(0).toUpperCase()}
                  </div>
                  <div className={`max-w-[78%] space-y-0.5 ${isMe ? "items-end text-right" : ""}`}>
                    <div className="flex items-center gap-1.5 px-1 text-[10px] font-bold text-slate-400">
                      <span>{isMe ? "You" : msg.sender_name}</span>
                      <span>{formatMessageTime(msg.created_at)}</span>
                    </div>
                    <div
                      className={`break-words rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-2xs ${
                        isMe
                          ? "rounded-br-sm bg-gradient-to-r from-sky-600 to-blue-600 font-medium text-white"
                          : "rounded-bl-sm border border-slate-200 bg-white font-medium text-slate-800"
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={feedEndRef} />
        </div>

        {/* Live Typing Profile Strip ("whenever a user types show his profile with typing symbol") */}
        {otherTypingUsers.length > 0 && (
          <div className="border-t border-sky-100 bg-sky-50/75 px-4 py-2">
            <div className="flex flex-wrap items-center gap-2">
              {otherTypingUsers.map((tu) => (
                <div
                  key={`${tu.student_id}-${tu.scope}`}
                  className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-white px-2.5 py-1 text-[11px] shadow-2xs"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-[10px] font-black text-white">
                    {(tu.name || "P").charAt(0).toUpperCase()}
                  </span>
                  <span className="font-bold text-slate-800">{tu.name}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-sky-700">
                    {tu.scope === "code" ? (
                      <>
                        <Code2 className="h-3 w-3" />
                        <span>coding</span>
                      </>
                    ) : (
                      <span>typing</span>
                    )}
                    <TypingDotsSymbol className="text-sky-600" />
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick Reactions + Input Form */}
        <div className="border-t border-sky-100 bg-white p-3">
          <div className="mb-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {QUICK_REACTIONS.map((rx) => (
              <button
                key={rx}
                type="button"
                onClick={() => onSendMessage(rx)}
                className="shrink-0 rounded-full border border-sky-100 bg-sky-50/70 px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-100"
              >
                {rx}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={draft}
              onChange={(e) => {
                const val = e.target.value;
                setDraft(val);
                onNotifyTyping?.("chat", val.trim().length > 0);
              }}
              onBlur={() => onNotifyTyping?.("chat", false)}
              placeholder="Message your match squad..."
              maxLength={900}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label="Send message"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-600 to-blue-600 px-3.5 text-xs font-bold text-white shadow-sm transition-all hover:from-sky-700 hover:to-blue-700 disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
}
