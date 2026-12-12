import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { friendlyMatchApi } from "../services/api";

const ICE_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

function mergeMessages(prev, incoming) {
  const map = new Map();
  prev.forEach((m) => map.set(m.id, m));
  incoming.forEach((m) => map.set(m.id, m));
  return Array.from(map.values()).sort((a, b) => a.id - b.id);
}

/**
 * Live communications hook for Friendly Match rooms:
 * - WebSocket chat + REST persistence/fallback
 * - Live chat & code typing presence
 * - Live problem-solved / podium announcements to all participants
 * - Multi-peer WebRTC microphone voice chat + speaking level indicator
 */
export function useFriendlyMatchComms({
  matchId,
  myStudentId,
  enabled = true,
  onAnnouncement = null,
  onMatchCompleted = null,
  onVoiceError = null,
}) {
  const [wsConnected, setWsConnected] = useState(false);
  const [messages, setMessages] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [voiceStates, setVoiceStates] = useState([]);
  const [latestAnnouncement, setLatestAnnouncement] = useState(null);

  // Voice state for current player
  const [inVoice, setInVoice] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [remoteAudioStreams, setRemoteAudioStreams] = useState([]);

  const wsRef = useRef(null);
  const initialHydratedRef = useRef(false);
  const seenMsgIdsRef = useRef(new Set());
  const typingExpireTimersRef = useRef({ chat: null, code: null });
  const localLastTypingSentRef = useRef({ chat: 0, code: 0 });
  const announcementClearRef = useRef(null);

  const onMatchCompletedRef = useRef(onMatchCompleted);
  useEffect(() => {
    onMatchCompletedRef.current = onMatchCompleted;
  }, [onMatchCompleted]);

  // WebRTC state refs
  const localStreamRef = useRef(null);
  const peersRef = useRef(new Map()); // targetStudentId -> RTCPeerConnection
  const remoteStreamsMapRef = useRef(new Map()); // studentId -> { student_id, stream }
  const audioCtxRef = useRef(null);
  const speakingTimerRef = useRef(null);
  const inVoiceRef = useRef(false);
  const micMutedRef = useRef(false);
  const speakingRef = useRef(false);
  const voiceStatesRef = useRef([]);

  useEffect(() => {
    inVoiceRef.current = inVoice;
  }, [inVoice]);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    voiceStatesRef.current = voiceStates;
  }, [voiceStates]);

  const sendWsPayload = useCallback((payload) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }, []);

  const surfaceAnnouncementIfNew = useCallback(
    (msg) => {
      if (!msg || seenMsgIdsRef.current.has(msg.id)) return;
      seenMsgIdsRef.current.add(msg.id);
      if (msg.message_type === "problem_solved" || msg.message_type === "podium") {
        setLatestAnnouncement(msg);
        if (announcementClearRef.current) clearTimeout(announcementClearRef.current);
        announcementClearRef.current = setTimeout(() => {
          setLatestAnnouncement(null);
        }, 6500);
        onAnnouncement?.(msg);
      }
    },
    [onAnnouncement]
  );

  // Clean up one RTCPeerConnection
  const closePeerConnection = useCallback((peerId) => {
    const pc = peersRef.current.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {}
      peersRef.current.delete(peerId);
    }
    if (remoteStreamsMapRef.current.has(peerId)) {
      remoteStreamsMapRef.current.delete(peerId);
      setRemoteAudioStreams(Array.from(remoteStreamsMapRef.current.values()));
    }
  }, []);

  // Build / retrieve RTCPeerConnection for a peer in voice
  const ensurePeerConnection = useCallback(
    (targetStudentId) => {
      const existing = peersRef.current.get(targetStudentId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(ICE_CONFIG);
      peersRef.current.set(targetStudentId, pc);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current);
        });
      }

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendWsPayload({
            type: "webrtc_signal",
            target_student_id: targetStudentId,
            signal_type: "ice",
            payload: ev.candidate,
          });
        }
      };

      pc.ontrack = (ev) => {
        const stream = ev.streams?.[0];
        if (!stream) return;
        remoteStreamsMapRef.current.set(targetStudentId, {
          student_id: targetStudentId,
          stream,
        });
        setRemoteAudioStreams(Array.from(remoteStreamsMapRef.current.values()));
      };

      pc.onconnectionstatechange = () => {
        if (["failed", "closed"].includes(pc.connectionState)) {
          closePeerConnection(targetStudentId);
        }
      };

      return pc;
    },
    [closePeerConnection, sendWsPayload]
  );

  // Synchronize peer connections whenever room voice_states updates
  const reconcileVoicePeers = useCallback(
    async (statesList) => {
      const activeIds = new Set(
        (statesList || [])
          .filter((v) => v.in_voice && Number(v.student_id) !== Number(myStudentId))
          .map((v) => Number(v.student_id))
      );

      // Tear down connections for peers who left voice
      Array.from(peersRef.current.keys()).forEach((pid) => {
        if (!activeIds.has(pid)) closePeerConnection(pid);
      });

      if (!inVoiceRef.current || !localStreamRef.current) return;

      // Initiate offers deterministically where myStudentId < peerId
      for (const peerId of activeIds) {
        if (Number(myStudentId) < peerId && !peersRef.current.has(peerId)) {
          try {
            const pc = ensurePeerConnection(peerId);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            sendWsPayload({
              type: "webrtc_signal",
              target_student_id: peerId,
              signal_type: "offer",
              payload: offer,
            });
          } catch {
            // ignore transient negotiation glitch
          }
        }
      }
    },
    [myStudentId, closePeerConnection, ensurePeerConnection, sendWsPayload]
  );

  const handleIncomingWebRtcSignal = useCallback(
    async (msg) => {
      if (!inVoiceRef.current || !localStreamRef.current) return;
      const fromId = Number(msg.from_student_id);
      if (!fromId || fromId === Number(myStudentId)) return;

      try {
        const pc = ensurePeerConnection(fromId);
        if (msg.signal_type === "offer") {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendWsPayload({
            type: "webrtc_signal",
            target_student_id: fromId,
            signal_type: "answer",
            payload: answer,
          });
        } else if (msg.signal_type === "answer") {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.payload));
        } else if (msg.signal_type === "ice" && msg.payload) {
          await pc.addIceCandidate(new RTCIceCandidate(msg.payload));
        }
      } catch {
        // ignore stale ICE / glare
      }
    },
    [myStudentId, ensurePeerConnection, sendWsPayload]
  );

  // Stop local mic & close all peer audio streams
  const leaveVoice = useCallback(() => {
    setInVoice(false);
    setSpeaking(false);
    speakingRef.current = false;
    if (speakingTimerRef.current) {
      clearInterval(speakingTimerRef.current);
      speakingTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch {}
      audioCtxRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      localStreamRef.current = null;
    }
    Array.from(peersRef.current.keys()).forEach((pid) => closePeerConnection(pid));
    sendWsPayload({ type: "voice_state", in_voice: false, muted: true, speaking: false });
  }, [closePeerConnection, sendWsPayload]);

  const joinVoice = useCallback(async () => {
    if (inVoiceRef.current) return;
    if (!navigator?.mediaDevices?.getUserMedia) {
      onVoiceError?.("Microphone access requires a supported browser over HTTPS or localhost.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      localStreamRef.current = stream;
      setMicMuted(false);
      micMutedRef.current = false;
      setInVoice(true);
      inVoiceRef.current = true;

      // Setup voice activity monitor for animated speaking ring
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          speakingTimerRef.current = setInterval(() => {
            if (!inVoiceRef.current || micMutedRef.current) {
              if (speakingRef.current) {
                speakingRef.current = false;
                setSpeaking(false);
                sendWsPayload({
                  type: "voice_state",
                  in_voice: true,
                  muted: micMutedRef.current,
                  speaking: false,
                });
              }
              return;
            }
            analyser.getByteFrequencyData(dataArray);
            const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length;
            const isNowSpeaking = avg > 14;
            if (isNowSpeaking !== speakingRef.current) {
              speakingRef.current = isNowSpeaking;
              setSpeaking(isNowSpeaking);
              sendWsPayload({
                type: "voice_state",
                in_voice: true,
                muted: micMutedRef.current,
                speaking: isNowSpeaking,
              });
            }
          }, 220);
        }
      } catch {
        // Speaking meter is optional enhancement
      }

      sendWsPayload({ type: "voice_state", in_voice: true, muted: false, speaking: false });
      reconcileVoicePeers(voiceStatesRef.current);
    } catch (err) {
      const msg =
        err?.name === "NotAllowedError"
          ? "Microphone permission was denied in your browser."
          : err?.name === "NotFoundError"
          ? "No microphone device was detected."
          : err?.message || "Could not start microphone voice chat.";
      onVoiceError?.(msg);
    }
  }, [onVoiceError, reconcileVoicePeers, sendWsPayload]);

  const toggleMute = useCallback(() => {
    if (!inVoiceRef.current || !localStreamRef.current) return;
    const nextMuted = !micMutedRef.current;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
    micMutedRef.current = nextMuted;
    if (nextMuted) {
      setSpeaking(false);
      speakingRef.current = false;
    }
    sendWsPayload({
      type: "voice_state",
      in_voice: true,
      muted: nextMuted,
      speaking: false,
    });
  }, [sendWsPayload]);

  // Connect & maintain room WebSocket
  useEffect(() => {
    if (!enabled || !matchId || !myStudentId) return undefined;

    let disposed = false;
    let reconnectTimer = null;
    let pingTimer = null;

    const connect = () => {
      if (disposed) return;
      const ws = new WebSocket(friendlyMatchApi.getWebSocketUrl(matchId));
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        setWsConnected(true);
        if (inVoiceRef.current) {
          ws.send(
            JSON.stringify({
              type: "voice_state",
              in_voice: true,
              muted: micMutedRef.current,
              speaking: speakingRef.current,
            })
          );
        }
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping" }));
          }
        }, 20000);
      };

      ws.onmessage = (ev) => {
        let data = null;
        try {
          data = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (!data) return;

        if (data.type === "room_snapshot") {
          const initMsgs = data.messages || [];
          initMsgs.forEach((m) => seenMsgIdsRef.current.add(m.id));
          initialHydratedRef.current = true;
          setMessages(initMsgs);
          setTypingUsers(data.typing_users || []);
          setVoiceStates(data.voice_states || []);
          reconcileVoicePeers(data.voice_states || []);
        } else if (data.type === "chat_message" && data.message) {
          seenMsgIdsRef.current.add(data.message.id);
          setMessages((prev) => mergeMessages(prev, [data.message]));
        } else if (data.type === "problem_solved" && data.message) {
          surfaceAnnouncementIfNew(data.message);
          setMessages((prev) => mergeMessages(prev, [data.message]));
        } else if (data.type === "typing_update") {
          setTypingUsers(data.typing_users || []);
        } else if (data.type === "voice_update") {
          setVoiceStates(data.voice_states || []);
          reconcileVoicePeers(data.voice_states || []);
        } else if (data.type === "webrtc_signal") {
          handleIncomingWebRtcSignal(data);
        } else if (data.type === "match_completed") {
          onMatchCompletedRef.current?.(data);
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (pingTimer) clearInterval(pingTimer);
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      setWsConnected(false);
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
        wsRef.current = null;
      }
      leaveVoice();
      if (announcementClearRef.current) clearTimeout(announcementClearRef.current);
      Object.values(typingExpireTimersRef.current).forEach((t) => t && clearTimeout(t));
    };
  }, [
    enabled,
    matchId,
    myStudentId,
    handleIncomingWebRtcSignal,
    leaveVoice,
    reconcileVoicePeers,
    surfaceAnnouncementIfNew,
  ]);

  // Fallback REST polling whenever WebSocket isn't OPEN (or initial seed before WS finishes handshake)
  useEffect(() => {
    if (!enabled || !matchId || !myStudentId) return undefined;
    const pollRest = async () => {
      try {
        const res = await friendlyMatchApi.getChat(matchId);
        const list = res?.messages || [];
        if (!initialHydratedRef.current) {
          list.forEach((m) => seenMsgIdsRef.current.add(m.id));
          initialHydratedRef.current = true;
        } else {
          list.forEach((m) => surfaceAnnouncementIfNew(m));
        }
        setMessages((prev) => mergeMessages(prev, list));
        setTypingUsers(res?.typing_users || []);
        setVoiceStates(res?.voice_states || []);
      } catch {
        // ignore transient errors
      }
    };

    if (!wsConnected) {
      pollRest();
      const timer = setInterval(pollRest, 3000);
      return () => clearInterval(timer);
    }
    return undefined;
  }, [enabled, matchId, myStudentId, wsConnected, surfaceAnnouncementIfNew]);

  const sendChatMessage = useCallback(
    async (text) => {
      const clean = String(text || "").trim();
      if (!clean) return false;
      if (sendWsPayload({ type: "chat_message", content: clean })) {
        return true;
      }
      const created = await friendlyMatchApi.sendChat(matchId, clean);
      seenMsgIdsRef.current.add(created.id);
      setMessages((prev) => mergeMessages(prev, [created]));
      return true;
    },
    [matchId, sendWsPayload]
  );

  const notifyTyping = useCallback(
    (scope = "chat", isTyping = true) => {
      if (!enabled || !matchId) return;
      const now = Date.now();
      const sendSignal = (active) => {
        const sentWs = sendWsPayload({
          type: "typing_state",
          scope,
          is_typing: active,
        });
        if (!sentWs) {
          friendlyMatchApi.setTyping(matchId, scope, active).catch(() => {});
        }
      };

      if (typingExpireTimersRef.current[scope]) {
        clearTimeout(typingExpireTimersRef.current[scope]);
      }

      if (isTyping) {
        if (now - (localLastTypingSentRef.current[scope] || 0) >= 1200) {
          localLastTypingSentRef.current[scope] = now;
          sendSignal(true);
        }
        typingExpireTimersRef.current[scope] = setTimeout(() => {
          localLastTypingSentRef.current[scope] = 0;
          sendSignal(false);
        }, 2600);
      } else {
        localLastTypingSentRef.current[scope] = 0;
        sendSignal(false);
      }
    },
    [enabled, matchId, sendWsPayload]
  );

  const otherTypingUsers = useMemo(
    () => typingUsers.filter((t) => Number(t.student_id) !== Number(myStudentId)),
    [typingUsers, myStudentId]
  );

  const voiceCount = useMemo(
    () => voiceStates.filter((v) => v.in_voice).length,
    [voiceStates]
  );

  return {
    wsConnected,
    messages,
    typingUsers,
    otherTypingUsers,
    voiceStates,
    voiceCount,
    latestAnnouncement,
    dismissAnnouncement: () => setLatestAnnouncement(null),
    sendChatMessage,
    notifyTyping,
    // Mic / Voice controls
    inVoice,
    micMuted,
    deafened,
    speaking,
    remoteAudioStreams,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleDeafen: () => setDeafened((d) => !d),
  };
}
