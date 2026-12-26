import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import { useApp } from '../context/AppContext';
import { useSocket } from '../context/SocketContext';
import { api } from '../api';
import { ILiveSession } from '../types';
import { cn } from '../lib/utils';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  ScreenShare,
  ScreenShareOff,
  Hand,
  MessageSquare,
  Users,
  PhoneOff,
  Send,
  ShieldCheck,
  Clock,
  Volume2,
  Wifi,
  Disc,
  LayoutGrid,
  Maximize2,
  X,
  AlertTriangle,
  UserX,
  VolumeX,
  Pin,
  PinOff,
  Lock,
  Smile,
  Search,
} from 'lucide-react';
import { Button, Badge } from '../components/ui';

/* ─── Types ──────────────────────────────────────────────────────────────── */
interface ChatMsg {
  id: string;
  sender: string;
  senderRole?: string;
  text: string;
  time: string;
  isTeacher?: boolean;
  isPrivate?: boolean;
  recipient?: string;
  isQuestion?: boolean;
  upvotes?: number;
}

interface Participant {
  id: string;
  name: string;
  role: string;
  isHost?: boolean;
  isSelf?: boolean;
  micOn: boolean;
  videoOn: boolean;
  screenSharing?: boolean;
  handRaised: boolean;
  handRaisedAt?: number;
  isSpeaking: boolean;
  avatarColor: string;
}

type LayoutMode = 'grid' | 'spotlight' | 'sidebar';
type ActiveTab = 'chat' | 'people' | 'qa' | 'host';

const REACTIONS = ['👍', '👏', '❤️', '💡', '🙋‍♂️', '🎉', '🔥', '🙌'] as const;

/* ─── Helpers ────────────────────────────────────────────────────────────── */
function formatTimer(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

function getInitials(name: string): string {
  if (!name) return 'U';
  return name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/* ─── Sub-Components ──────────────────────────────────────────────────────── */

/** Animated Speaking Avatar with Audio Glow Ring */
const AvatarTile: React.FC<{
  name: string;
  initials: string;
  isSpeaking: boolean;
  color?: string;
  size?: number;
}> = ({ name, initials, isSpeaking, color = '#3B82F6', size = 88 }) => (
  <div style={{ width: size, height: size }} className="relative shrink-0">
    {isSpeaking && (
      <motion.div
        animate={{ scale: [1, 1.15, 1], opacity: [0.85, 0.35, 0.85] }}
        transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }}
        style={{
          borderColor: color,
          boxShadow: `0 0 16px ${color}88`,
        }}
        className="absolute -inset-1.5 rounded-full border-[3px]"
      />
    )}
    <div
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        fontSize: size * 0.36,
      }}
      className="rounded-full flex items-center justify-center font-extrabold text-white tracking-tight shadow-xl"
      title={name}
    >
      {initials}
    </div>
  </div>
);

/** Google Meet-Style Bottom Control Pill Button */
const MeetControlBtn: React.FC<{
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  badge?: number | string;
  label: string;
  children: React.ReactNode;
}> = ({ onClick, active, danger, badge, label, children }) => (
  <div className="flex flex-col items-center gap-1">
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'relative w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center cursor-pointer transition-all duration-150 outline-none shadow-md hover:-translate-y-0.5 hover:shadow-lg border focus-visible:ring-2 focus-visible:ring-blue-400',
        danger
          ? 'bg-[#EA4335] border-[#EA4335] text-white'
          : active
            ? 'bg-[#3C4043] border-[#5F6368] text-[#8AB4F8]'
            : 'bg-[#202124] border-[#3C4043] text-[#E8EAED] hover:bg-[#2E3034]'
      )}
    >
      {children}
      {badge != null && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EA4335] text-white text-[10px] font-extrabold flex items-center justify-center border-2 border-[#202124]">
          {badge}
        </span>
      )}
    </button>
    <span className="hidden sm:inline text-[10px] text-[#9AA0A6] font-semibold whitespace-nowrap select-none">
      {label}
    </span>
  </div>
);

/* ─── Main Google Meet-Grade Live Classroom Page ─────────────────────────── */
export const LiveClassroomPage: React.FC = () => {
  const { currentUser, setCurrentPage, activeLiveSessionId } = useApp();
  const { socket, isConnected: socketConnected } = useSocket();

  /* Session State */
  const [liveSession, setLiveSession] = useState<ILiveSession | null>(null);
  const [secondsAttended, setSecondsAttended] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isRoomLocked, setIsRoomLocked] = useState(false);
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(false);
  const [allowParticipantScreenShare, setAllowParticipantScreenShare] = useState(true);
  const [allowParticipantChat, setAllowParticipantChat] = useState(true);

  /* User Media Controls */
  const [micOn, setMicOn] = useState(true);
  const [videoOn, setVideoOn] = useState(false);
  const [screenShare, setScreenShare] = useState(false);
  const [handRaised, setHandRaised] = useState(false);
  const [userSpeaking, setUserSpeaking] = useState(false);

  /* Streams */
  const userVideoRef = useRef<HTMLVideoElement>(null);
  const screenShareVideoRef = useRef<HTMLVideoElement>(null);
  const userMediaStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);

  /* Layout & Panes */
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('grid');
  const [pinnedParticipantId, setPinnedParticipantId] = useState<string | null>(null);
  const [sidePanelOpen, setSidePanelOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [showReactionsTray, setShowReactionsTray] = useState(false);
  const [showHostSettings, setShowHostSettings] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [searchParticipant, setSearchParticipant] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);

  /* Floating Reactions */
  const [reactionsList, setReactionsList] = useState<{ id: number; emoji: string; left: number }[]>([]);
  const reactionCounter = useRef(0);

  /* Chat Messages & Q&A */
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([
    {
      id: 'sys-1',
      sender: 'EduSphere System',
      senderRole: 'System',
      text: 'Welcome to this live classroom session. Your camera, microphone and screen-sharing controls are available below.',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isTeacher: true,
    },
  ]);
  const [newMsgText, setNewMsgText] = useState('');
  const [chatMode, setChatMode] = useState<'public' | 'qa'>('public');
  const [directRecipient, setDirectRecipient] = useState<string>('Everyone');
  const chatEndRef = useRef<HTMLDivElement>(null);

  /* User Identity */
  const role = currentUser?.activeRole || 'STUDENT';
  const isInstructor = role === 'INSTRUCTOR' || role === 'PLATFORM_ADMIN' || role === 'INSTITUTION_ADMIN';
  const hostName = liveSession?.instructorName || '';
  const currentUserId = currentUser?.id || 'self-user';

  /* Group Participants List (Classroom Roster) — populated dynamically from LiveKit/Socket session join */
  const [participants, setParticipants] = useState<Participant[]>([]);
  const activeSessionId = liveSession?.id || activeLiveSessionId || 'live-1';
  const latestMediaStateRef = useRef({
    micOn: true,
    videoOn: false,
    screenSharing: false,
    handRaised: false,
    isSpeaking: false,
  });
  latestMediaStateRef.current = {
    micOn,
    videoOn,
    screenSharing: screenShare,
    handRaised,
    isSpeaking: userSpeaking,
  };
  const chatOpenRef = useRef(false);
  chatOpenRef.current = sidePanelOpen && activeTab === 'chat';

  /* ── 1. Fetch Session from Backend ── */
  useEffect(() => {
    const sessionId = activeLiveSessionId || 'live-1';
    if (currentUser) {
      api
        .joinLiveSession(sessionId)
        .then(res => {
          if (res?.session) {
            setLiveSession(res.session);
            // Seed roster with the host only when host ≠ current user
            const instructor = res.session.instructorName || res.session.instructorId;
            if (instructor && res.session.instructorId !== currentUser.id) {
              setParticipants([{
                id: res.session.instructorId || 'host',
                name: res.session.instructorName || 'Course Instructor',
                role: 'Faculty Lead (Host)',
                isHost: true,
                micOn: true,
                videoOn: false,
                handRaised: false,
                isSpeaking: false,
                avatarColor: '#1D4ED8',
              }]);
            }
          }
        })
        .catch(() => {});
    } else {
      api
        .getLiveSessions()
        .then(res => {
          const found = res?.sessions?.find((s: ILiveSession) => s.id === sessionId) || res?.sessions?.[0];
          if (found) setLiveSession(found);
        })
        .catch(() => {});
    }
  }, [activeLiveSessionId, currentUser]);

  /* ── 1b. Real-Time Multi-User Socket.IO Classroom Synchronization ── */
  useEffect(() => {
    if (!socket || !socketConnected || !liveSession?.id || !currentUser) return;
    const sessionId = liveSession.id;

    const handleRoster = (payload: { sessionId?: string; participants?: Participant[] }) => {
      if (payload?.sessionId !== sessionId || !Array.isArray(payload.participants)) return;
      const selfRemote = payload.participants.find((p) => p.id === currentUser.id);
      if (selfRemote && !selfRemote.micOn && latestMediaStateRef.current.micOn) {
        setMicOn(false);
      }
      setParticipants(payload.participants.filter((p) => p.id !== currentUser.id));
    };

    const handleSettings = (payload: {
      sessionId?: string;
      locked?: boolean;
      allowScreenShare?: boolean;
      allowChat?: boolean;
    }) => {
      if (payload?.sessionId !== sessionId) return;
      if (typeof payload.locked === 'boolean') setIsRoomLocked(payload.locked);
      if (typeof payload.allowScreenShare === 'boolean') setAllowParticipantScreenShare(payload.allowScreenShare);
      if (typeof payload.allowChat === 'boolean') setAllowParticipantChat(payload.allowChat);
    };

    const handleChat = (msg: ChatMsg & { sessionId?: string; senderId?: string }) => {
      if (msg?.sessionId && msg.sessionId !== sessionId) return;
      setChatMessages((prev) => {
        if (prev.some((existing) => existing.id === msg.id)) return prev;
        return [...prev, msg];
      });
      if (msg.senderId !== currentUser.id && !chatOpenRef.current) {
        setUnreadCount((c) => c + 1);
      }
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    };

    const handleReaction = (payload: { id?: string; sessionId?: string; senderId?: string; emoji?: string }) => {
      if (payload?.sessionId !== sessionId || !payload.emoji) return;
      if (payload.senderId === currentUser.id) return;
      const id = ++reactionCounter.current;
      const left = 20 + Math.random() * 60;
      const emoji = payload.emoji;
      setReactionsList((prev) => [...prev, { id, emoji, left }]);
      setTimeout(() => {
        setReactionsList((prev) => prev.filter((r) => r.id !== id));
      }, 2800);
    };

    const handleForceMute = (payload: { sessionId?: string }) => {
      if (payload?.sessionId !== sessionId) return;
      setMicOn(false);
      toast.info('The session host muted participant microphones.');
    };

    const handleKicked = (payload: { sessionId?: string }) => {
      if (payload?.sessionId !== sessionId) return;
      toast.error('You were removed from this live classroom by the host.');
      setCurrentPage('learner-dashboard');
    };

    const handleClassroomError = (payload: { sessionId?: string; message?: string }) => {
      if (payload?.sessionId && payload.sessionId !== sessionId) return;
      if (payload?.message) toast.error(payload.message);
    };

    socket.on('classroom:roster', handleRoster);
    socket.on('classroom:settings', handleSettings);
    socket.on('classroom:chat', handleChat);
    socket.on('classroom:reaction', handleReaction);
    socket.on('classroom:force-mute', handleForceMute);
    socket.on('classroom:kicked', handleKicked);
    socket.on('classroom:error', handleClassroomError);

    socket.emit('classroom:join', {
      sessionId,
      state: latestMediaStateRef.current,
    });

    return () => {
      socket.emit('classroom:leave', { sessionId });
      socket.off('classroom:roster', handleRoster);
      socket.off('classroom:settings', handleSettings);
      socket.off('classroom:chat', handleChat);
      socket.off('classroom:reaction', handleReaction);
      socket.off('classroom:force-mute', handleForceMute);
      socket.off('classroom:kicked', handleKicked);
      socket.off('classroom:error', handleClassroomError);
    };
  }, [socket, socketConnected, liveSession?.id, currentUser, setCurrentPage]);

  useEffect(() => {
    if (!socket || !socketConnected || !liveSession?.id || !currentUser) return;
    socket.emit('classroom:state-update', {
      sessionId: liveSession.id,
      micOn,
      videoOn,
      screenSharing: screenShare,
      handRaised,
      isSpeaking: userSpeaking,
    });
  }, [socket, socketConnected, liveSession?.id, currentUser, micOn, videoOn, screenShare, handRaised, userSpeaking]);

  /* ── 2. Real Camera Stream Handling ── */
  useEffect(() => {
    let active = true;

    if (videoOn) {
      if (navigator.mediaDevices?.getUserMedia) {
        navigator.mediaDevices
          .getUserMedia({
            video: {
              width: { ideal: 1280 },
              height: { ideal: 720 },
              facingMode: 'user',
            },
            audio: false,
          })
          .then(stream => {
            if (!active) {
              stream.getTracks().forEach(t => t.stop());
              return;
            }
            userMediaStreamRef.current = stream;
            if (userVideoRef.current) {
              userVideoRef.current.srcObject = stream;
              userVideoRef.current.play().catch(() => {});
            }
          })
          .catch((err) => {
            setVideoOn(false);
            const msg = err?.name === 'NotAllowedError'
              ? 'Camera permission was denied. Allow camera access in your browser settings.'
              : err?.name === 'NotFoundError'
                ? 'No camera device was detected on your computer.'
                : 'Unable to start camera stream.';
            toast.error(msg);
          });
      } else {
        setVideoOn(false);
        toast.error('Camera streaming is unavailable in this browser.');
      }
    } else {
      if (userMediaStreamRef.current) {
        userMediaStreamRef.current.getTracks().forEach(track => track.stop());
        userMediaStreamRef.current = null;
      }
      if (userVideoRef.current) {
        userVideoRef.current.srcObject = null;
      }
    }

    return () => {
      active = false;
      if (userMediaStreamRef.current) {
        userMediaStreamRef.current.getTracks().forEach(t => t.stop());
        userMediaStreamRef.current = null;
      }
    };
  }, [videoOn]);

  /* ── 3. Real Audio Speech Detection via Web Audio API ── */
  useEffect(() => {
    let micStream: MediaStream | null = null;

    if (micOn && navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ audio: true, video: false })
        .then(stream => {
          micStream = stream;
          try {
            const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
            if (AudioContextClass) {
              const ctx = new AudioContextClass();
              audioContextRef.current = ctx;
              const analyser = ctx.createAnalyser();
              analyser.fftSize = 256;
              analyserRef.current = analyser;
              const source = ctx.createMediaStreamSource(stream);
              source.connect(analyser);

              const bufferLength = analyser.frequencyBinCount;
              const dataArray = new Uint8Array(bufferLength);

              const checkAudio = () => {
                if (!analyserRef.current) return;
                analyserRef.current.getByteFrequencyData(dataArray);
                let sum = 0;
                for (let i = 0; i < bufferLength; i++) {
                  sum += dataArray[i];
                }
                const average = sum / bufferLength;
                setUserSpeaking(average > 25);
                animFrameRef.current = requestAnimationFrame(checkAudio);
              };
              checkAudio();
            }
          } catch {
            // Audio context not allowed or unsupported
          }
        })
        .catch(() => {
          setUserSpeaking(false);
        });
    } else {
      setUserSpeaking(false);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
    }

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (micStream) micStream.getTracks().forEach(t => t.stop());
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, [micOn]);

  /* ── 4. Real Screen Sharing via getDisplayMedia ── */
  const toggleScreenShare = async () => {
    if (screenShare) {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach(t => t.stop());
        screenStreamRef.current = null;
      }
      setScreenShare(false);
      return;
    }

    if (!allowParticipantScreenShare && !isInstructor) {
      toast.warning('The session instructor has restricted screen sharing permissions.');
      return;
    }

    if (navigator.mediaDevices?.getDisplayMedia) {
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        screenStreamRef.current = stream;
        setScreenShare(true);

        if (screenShareVideoRef.current) {
          screenShareVideoRef.current.srcObject = stream;
          screenShareVideoRef.current.play().catch(() => {});
        }

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            setScreenShare(false);
            screenStreamRef.current = null;
          };
        }
      } catch (err: any) {
        setScreenShare(false);
        if (err?.name !== 'AbortError') {
          toast.error(
            err?.name === 'NotAllowedError'
              ? 'Screen sharing permission was cancelled or denied.'
              : 'Unable to start screen sharing right now.'
          );
        }
      }
    } else {
      toast.error('Screen sharing is not supported by your current browser.');
    }
  };

  /* ── 5. Timers (Attendance & Recording) ── */
  useEffect(() => {
    const timer = setInterval(() => setSecondsAttended(s => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const rTimer = setInterval(() => setRecordingSeconds(s => s + 1), 1000);
    return () => clearInterval(rTimer);
  }, [isRecording]);

  /* ── 6. Keyboard Shortcuts ── */
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'm' || e.key === 'M') setMicOn(p => !p);
      if (e.key === 'v' || e.key === 'V') setVideoOn(p => !p);
      if (e.key === 'c' || e.key === 'C') {
        setSidePanelOpen(p => !p);
        setActiveTab('chat');
        setUnreadCount(0);
      }
      if (e.key === 'p' || e.key === 'P') {
        setSidePanelOpen(p => !p);
        setActiveTab('people');
      }
      if (e.key === 'h' || e.key === 'H') setHandRaised(p => !p);
      if (e.key === 'Escape') {
        setShowLeaveModal(false);
        setShowHostSettings(false);
        setShowReactionsTray(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  /* ── 7. Reactions Trigger ── */
  const fireReaction = (emoji: string) => {
    const id = ++reactionCounter.current;
    const left = 20 + Math.random() * 60;
    setReactionsList(prev => [...prev, { id, emoji, left }]);
    setShowReactionsTray(false);
    if (socket && socketConnected && liveSession?.id) {
      socket.emit('classroom:reaction', { id: String(id), sessionId: liveSession.id, emoji });
    }
    setTimeout(() => {
      setReactionsList(prev => prev.filter(r => r.id !== id));
    }, 2800);
  };

  /* ── 8. Chat Message Sending ── */
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMsgText.trim()) return;

    if (!allowParticipantChat && !isInstructor) {
      toast.warning('The session instructor has temporarily paused public chat.');
      return;
    }

    const recipientTarget = participants.find(
      (p) => p.id === directRecipient || p.name === directRecipient
    );

    const newMsg: ChatMsg = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender: currentUser?.fullName || 'You (Participant)',
      senderRole: role.replace('_', ' '),
      text: newMsgText.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isTeacher: isInstructor,
      isPrivate: directRecipient !== 'Everyone',
      recipient: recipientTarget ? recipientTarget.name : (directRecipient !== 'Everyone' ? directRecipient : undefined),
      isQuestion: chatMode === 'qa',
      upvotes: 0,
    };

    setChatMessages(prev => [...prev, newMsg]);
    if (socket && socketConnected && liveSession?.id) {
      socket.emit('classroom:chat', {
        id: newMsg.id,
        sessionId: liveSession.id,
        text: newMsg.text,
        isQuestion: chatMode === 'qa',
        recipientId: recipientTarget?.id,
        recipientName: recipientTarget?.name,
      });
    }
    setNewMsgText('');
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  /* ── 9. Host Actions ── */
  const handleMuteAll = () => {
    setParticipants(prev => prev.map(p => (p.isHost ? p : { ...p, micOn: false, isSpeaking: false })));
    if (socket && socketConnected && liveSession?.id) {
      socket.emit('classroom:moderate', { sessionId: liveSession.id, action: 'MUTE_ALL' });
    }
  };

  const handleRemoveParticipant = (id: string) => {
    setParticipants(prev => prev.filter(p => p.id !== id));
    if (socket && socketConnected && liveSession?.id) {
      socket.emit('classroom:moderate', {
        sessionId: liveSession.id,
        action: 'REMOVE_PARTICIPANT',
        targetUserId: id,
      });
    }
  };

  const handleLowerHand = (id: string) => {
    setParticipants(prev => prev.map(p => (p.id === id ? { ...p, handRaised: false } : p)));
    if (socket && socketConnected && liveSession?.id) {
      socket.emit('classroom:moderate', {
        sessionId: liveSession.id,
        action: 'LOWER_HAND',
        targetUserId: id,
      });
    }
  };

  const handleToggleLockRoom = () => {
    const next = !isRoomLocked;
    setIsRoomLocked(next);
    if (socket && socketConnected && liveSession?.id) {
      socket.emit('classroom:moderate', {
        sessionId: liveSession.id,
        action: 'LOCK_ROOM',
        value: next,
      });
    }
  };

  const handleToggleParticipantScreenShare = () => {
    const next = !allowParticipantScreenShare;
    setAllowParticipantScreenShare(next);
    if (socket && socketConnected && liveSession?.id) {
      socket.emit('classroom:moderate', {
        sessionId: liveSession.id,
        action: 'SCREENSHARE_POLICY',
        value: next,
      });
    }
  };

  const handleToggleParticipantChat = () => {
    const next = !allowParticipantChat;
    setAllowParticipantChat(next);
    if (socket && socketConnected && liveSession?.id) {
      socket.emit('classroom:moderate', {
        sessionId: liveSession.id,
        action: 'CHAT_POLICY',
        value: next,
      });
    }
  };

  const handleToggleRecording = async () => {
    const next = !isRecording;
    setIsRecording(next);
    if (!next) setRecordingSeconds(0);
    if (liveSession?.id) {
      try {
        await api.toggleRecording(liveSession.id, next ? 'START' : 'STOP');
      } catch {
        /* non-fatal */
      }
    }
  };

  /* All active tiles: Self + Peer participants */
  const selfParticipant: Participant = {
    id: currentUserId,
    name: `${currentUser?.fullName || 'You'} (You)`,
    role: role.replace('_', ' '),
    isSelf: true,
    micOn,
    videoOn,
    screenSharing: screenShare,
    handRaised,
    isSpeaking: userSpeaking,
    avatarColor: isInstructor ? '#1D4ED8' : '#2563EB',
  };

  const allDisplayParticipants = [selfParticipant, ...participants];
  const pinnedParticipant = allDisplayParticipants.find(p => p.id === pinnedParticipantId);
  const handsRaisedQueue = allDisplayParticipants.filter(p => p.handRaised);

  return (
    <div className="h-screen w-screen bg-[#202124] text-[#E8EAED] flex flex-col overflow-hidden relative font-sans">
      {/* ── Floating Emoji Reactions ── */}
      <AnimatePresence>
        {reactionsList.map((r) => (
          <motion.div
            key={r.id}
            initial={{ y: 0, scale: 0.8, opacity: 1 }}
            animate={{ y: -220, scale: 1.4, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 2.6, ease: 'easeOut' }}
            style={{ left: `${r.left}%` }}
            className="absolute bottom-24 text-4xl pointer-events-none z-[9999] select-none"
          >
            {r.emoji}
          </motion.div>
        ))}
      </AnimatePresence>

      {/* ── TOP HEADER (Google Meet Style) ── */}
      <header className="h-14 bg-[#16181D]/95 backdrop-blur-md border-b border-white/10 px-3 sm:px-5 flex items-center justify-between gap-3 shrink-0 z-20">
        {/* Left: Meeting Info */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 bg-[#EA4335] text-white px-2 py-0.5 rounded text-[11px] font-extrabold tracking-wider shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
            LIVE
          </div>

          <div className="min-w-0">
            <div className="text-sm sm:text-base font-bold text-[#E8EAED] truncate">
              {liveSession?.title || 'Live Classroom Session'}
            </div>
            <div className="text-[11px] text-[#9AA0A6] truncate hidden sm:block">
              {liveSession
                ? `${liveSession.courseTitle || 'Enrolled Course'}${hostName ? ` • Hosted by ${hostName}` : ''}`
                : 'Connecting to live session room…'}
            </div>
          </div>
        </div>

        {/* Center: Real-Time Badges */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {isRecording && (
            <div className="flex items-center gap-1.5 bg-[#EA4335]/15 border border-[#EA4335] text-[#F28B82] px-2.5 py-0.5 rounded-full text-xs font-bold">
              <Disc size={13} className="animate-pulse" />
              <span>REC {formatTimer(recordingSeconds)}</span>
            </div>
          )}

          <div className="flex items-center gap-1.5 bg-[#2D2E30] px-2.5 py-1 rounded-full text-xs text-[#8AB4F8] font-semibold">
            <Clock size={13} />
            <span>{formatTimer(secondsAttended)}</span>
          </div>

          <div
            className={cn(
              'hidden md:flex items-center gap-1.5 bg-[#2D2E30] px-2.5 py-1 rounded-full text-xs font-semibold',
              liveSession ? 'text-[#81C995]' : 'text-[#FDD663]'
            )}
            title={liveSession ? 'Live Classroom Room Token Active' : 'Awaiting Live Session Token'}
          >
            <Wifi size={13} />
            <span>{liveSession ? 'Room Active' : 'Connecting'}</span>
          </div>

          {isRoomLocked && (
            <div className="flex items-center gap-1 bg-[#F28B82]/20 text-[#F28B82] px-2 py-0.5 rounded-xl text-[11px] font-bold">
              <Lock size={12} />
              <span>LOCKED</span>
            </div>
          )}
        </div>

        {/* Right: Layout Switcher */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setLayoutMode((m) => (m === 'grid' ? 'spotlight' : 'grid'))}
            className="flex items-center gap-1.5 bg-[#2D2E30] hover:bg-[#3C4043] border border-[#3C4043] text-[#E8EAED] px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
            title={layoutMode === 'grid' ? 'Switch to Spotlight View' : 'Switch to Grid View'}
          >
            {layoutMode === 'grid' ? <Maximize2 size={14} /> : <LayoutGrid size={14} />}
            <span className="hidden sm:inline">{layoutMode === 'grid' ? 'Spotlight' : 'Grid'}</span>
          </button>
        </div>
      </header>

      {/* ── MAIN STAGE & SIDE PANEL ── */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* ── Video Tiles Area ── */}
        <main className="flex-1 p-3 sm:p-4 bg-[#202124] flex flex-col overflow-y-auto relative">
          {/* Active Screen Sharing Stage Banner */}
          {screenShare && (
            <div className="bg-[#8AB4F8]/10 border border-[#8AB4F8]/40 rounded-xl px-4 py-2 mb-3 flex items-center justify-between gap-3 text-[#8AB4F8] text-xs font-bold">
              <div className="flex items-center gap-2">
                <ScreenShare size={16} />
                <span>You are presenting your screen to everyone in the classroom.</span>
              </div>
              <Button variant="danger" size="sm" onClick={toggleScreenShare}>
                Stop Sharing
              </Button>
            </div>
          )}

          {/* SPOTLIGHT OR PRESENTATION MODE */}
          {layoutMode === 'spotlight' || pinnedParticipantId || screenShare ? (
            <div className="flex-1 flex flex-col gap-3.5 min-h-0">
              {/* Main Prominent Stage */}
              <div className="flex-1 bg-black rounded-2xl overflow-hidden border border-[#3C4043] relative flex items-center justify-center min-h-[280px] sm:min-h-[380px] shadow-2xl">
                {screenShare ? (
                  <video
                    ref={screenShareVideoRef}
                    autoPlay
                    playsInline
                    className="w-full h-full object-contain"
                  />
                ) : pinnedParticipant?.isSelf && videoOn ? (
                  <video
                    ref={userVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover -scale-x-100"
                  />
                ) : (
                  <div className="text-center flex flex-col items-center gap-3.5">
                    <AvatarTile
                      name={pinnedParticipant?.name || hostName}
                      initials={getInitials(pinnedParticipant?.name || hostName)}
                      isSpeaking={pinnedParticipant?.isSpeaking ?? true}
                      color={pinnedParticipant?.avatarColor || '#1D4ED8'}
                      size={110}
                    />
                    <div className="text-lg sm:text-xl font-bold text-white">
                      {pinnedParticipant?.name || hostName}
                    </div>
                    {pinnedParticipant?.isHost && (
                      <Badge variant="primary">Stage Host • Faculty Lead</Badge>
                    )}
                  </div>
                )}

                {/* Unpin button */}
                <button
                  type="button"
                  onClick={() => setPinnedParticipantId(null)}
                  className="absolute top-3.5 right-3.5 bg-[#202124]/85 hover:bg-[#202124] border border-[#5F6368] text-[#E8EAED] rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-colors"
                >
                  <PinOff size={13} />
                  <span>Unpin</span>
                </button>

                {/* Stage Info Pill */}
                <div className="absolute bottom-3.5 left-3.5 bg-black/70 backdrop-blur-md px-3 py-1 rounded-md text-xs font-bold text-white flex items-center gap-2">
                  <Volume2 size={14} className="text-[#81C995]" />
                  <span>{pinnedParticipant?.name || hostName}</span>
                </div>
              </div>

              {/* Bottom Filmstrip */}
              <div className="h-28 flex gap-3 overflow-x-auto pb-1 shrink-0">
                {allDisplayParticipants.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => setPinnedParticipantId(p.id)}
                    className={cn(
                      'w-44 h-full bg-[#28292C] rounded-xl flex flex-col items-center justify-center cursor-pointer shrink-0 relative transition-colors',
                      p.id === pinnedParticipantId ? 'border-2 border-[#8AB4F8]' : 'border border-[#3C4043] hover:border-[#5F6368]'
                    )}
                  >
                    <AvatarTile
                      name={p.name}
                      initials={getInitials(p.name)}
                      isSpeaking={p.isSpeaking}
                      color={p.avatarColor}
                      size={44}
                    />
                    <div className="text-[11px] font-bold text-[#E8EAED] mt-1.5 max-w-[90%] truncate">
                      {p.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* DYNAMIC GOOGLE MEET GRID VIEW */
            <div
              className={cn(
                'flex-1 grid gap-3.5 content-center',
                allDisplayParticipants.length === 1
                  ? 'grid-cols-1'
                  : allDisplayParticipants.length === 2
                    ? 'grid-cols-1 md:grid-cols-2'
                    : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              )}
            >
              {allDisplayParticipants.map((p) => {
                const isSelf = p.isSelf;
                return (
                  <div
                    key={p.id}
                    className={cn(
                      'bg-[#28292C] rounded-2xl relative min-h-[220px] sm:min-h-[250px] flex flex-col items-center justify-center overflow-hidden transition-all',
                      p.isSpeaking
                        ? 'border-2 border-[#81C995] shadow-[0_0_18px_rgba(129,201,149,0.25)]'
                        : 'border border-[#3C4043] shadow-lg'
                    )}
                  >
                    {/* Video Stream or Avatar */}
                    {isSelf && videoOn ? (
                      <video
                        ref={userVideoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-full object-cover -scale-x-100 absolute inset-0"
                      />
                    ) : (
                      <div className="text-center flex flex-col items-center gap-2.5">
                        <AvatarTile
                          name={p.name}
                          initials={getInitials(p.name)}
                          isSpeaking={p.isSpeaking}
                          color={p.avatarColor}
                          size={76}
                        />
                        <div>
                          <div className="text-sm font-bold text-[#E8EAED]">
                            {p.name}
                          </div>
                          <div className="text-xs text-[#9AA0A6] mt-0.5">
                            {p.role}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Top Right Pin Button */}
                    <button
                      type="button"
                      onClick={() => setPinnedParticipantId(p.id)}
                      title={`Pin ${p.name}`}
                      className="absolute top-2.5 right-2.5 bg-[#202124]/70 hover:bg-[#202124] border-0 text-[#9AA0A6] hover:text-white rounded-full w-8 h-8 flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Pin size={14} />
                    </button>

                    {/* Top Left Hand Raised Indicator */}
                    {p.handRaised && (
                      <div className="absolute top-2.5 left-2.5 bg-[#F9AB00] text-[#202124] px-2 py-0.5 rounded-md text-xs font-extrabold flex items-center gap-1 shadow-md">
                        <Hand size={13} />
                        <span>Raised Hand</span>
                      </div>
                    )}

                    {/* Bottom Left Name & Audio Indicator */}
                    <div className="absolute bottom-2.5 left-2.5 bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-md text-xs font-bold text-white flex items-center gap-1.5">
                      {p.micOn ? (
                        <Mic size={13} className="text-[#81C995]" />
                      ) : (
                        <MicOff size={13} className="text-[#EA4335]" />
                      )}
                      <span>{p.name}</span>
                      {p.isHost && (
                        <span className="text-[10px] bg-blue-700 px-1.5 py-0.5 rounded">
                          HOST
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>

        {/* ── RIGHT DRAWER (Chat / People / Host Controls) ── */}
        <AnimatePresence>
          {sidePanelOpen && (
            <motion.aside
              initial={{ x: 40, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 40, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed sm:relative right-0 top-14 sm:top-0 bottom-20 sm:bottom-auto w-[340px] max-w-[90vw] bg-[#1E1F22] border-l border-[#3C4043] flex flex-col shrink-0 z-30 shadow-2xl sm:shadow-none"
            >
              {/* Drawer Tabs */}
              <div className="flex border-b border-[#3C4043] bg-[#18191C]">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('chat');
                    setUnreadCount(0);
                  }}
                  className={cn(
                    'flex-1 py-3 px-1.5 bg-transparent border-b-2 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 transition-colors',
                    activeTab === 'chat'
                      ? 'border-[#8AB4F8] text-[#8AB4F8]'
                      : 'border-transparent text-[#9AA0A6] hover:text-[#E8EAED]'
                  )}
                >
                  <MessageSquare size={14} />
                  <span>Chat</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('people')}
                  className={cn(
                    'flex-1 py-3 px-1.5 bg-transparent border-b-2 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 transition-colors',
                    activeTab === 'people'
                      ? 'border-[#8AB4F8] text-[#8AB4F8]'
                      : 'border-transparent text-[#9AA0A6] hover:text-[#E8EAED]'
                  )}
                >
                  <Users size={14} />
                  <span>People ({allDisplayParticipants.length})</span>
                </button>

                {isInstructor && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('host')}
                    className={cn(
                      'flex-1 py-3 px-1.5 bg-transparent border-b-2 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 transition-colors',
                      activeTab === 'host'
                        ? 'border-[#8AB4F8] text-[#8AB4F8]'
                        : 'border-transparent text-[#9AA0A6] hover:text-[#E8EAED]'
                    )}
                  >
                    <ShieldCheck size={14} />
                    <span>Host</span>
                  </button>
                )}

                {/* Close Button */}
                <button
                  type="button"
                  onClick={() => setSidePanelOpen(false)}
                  className="bg-transparent border-0 text-[#9AA0A6] hover:text-white px-3.5 cursor-pointer transition-colors"
                  title="Close Panel"
                  aria-label="Close side panel"
                >
                  <X size={16} />
                </button>
              </div>

              {/* TAB 1: IN-CALL MESSAGES */}
              {activeTab === 'chat' && (
                <div className="flex-1 flex flex-col overflow-hidden">
                  {/* Chat sub-header info */}
                  <div className="px-3.5 py-2.5 border-b border-[#3C4043] bg-white/[0.02] flex justify-between items-center gap-2">
                    <div className="text-[11px] text-[#9AA0A6]">
                      Messages can be seen only by people in this call.
                    </div>
                    <button
                      type="button"
                      onClick={() => setChatMode((m) => (m === 'public' ? 'qa' : 'public'))}
                      className={cn(
                        'rounded px-2 py-0.5 text-[11px] font-bold cursor-pointer border-0 shrink-0 transition-colors',
                        chatMode === 'qa' ? 'bg-[#8AB4F8] text-[#202124]' : 'bg-[#3C4043] text-[#E8EAED]'
                      )}
                    >
                      {chatMode === 'qa' ? 'Q&A Mode' : 'Standard'}
                    </button>
                  </div>

                  {/* Messages Body */}
                  <div className="flex-1 p-3.5 overflow-y-auto flex flex-col gap-3">
                    {chatMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={cn(
                          'rounded-xl px-3 py-2.5 border',
                          msg.isTeacher
                            ? 'bg-blue-700/15 border-blue-700/35'
                            : 'bg-white/[0.04] border-[#3C4043]'
                        )}
                      >
                        <div className="flex justify-between items-baseline mb-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                'font-extrabold text-xs',
                                msg.isTeacher ? 'text-blue-300' : 'text-[#E8EAED]'
                              )}
                            >
                              {msg.sender}
                            </span>
                            {msg.isTeacher && (
                              <span className="text-[10px] bg-blue-700 text-white px-1.5 py-0.5 rounded font-bold">
                                FACULTY
                              </span>
                            )}
                            {msg.isQuestion && (
                              <span className="text-[10px] bg-amber-600 text-white px-1.5 py-0.5 rounded font-bold">
                                Q&A
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[#9AA0A6]">{msg.time}</span>
                        </div>
                        <div className="text-xs sm:text-sm text-[#E8EAED] leading-relaxed">
                          {msg.text}
                        </div>
                      </div>
                    ))}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Send Input */}
                  <form
                    onSubmit={handleSendMessage}
                    className="px-3.5 py-3 border-t border-[#3C4043] bg-[#1E1F22] flex flex-col gap-2"
                  >
                    <div className="flex items-center gap-1.5 text-xs text-[#9AA0A6]">
                      <span>Send to:</span>
                      <select
                        value={directRecipient}
                        onChange={(e) => setDirectRecipient(e.target.value)}
                        className="bg-[#2D2E30] text-[#E8EAED] border border-[#3C4043] rounded-md px-2 py-0.5 text-xs outline-none"
                      >
                        <option value="Everyone">Everyone</option>
                        {participants.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}{p.isHost ? ' (Host)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newMsgText}
                        onChange={(e) => setNewMsgText(e.target.value)}
                        placeholder={chatMode === 'qa' ? 'Ask a question…' : 'Send a message to everyone…'}
                        className="flex-1 h-9 bg-[#2D2E30] border border-[#5F6368] focus:border-[#8AB4F8] rounded-lg text-white px-3 text-xs sm:text-sm outline-none placeholder:text-[#9AA0A6]"
                      />
                      <Button type="submit" variant="primary" size="sm" className="px-3.5">
                        <Send size={15} />
                      </Button>
                    </div>
                  </form>
                </div>
              )}

              {/* TAB 2: PEOPLE / ROSTER */}
              {activeTab === 'people' && (
                <div className="flex-1 p-3.5 overflow-y-auto flex flex-col gap-3.5">
                  {/* Search */}
                  <div className="relative">
                    <Search size={14} className="text-[#9AA0A6] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchParticipant}
                      onChange={(e) => setSearchParticipant(e.target.value)}
                      placeholder="Search for people…"
                      className="w-full h-9 bg-[#2D2E30] border border-[#3C4043] focus:border-[#8AB4F8] rounded-lg pl-8 pr-3 text-[#E8EAED] text-xs outline-none placeholder:text-[#9AA0A6]"
                    />
                  </div>

                  {/* Hand Raise Queue */}
                  {handsRaisedQueue.length > 0 && (
                    <div className="bg-[#F9AB00]/10 border border-[#F9AB00]/35 rounded-xl p-3">
                      <div className="text-[11px] font-extrabold text-[#F9AB00] uppercase tracking-wider mb-2">
                        ✋ Hands Raised ({handsRaisedQueue.length})
                      </div>
                      {handsRaisedQueue.map((p) => (
                        <div key={`hr-${p.id}`} className="flex justify-between items-center mb-1.5 last:mb-0">
                          <span className="text-xs font-bold text-white">{p.name}</span>
                          {isInstructor && (
                            <button
                              type="button"
                              onClick={() => handleLowerHand(p.id)}
                              className="bg-transparent border border-[#F9AB00] text-[#F9AB00] hover:bg-[#F9AB00]/15 rounded px-2 py-0.5 text-[11px] cursor-pointer"
                            >
                              Lower Hand
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Instructor Control Bar */}
                  {isInstructor && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleMuteAll}
                        className="flex-1 py-2 px-3 bg-[#EA4335]/15 hover:bg-[#EA4335]/25 border border-[#EA4335] text-[#F28B82] rounded-lg font-bold text-xs cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <VolumeX size={14} />
                        Mute All Participants
                      </button>
                    </div>
                  )}

                  {/* Participants List */}
                  <div className="flex flex-col gap-2">
                    <div className="text-[11px] text-[#9AA0A6] font-extrabold tracking-wider uppercase">
                      IN CALL ({allDisplayParticipants.length})
                    </div>
                    {allDisplayParticipants
                      .filter((p) => p.name.toLowerCase().includes(searchParticipant.toLowerCase()))
                      .map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between px-2.5 py-2 bg-[#28292C] rounded-lg border border-[#3C4043]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <AvatarTile
                              name={p.name}
                              initials={getInitials(p.name)}
                              isSpeaking={p.isSpeaking}
                              color={p.avatarColor}
                              size={32}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[#E8EAED] truncate">
                                {p.name}
                              </div>
                              <div className="text-[11px] text-[#9AA0A6]">{p.role}</div>
                            </div>
                          </div>

                          {/* Status / Quick Actions */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            {p.micOn ? <Mic size={14} className="text-[#81C995]" /> : <MicOff size={14} className="text-[#EA4335]" />}
                            {p.videoOn ? <Video size={14} className="text-[#81C995]" /> : <VideoOff size={14} className="text-[#9AA0A6]" />}

                            {isInstructor && !p.isSelf && (
                              <button
                                type="button"
                                onClick={() => handleRemoveParticipant(p.id)}
                                title="Remove from meeting"
                                className="bg-transparent border-0 text-[#F28B82] hover:text-red-400 cursor-pointer p-0.5"
                              >
                                <UserX size={14} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* TAB 3: HOST CONTROLS */}
              {activeTab === 'host' && isInstructor && (
                <div className="flex-1 p-4 overflow-y-auto flex flex-col gap-4">
                  <div>
                    <h4 className="text-sm font-extrabold text-[#E8EAED] mb-1">
                      Host Meeting Controls
                    </h4>
                    <p className="text-xs text-[#9AA0A6] leading-relaxed m-0">
                      Use these settings to keep your live classroom secure, focused, and free of distractions.
                    </p>
                  </div>

                  <div className="flex flex-col gap-3">
                    {/* Lock Meeting */}
                    <div className="flex justify-between items-center p-3 bg-[#28292C] rounded-xl border border-[#3C4043]">
                      <div>
                        <div className="font-bold text-xs sm:text-sm">Lock Classroom</div>
                        <div className="text-[11px] text-[#9AA0A6]">Prevent new candidates from joining</div>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleLockRoom}
                        className={cn(
                          'px-3 py-1.5 rounded-lg border-0 text-white font-bold text-xs cursor-pointer transition-colors',
                          isRoomLocked ? 'bg-[#EA4335]' : 'bg-[#3C4043] hover:bg-[#4E5357]'
                        )}
                      >
                        {isRoomLocked ? 'Locked' : 'Unlocked'}
                      </button>
                    </div>

                    {/* Allow Screen Sharing */}
                    <div className="flex justify-between items-center p-3 bg-[#28292C] rounded-xl border border-[#3C4043]">
                      <div>
                        <div className="font-bold text-xs sm:text-sm">Participant Screen Share</div>
                        <div className="text-[11px] text-[#9AA0A6]">Let scholars share their screens</div>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleParticipantScreenShare}
                        className={cn(
                          'px-3 py-1.5 rounded-lg border-0 text-white font-bold text-xs cursor-pointer transition-colors',
                          allowParticipantScreenShare ? 'bg-[#1E8E3E]' : 'bg-[#3C4043] hover:bg-[#4E5357]'
                        )}
                      >
                        {allowParticipantScreenShare ? 'Allowed' : 'Blocked'}
                      </button>
                    </div>

                    {/* Allow Chat */}
                    <div className="flex justify-between items-center p-3 bg-[#28292C] rounded-xl border border-[#3C4043]">
                      <div>
                        <div className="font-bold text-xs sm:text-sm">Send Chat Messages</div>
                        <div className="text-[11px] text-[#9AA0A6]">Let participants chat publicly</div>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleParticipantChat}
                        className={cn(
                          'px-3 py-1.5 rounded-lg border-0 text-white font-bold text-xs cursor-pointer transition-colors',
                          allowParticipantChat ? 'bg-[#1E8E3E]' : 'bg-[#3C4043] hover:bg-[#4E5357]'
                        )}
                      >
                        {allowParticipantChat ? 'Allowed' : 'Paused'}
                      </button>
                    </div>

                    {/* Recording Toggle */}
                    <div className="flex justify-between items-center p-3 bg-[#28292C] rounded-xl border border-[#3C4043]">
                      <div>
                        <div className="font-bold text-xs sm:text-sm">Cloud Lecture Recording</div>
                        <div className="text-[11px] text-[#9AA0A6]">Record session for student review</div>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleRecording}
                        className={cn(
                          'px-3 py-1.5 rounded-lg border-0 text-white font-bold text-xs cursor-pointer transition-colors',
                          isRecording ? 'bg-[#EA4335]' : 'bg-[#3C4043] hover:bg-[#4E5357]'
                        )}
                      >
                        {isRecording ? 'Stop REC' : 'Start REC'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* ── REACTIONS POPUP TRAY ── */}
      <AnimatePresence>
        {showReactionsTray && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.94 }}
            transition={{ duration: 0.14 }}
            className="absolute bottom-24 left-1/2 -translate-x-1/2 bg-[#28292C] border border-[#5F6368] rounded-full px-4 py-2 flex gap-3 shadow-2xl z-[100]"
          >
            {REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => fireReaction(emoji)}
                className="bg-transparent border-0 text-2xl cursor-pointer transition-transform duration-150 hover:scale-125"
              >
                {emoji}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── GOOGLE MEET BOTTOM CONTROL BAR ── */}
      <footer className="h-20 bg-[#16181D]/95 backdrop-blur-md border-t border-white/10 px-3 sm:px-6 flex items-center justify-between gap-2 shrink-0 z-40">
        {/* Left Info: Meeting Code */}
        <div className="hidden lg:flex items-center gap-2.5 min-w-[160px]">
          <div className="text-sm font-bold text-[#E8EAED]">
            {activeSessionId}
          </div>
          <span className="text-[#5F6368]">|</span>
          <div className="flex items-center gap-1 text-[#81C995] text-xs font-semibold">
            <ShieldCheck size={14} />
            <span>Encrypted</span>
          </div>
        </div>

        {/* Center: Core Meeting Controls */}
        <div className="flex items-center gap-2 sm:gap-3.5 mx-auto lg:mx-0">
          <MeetControlBtn
            onClick={() => setMicOn((m) => !m)}
            active={micOn}
            danger={!micOn}
            label={micOn ? 'Mute (M)' : 'Unmute (M)'}
          >
            {micOn ? <Mic size={20} /> : <MicOff size={20} />}
          </MeetControlBtn>

          <MeetControlBtn
            onClick={() => setVideoOn((v) => !v)}
            active={videoOn}
            danger={!videoOn}
            label={videoOn ? 'Stop Cam (V)' : 'Start Cam (V)'}
          >
            {videoOn ? <Video size={20} /> : <VideoOff size={20} />}
          </MeetControlBtn>

          <MeetControlBtn
            onClick={toggleScreenShare}
            active={screenShare}
            label={screenShare ? 'Stop Presenting' : 'Share Screen'}
          >
            {screenShare ? <ScreenShareOff size={20} /> : <ScreenShare size={20} />}
          </MeetControlBtn>

          <MeetControlBtn
            onClick={() => setHandRaised((h) => !h)}
            active={handRaised}
            label={handRaised ? 'Lower Hand (H)' : 'Raise Hand (H)'}
          >
            <Hand size={20} className={handRaised ? 'text-[#F9AB00]' : undefined} />
          </MeetControlBtn>

          <MeetControlBtn
            onClick={() => setShowReactionsTray((t) => !t)}
            active={showReactionsTray}
            label="Reactions"
          >
            <Smile size={20} />
          </MeetControlBtn>

          {/* Leave / End Meeting */}
          <div className="flex flex-col items-center gap-1 ml-1 sm:ml-2">
            <button
              type="button"
              onClick={() => setShowLeaveModal(true)}
              className="w-14 sm:w-[60px] h-11 sm:h-12 rounded-full bg-[#EA4335] hover:bg-[#D93025] border-0 text-white flex items-center justify-center cursor-pointer transition-all hover:scale-105 shadow-lg shadow-[#EA4335]/35"
              title={isInstructor ? 'End or Leave Session' : 'Leave Call'}
              aria-label={isInstructor ? 'End or Leave Session' : 'Leave Call'}
            >
              <PhoneOff size={20} />
            </button>
            <span className="hidden sm:inline text-[10px] text-[#F28B82] font-bold select-none">
              {isInstructor ? 'End Call' : 'Leave'}
            </span>
          </div>
        </div>

        {/* Right: Drawer Toggles */}
        <div className="flex items-center gap-2 sm:gap-3 lg:min-w-[160px] justify-end">
          <MeetControlBtn
            onClick={() => {
              setSidePanelOpen((open) => (activeTab === 'chat' ? !open : true));
              setActiveTab('chat');
              setUnreadCount(0);
            }}
            active={sidePanelOpen && activeTab === 'chat'}
            badge={!sidePanelOpen && unreadCount > 0 ? unreadCount : undefined}
            label="Chat (C)"
          >
            <MessageSquare size={19} />
          </MeetControlBtn>

          <MeetControlBtn
            onClick={() => {
              setSidePanelOpen((open) => (activeTab === 'people' ? !open : true));
              setActiveTab('people');
            }}
            active={sidePanelOpen && activeTab === 'people'}
            badge={handsRaisedQueue.length > 0 ? `✋ ${handsRaisedQueue.length}` : undefined}
            label="People (P)"
          >
            <Users size={19} />
          </MeetControlBtn>

          {isInstructor && (
            <MeetControlBtn
              onClick={() => {
                setSidePanelOpen((open) => (activeTab === 'host' ? !open : true));
                setActiveTab('host');
              }}
              active={sidePanelOpen && activeTab === 'host'}
              label="Host Controls"
            >
              <ShieldCheck size={19} className="text-[#8AB4F8]" />
            </MeetControlBtn>
          )}
        </div>
      </footer>

      {/* ── LEAVE / END CALL CONFIRMATION MODAL ── */}
      <AnimatePresence>
        {showLeaveModal && (
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[10000] p-4"
            onClick={() => setShowLeaveModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.16 }}
              className="bg-[#28292C] border border-[#3C4043] rounded-2xl p-7 max-w-[420px] w-full text-center shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-[52px] h-[52px] rounded-full bg-[#EA4335]/15 border border-[#EA4335] flex items-center justify-center mx-auto mb-4">
                <AlertTriangle size={26} className="text-[#EA4335]" />
              </div>

              <h3 className="text-lg font-extrabold text-[#E8EAED] mb-2">
                {isInstructor ? 'End Meeting for Everyone?' : 'Leave Live Classroom?'}
              </h3>

              <p className="text-xs sm:text-sm text-[#9AA0A6] leading-relaxed mb-6">
                {isInstructor
                  ? 'Ending the meeting will disconnect all participating candidates and stop the cloud lecture recording.'
                  : 'Your attendance and participation time have been securely recorded in the course log. You can rejoin at any time while the room remains active.'}
              </p>

              <div className="flex gap-3 justify-center">
                <button
                  type="button"
                  onClick={() => setShowLeaveModal(false)}
                  className="px-5 py-2.5 rounded-lg bg-[#3C4043] hover:bg-[#4E5357] border-0 text-[#E8EAED] font-bold text-sm cursor-pointer transition-colors"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowLeaveModal(false);
                    setCurrentPage(isInstructor ? 'teacher-studio' : 'learner-dashboard');
                  }}
                  className="px-5 py-2.5 rounded-lg bg-[#EA4335] hover:bg-[#D93025] border-0 text-white font-bold text-sm cursor-pointer transition-colors"
                >
                  {isInstructor ? 'End for All' : 'Leave Classroom'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
