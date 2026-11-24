import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../context/AppContext';
import { api } from '../api';
import { ILiveSession } from '../types';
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
  Radio,
  Wifi,
  WifiOff,
  Disc,
  Square,
  LayoutGrid,
  Maximize2,
  X,
  AlertTriangle,
  UserX,
  VolumeX,
  Pin,
  PinOff,
  Lock,
  Unlock,
  Settings,
  HelpCircle,
  MoreVertical,
  Smile,
  Check,
  Search,
  Sparkles,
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

type NetworkQuality = 'excellent' | 'good' | 'poor';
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
    .map(p => p[0])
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
  <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
    {isSpeaking && (
      <div
        style={{
          position: 'absolute',
          inset: -6,
          borderRadius: '50%',
          border: `3px solid ${color}`,
          animation: 'speakingPulse 1.2s ease-in-out infinite',
          boxShadow: `0 0 16px ${color}88`,
        }}
      />
    )}
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        backgroundColor: color,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: size * 0.36,
        fontWeight: 800,
        color: '#FFFFFF',
        letterSpacing: '-0.02em',
        boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
      }}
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
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      style={{
        position: 'relative',
        width: 48,
        height: 48,
        borderRadius: '50%',
        backgroundColor: danger
          ? '#EA4335'
          : active
            ? '#3C4043'
            : '#202124',
        border: active && !danger ? '1px solid #5F6368' : '1px solid #3C4043',
        color: danger ? '#FFFFFF' : active ? '#8AB4F8' : '#E8EAED',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        outline: 'none',
        boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
      }}
      onMouseEnter={e => {
        (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(-2px)';
        (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 4px 12px rgba(0,0,0,0.35)';
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(0)';
        (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 2px 8px rgba(0,0,0,0.25)';
      }}
    >
      {children}
      {badge != null && (
        <span
          style={{
            position: 'absolute',
            top: -3,
            right: -3,
            minWidth: 18,
            height: 18,
            padding: '0 4px',
            borderRadius: 10,
            backgroundColor: '#EA4335',
            color: '#FFFFFF',
            fontSize: '0.62rem',
            fontWeight: 800,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: '2px solid #202124',
          }}
        >
          {badge}
        </span>
      )}
    </button>
    <span
      style={{
        fontSize: '0.64rem',
        color: '#9AA0A6',
        fontWeight: 600,
        whiteSpace: 'nowrap',
        userSelect: 'none',
      }}
    >
      {label}
    </span>
  </div>
);

/* ─── Main Google Meet-Grade Live Classroom Page ─────────────────────────── */
export const LiveClassroomPage: React.FC = () => {
  const { currentUser, setCurrentPage, activeLiveSessionId } = useApp();

  /* Session State */
  const [liveSession, setLiveSession] = useState<ILiveSession | null>(null);
  const [networkQuality] = useState<NetworkQuality>('excellent');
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
      sender: 'EduSphere Academic Lead',
      senderRole: 'Faculty Instructor',
      text: 'Welcome to this interactive live lecture. Camera, real-time audio, and proctored attendance telemetry are active.',
      time: '10:00 AM',
      isTeacher: true,
    },
    {
      id: 'msg-1',
      sender: 'Abebe Bekele',
      senderRole: 'Student',
      text: 'Good morning professor, audio and slides are crystal clear!',
      time: '10:01 AM',
    },
  ]);
  const [newMsgText, setNewMsgText] = useState('');
  const [chatMode, setChatMode] = useState<'public' | 'qa'>('public');
  const [directRecipient, setDirectRecipient] = useState<string>('Everyone');
  const chatEndRef = useRef<HTMLDivElement>(null);

  /* User Identity */
  const role = currentUser?.activeRole || 'STUDENT';
  const isInstructor = role === 'INSTRUCTOR' || role === 'PLATFORM_ADMIN' || role === 'INSTITUTION_ADMIN';
  const hostName = liveSession?.instructorName || 'Dr. Biruk Haile (Course Faculty)';
  const currentUserId = currentUser?.id || 'self-user';

  /* Group Participants List (Classroom Roster) */
  const [participants, setParticipants] = useState<Participant[]>([
    {
      id: 'host-1',
      name: hostName,
      role: 'Faculty Lead (Host)',
      isHost: true,
      micOn: true,
      videoOn: true,
      handRaised: false,
      isSpeaking: true,
      avatarColor: '#1D4ED8',
    },
    {
      id: 'peer-1',
      name: 'Abebe Bekele',
      role: 'Student',
      micOn: false,
      videoOn: false,
      handRaised: true,
      handRaisedAt: Date.now() - 60000,
      isSpeaking: false,
      avatarColor: '#059669',
    },
    {
      id: 'peer-2',
      name: 'Fatima Al-Mansoor',
      role: 'Student',
      micOn: false,
      videoOn: true,
      handRaised: false,
      isSpeaking: false,
      avatarColor: '#7C3AED',
    },
    {
      id: 'peer-3',
      name: 'Kaleb Tadesse',
      role: 'Student',
      micOn: false,
      videoOn: false,
      handRaised: false,
      isSpeaking: false,
      avatarColor: '#D97706',
    },
  ]);

  /* ── 1. Fetch Session from Backend ── */
  useEffect(() => {
    const sessionId = activeLiveSessionId || 'live-1';
    if (currentUser) {
      api
        .joinLiveSession(sessionId)
        .then(res => {
          if (res?.session) setLiveSession(res.session);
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
          .catch(() => {
            setVideoOn(false);
          });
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
      alert('The session instructor has restricted screen sharing permissions.');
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
      } catch {
        setScreenShare(false);
      }
    } else {
      alert('Screen sharing is not supported by your current browser.');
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
    setTimeout(() => {
      setReactionsList(prev => prev.filter(r => r.id !== id));
    }, 2800);
  };

  /* ── 8. Chat Message Sending ── */
  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMsgText.trim()) return;

    if (!allowParticipantChat && !isInstructor) {
      alert('The session instructor has temporarily paused public chat.');
      return;
    }

    const newMsg: ChatMsg = {
      id: `msg-${Date.now()}`,
      sender: currentUser?.fullName || 'You (Participant)',
      senderRole: role.replace('_', ' '),
      text: newMsgText.trim(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isTeacher: isInstructor,
      isPrivate: directRecipient !== 'Everyone',
      recipient: directRecipient !== 'Everyone' ? directRecipient : undefined,
      isQuestion: chatMode === 'qa',
      upvotes: 0,
    };

    setChatMessages(prev => [...prev, newMsg]);
    setNewMsgText('');
    setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
  };

  /* ── 9. Host Actions ── */
  const handleMuteAll = () => {
    setParticipants(prev => prev.map(p => (p.isHost ? p : { ...p, micOn: false, isSpeaking: false })));
  };

  const handleRemoveParticipant = (id: string) => {
    setParticipants(prev => prev.filter(p => p.id !== id));
  };

  const handleLowerHand = (id: string) => {
    setParticipants(prev => prev.map(p => (p.id === id ? { ...p, handRaised: false } : p)));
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
    <div
      style={{
        height: '100vh',
        width: '100vw',
        backgroundColor: '#202124', // Google Meet primary dark
        color: '#E8EAED',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        fontFamily: "'Google Sans', Roboto, -apple-system, BlinkMacSystemFont, sans-serif",
        position: 'relative',
      }}
    >
      {/* ── Google Meet Keyframe Styles ── */}
      <style>{`
        @keyframes speakingPulse {
          0%, 100% { transform: scale(1); opacity: 0.8; }
          50% { transform: scale(1.16); opacity: 0.3; }
        }
        @keyframes floatReaction {
          0% { transform: translateY(0) scale(0.8); opacity: 1; }
          70% { opacity: 0.9; }
          100% { transform: translateY(-220px) scale(1.4); opacity: 0; }
        }
        @keyframes recBlink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
      `}</style>

      {/* ── Floating Emoji Reactions ── */}
      {reactionsList.map(r => (
        <div
          key={r.id}
          style={{
            position: 'absolute',
            bottom: 100,
            left: `${r.left}%`,
            fontSize: '2.4rem',
            animation: 'floatReaction 2.8s ease-out forwards',
            pointerEvents: 'none',
            zIndex: 9999,
            userSelect: 'none',
          }}
        >
          {r.emoji}
        </div>
      ))}

      {/* ── TOP HEADER (Google Meet Style) ── */}
      <header
        style={{
          height: 56,
          backgroundColor: '#1E1F22',
          borderBottom: '1px solid #3C4043',
          padding: '0 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          zIndex: 20,
        }}
      >
        {/* Left: Meeting Info */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              backgroundColor: '#EA4335',
              color: '#FFFFFF',
              padding: '3px 8px',
              borderRadius: 4,
              fontSize: '0.7rem',
              fontWeight: 800,
              letterSpacing: '0.06em',
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: '#FFF', animation: 'recBlink 1.5s infinite' }} />
            LIVE
          </div>

          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#E8EAED', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {liveSession?.title || 'Interactive Live Lecture & Virtual Lab'}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#9AA0A6', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {liveSession?.courseTitle || 'EduSphere Real-Time Academic Stage'} • Hosted by {hostName}
            </div>
          </div>
        </div>

        {/* Center: Real-Time Badges */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {isRecording && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                backgroundColor: 'rgba(234, 67, 53, 0.15)',
                border: '1px solid #EA4335',
                color: '#F28B82',
                padding: '3px 10px',
                borderRadius: 16,
                fontSize: '0.74rem',
                fontWeight: 700,
              }}
            >
              <Disc size={13} style={{ animation: 'recBlink 1s infinite' }} />
              REC {formatTimer(recordingSeconds)}
            </div>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              backgroundColor: '#2D2E30',
              padding: '4px 10px',
              borderRadius: 16,
              fontSize: '0.74rem',
              color: '#8AB4F8',
              fontWeight: 600,
            }}
          >
            <Clock size={13} />
            {formatTimer(secondsAttended)}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              backgroundColor: '#2D2E30',
              padding: '4px 10px',
              borderRadius: 16,
              fontSize: '0.74rem',
              color: networkQuality === 'excellent' ? '#81C995' : '#FDD663',
              fontWeight: 600,
            }}
            title="Encrypted WebRTC Peer Connection"
          >
            <Wifi size={13} />
            <span style={{ textTransform: 'capitalize' }}>{networkQuality}</span>
          </div>

          {isRoomLocked && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                backgroundColor: 'rgba(242, 139, 130, 0.2)',
                color: '#F28B82',
                padding: '3px 8px',
                borderRadius: 12,
                fontSize: '0.7rem',
                fontWeight: 700,
              }}
            >
              <Lock size={12} />
              LOCKED
            </div>
          )}
        </div>

        {/* Right: Layout Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={() => setLayoutMode(m => (m === 'grid' ? 'spotlight' : 'grid'))}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              backgroundColor: '#2D2E30',
              border: '1px solid #3C4043',
              color: '#E8EAED',
              padding: '6px 12px',
              borderRadius: 8,
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
            title={layoutMode === 'grid' ? 'Switch to Spotlight View' : 'Switch to Grid View'}
          >
            {layoutMode === 'grid' ? <Maximize2 size={14} /> : <LayoutGrid size={14} />}
            <span>{layoutMode === 'grid' ? 'Spotlight' : 'Grid'}</span>
          </button>
        </div>
      </header>

      {/* ── MAIN STAGE & SIDE PANEL ── */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', position: 'relative' }}>
        {/* ── Video Tiles Area ── */}
        <main
          style={{
            flex: 1,
            padding: '16px',
            backgroundColor: '#202124',
            display: 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
            position: 'relative',
          }}
        >
          {/* Active Screen Sharing Stage Banner */}
          {screenShare && (
            <div
              style={{
                backgroundColor: 'rgba(138, 180, 248, 0.12)',
                border: '1px solid rgba(138, 180, 248, 0.4)',
                borderRadius: 10,
                padding: '8px 16px',
                marginBottom: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                color: '#8AB4F8',
                fontSize: '0.82rem',
                fontWeight: 700,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ScreenShare size={16} />
                <span>You are presenting your screen to everyone in the classroom.</span>
              </div>
              <Button variant="danger" size="sm" onClick={toggleScreenShare}>
                Stop Sharing
              </Button>
            </div>
          )}

          {/* SPOTLIGHT OR PRESENTATION MODE */}
          {(layoutMode === 'spotlight' || pinnedParticipantId || screenShare) ? (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Main Prominent Stage (16:9) */}
              <div
                style={{
                  flex: 1,
                  backgroundColor: '#000000',
                  borderRadius: 14,
                  overflow: 'hidden',
                  border: '1px solid #3C4043',
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: 380,
                  boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
                }}
              >
                {screenShare ? (
                  <video
                    ref={screenShareVideoRef}
                    autoPlay
                    playsInline
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                ) : pinnedParticipant?.isSelf && videoOn ? (
                  <video
                    ref={userVideoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
                  />
                ) : (
                  <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
                    <AvatarTile
                      name={pinnedParticipant?.name || hostName}
                      initials={getInitials(pinnedParticipant?.name || hostName)}
                      isSpeaking={pinnedParticipant?.isSpeaking ?? true}
                      color={pinnedParticipant?.avatarColor || '#1D4ED8'}
                      size={110}
                    />
                    <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#FFFFFF' }}>
                      {pinnedParticipant?.name || hostName}
                    </div>
                    {pinnedParticipant?.isHost && (
                      <Badge variant="primary">Stage Host • Faculty Lead</Badge>
                    )}
                  </div>
                )}

                {/* Unpin button */}
                <button
                  onClick={() => setPinnedParticipantId(null)}
                  style={{
                    position: 'absolute',
                    top: 14,
                    right: 14,
                    backgroundColor: 'rgba(32,33,36,0.85)',
                    border: '1px solid #5F6368',
                    color: '#E8EAED',
                    borderRadius: 8,
                    padding: '6px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <PinOff size={13} />
                  <span>Unpin</span>
                </button>

                {/* Stage Info Pill */}
                <div
                  style={{
                    position: 'absolute',
                    bottom: 14,
                    left: 14,
                    backgroundColor: 'rgba(0,0,0,0.7)',
                    backdropFilter: 'blur(8px)',
                    padding: '4px 12px',
                    borderRadius: 6,
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <Volume2 size={14} color="#81C995" />
                  <span>{pinnedParticipant?.name || hostName}</span>
                </div>
              </div>

              {/* Bottom Filmstrip for other participants */}
              <div
                style={{
                  height: 120,
                  display: 'flex',
                  gap: 12,
                  overflowX: 'auto',
                  paddingBottom: 4,
                }}
              >
                {allDisplayParticipants.map(p => (
                  <div
                    key={p.id}
                    onClick={() => setPinnedParticipantId(p.id)}
                    style={{
                      width: 170,
                      height: '100%',
                      backgroundColor: '#28292C',
                      borderRadius: 10,
                      border: p.id === pinnedParticipantId ? '2px solid #8AB4F8' : '1px solid #3C4043',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      flexShrink: 0,
                      position: 'relative',
                    }}
                  >
                    <AvatarTile
                      name={p.name}
                      initials={getInitials(p.name)}
                      isSpeaking={p.isSpeaking}
                      color={p.avatarColor}
                      size={44}
                    />
                    <div
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: '#E8EAED',
                        marginTop: 6,
                        maxWidth: '90%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {p.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* DYNAMIC GOOGLE MEET GRID VIEW (Default) */
            <div
              style={{
                flex: 1,
                display: 'grid',
                gridTemplateColumns:
                  allDisplayParticipants.length === 1
                    ? '1fr'
                    : allDisplayParticipants.length === 2
                      ? 'repeat(auto-fit, minmax(360px, 1fr))'
                      : 'repeat(auto-fit, minmax(300px, 1fr))',
                gap: 14,
                alignContent: 'center',
              }}
            >
              {allDisplayParticipants.map(p => {
                const isSelf = p.isSelf;
                return (
                  <div
                    key={p.id}
                    style={{
                      backgroundColor: '#28292C',
                      borderRadius: 14,
                      border: p.isSpeaking ? '2px solid #81C995' : '1px solid #3C4043',
                      boxShadow: p.isSpeaking ? '0 0 18px rgba(129, 201, 149, 0.25)' : '0 4px 16px rgba(0,0,0,0.3)',
                      position: 'relative',
                      minHeight: 240,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    {/* Video Stream or Avatar */}
                    {isSelf && videoOn ? (
                      <video
                        ref={userVideoRef}
                        autoPlay
                        playsInline
                        muted
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          transform: 'scaleX(-1)',
                          position: 'absolute',
                          inset: 0,
                        }}
                      />
                    ) : (
                      <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                        <AvatarTile
                          name={p.name}
                          initials={getInitials(p.name)}
                          isSpeaking={p.isSpeaking}
                          color={p.avatarColor}
                          size={76}
                        />
                        <div>
                          <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#E8EAED' }}>
                            {p.name}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#9AA0A6', marginTop: 2 }}>
                            {p.role}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Top Right Pin Button */}
                    <button
                      onClick={() => setPinnedParticipantId(p.id)}
                      title={`Pin ${p.name}`}
                      style={{
                        position: 'absolute',
                        top: 10,
                        right: 10,
                        backgroundColor: 'rgba(32,33,36,0.7)',
                        border: 'none',
                        color: '#9AA0A6',
                        borderRadius: '50%',
                        width: 30,
                        height: 30,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        transition: 'color 0.15s',
                      }}
                      onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = '#FFFFFF')}
                      onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = '#9AA0A6')}
                    >
                      <Pin size={14} />
                    </button>

                    {/* Top Left Hand Raised Indicator */}
                    {p.handRaised && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 10,
                          left: 10,
                          backgroundColor: '#F9AB00',
                          color: '#202124',
                          padding: '3px 8px',
                          borderRadius: 6,
                          fontSize: '0.74rem',
                          fontWeight: 800,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                          boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
                        }}
                      >
                        <Hand size={13} />
                        <span>Raised Hand</span>
                      </div>
                    )}

                    {/* Bottom Left Name & Audio Indicator */}
                    <div
                      style={{
                        position: 'absolute',
                        bottom: 10,
                        left: 10,
                        backgroundColor: 'rgba(0,0,0,0.65)',
                        backdropFilter: 'blur(6px)',
                        padding: '4px 10px',
                        borderRadius: 6,
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      {p.micOn ? (
                        <Mic size={13} color="#81C995" />
                      ) : (
                        <MicOff size={13} color="#EA4335" />
                      )}
                      <span>{p.name}</span>
                      {p.isHost && (
                        <span style={{ fontSize: '0.62rem', backgroundColor: '#1D4ED8', padding: '1px 5px', borderRadius: 3 }}>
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

        {/* ── RIGHT DRAWER (Google Meet Style: Chat / People / Q&A / Host Controls) ── */}
        {sidePanelOpen && (
          <aside
            style={{
              width: 340,
              maxWidth: '90vw',
              backgroundColor: '#1E1F22',
              borderLeft: '1px solid #3C4043',
              display: 'flex',
              flexDirection: 'column',
              flexShrink: 0,
              zIndex: 30,
            }}
          >
            {/* Drawer Tabs */}
            <div style={{ display: 'flex', borderBottom: '1px solid #3C4043', backgroundColor: '#18191C' }}>
              <button
                onClick={() => { setActiveTab('chat'); setUnreadCount(0); }}
                style={{
                  flex: 1,
                  padding: '12px 6px',
                  background: 'none',
                  border: 'none',
                  borderBottom: activeTab === 'chat' ? '2px solid #8AB4F8' : '2px solid transparent',
                  color: activeTab === 'chat' ? '#8AB4F8' : '#9AA0A6',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <MessageSquare size={14} />
                <span>Chat</span>
              </button>

              <button
                onClick={() => setActiveTab('people')}
                style={{
                  flex: 1,
                  padding: '12px 6px',
                  background: 'none',
                  border: 'none',
                  borderBottom: activeTab === 'people' ? '2px solid #8AB4F8' : '2px solid transparent',
                  color: activeTab === 'people' ? '#8AB4F8' : '#9AA0A6',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <Users size={14} />
                <span>People ({allDisplayParticipants.length})</span>
              </button>

              {isInstructor && (
                <button
                  onClick={() => setActiveTab('host')}
                  style={{
                    flex: 1,
                    padding: '12px 6px',
                    background: 'none',
                    border: 'none',
                    borderBottom: activeTab === 'host' ? '2px solid #8AB4F8' : '2px solid transparent',
                    color: activeTab === 'host' ? '#8AB4F8' : '#9AA0A6',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  <ShieldCheck size={14} />
                  <span>Host</span>
                </button>
              )}

              {/* Close Button */}
              <button
                onClick={() => setSidePanelOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#9AA0A6',
                  padding: '0 14px',
                  cursor: 'pointer',
                }}
                title="Close Panel"
              >
                <X size={16} />
              </button>
            </div>

            {/* TAB 1: IN-CALL MESSAGES */}
            {activeTab === 'chat' && (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                {/* Chat sub-header info */}
                <div style={{ padding: '10px 14px', borderBottom: '1px solid #3C4043', backgroundColor: 'rgba(255,255,255,0.02)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: '0.74rem', color: '#9AA0A6' }}>
                    Messages can be seen only by people in this call.
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      onClick={() => setChatMode(m => (m === 'public' ? 'qa' : 'public'))}
                      style={{
                        background: chatMode === 'qa' ? '#8AB4F8' : '#3C4043',
                        color: chatMode === 'qa' ? '#202124' : '#E8EAED',
                        border: 'none',
                        borderRadius: 4,
                        padding: '2px 8px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {chatMode === 'qa' ? 'Q&A Mode' : 'Standard'}
                    </button>
                  </div>
                </div>

                {/* Messages Body */}
                <div style={{ flex: 1, padding: '14px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {chatMessages.map(msg => (
                    <div
                      key={msg.id}
                      style={{
                        backgroundColor: msg.isTeacher ? 'rgba(29, 78, 216, 0.14)' : 'rgba(255, 255, 255, 0.04)',
                        border: msg.isTeacher ? '1px solid rgba(29, 78, 216, 0.35)' : '1px solid #3C4043',
                        borderRadius: 10,
                        padding: '10px 12px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontWeight: 800, fontSize: '0.8rem', color: msg.isTeacher ? '#93C5FD' : '#E8EAED' }}>
                            {msg.sender}
                          </span>
                          {msg.isTeacher && (
                            <span style={{ fontSize: '0.62rem', backgroundColor: '#1D4ED8', color: '#FFF', padding: '1px 5px', borderRadius: 4, fontWeight: 700 }}>
                              FACULTY
                            </span>
                          )}
                          {msg.isQuestion && (
                            <span style={{ fontSize: '0.62rem', backgroundColor: '#D97706', color: '#FFF', padding: '1px 5px', borderRadius: 4, fontWeight: 700 }}>
                              Q&A
                            </span>
                          )}
                        </div>
                        <span style={{ fontSize: '0.68rem', color: '#9AA0A6' }}>{msg.time}</span>
                      </div>
                      <div style={{ fontSize: '0.84rem', color: '#E8EAED', lineHeight: 1.45 }}>
                        {msg.text}
                      </div>
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>

                {/* Send Input */}
                <form
                  onSubmit={handleSendMessage}
                  style={{
                    padding: '12px 14px',
                    borderTop: '1px solid #3C4043',
                    backgroundColor: '#1E1F22',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.74rem', color: '#9AA0A6' }}>
                    <span>Send to:</span>
                    <select
                      value={directRecipient}
                      onChange={e => setDirectRecipient(e.target.value)}
                      style={{
                        backgroundColor: '#2D2E30',
                        color: '#E8EAED',
                        border: '1px solid #3C4043',
                        borderRadius: 6,
                        padding: '2px 8px',
                        fontSize: '0.74rem',
                      }}
                    >
                      <option value="Everyone">Everyone</option>
                      <option value={hostName}>Dr. Biruk Haile (Host)</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      value={newMsgText}
                      onChange={e => setNewMsgText(e.target.value)}
                      placeholder={chatMode === 'qa' ? 'Ask a question…' : 'Send a message to everyone…'}
                      style={{
                        flex: 1,
                        height: 38,
                        backgroundColor: '#2D2E30',
                        border: '1px solid #5F6368',
                        borderRadius: 8,
                        color: '#FFFFFF',
                        padding: '0 12px',
                        fontSize: '0.84rem',
                        outline: 'none',
                      }}
                    />
                    <Button type="submit" variant="primary" size="sm" style={{ padding: '0 14px' }}>
                      <Send size={15} />
                    </Button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 2: PEOPLE / ROSTER */}
            {activeTab === 'people' && (
              <div style={{ flex: 1, padding: '14px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Search */}
                <div style={{ position: 'relative' }}>
                  <Search size={14} color="#9AA0A6" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="text"
                    value={searchParticipant}
                    onChange={e => setSearchParticipant(e.target.value)}
                    placeholder="Search for people…"
                    style={{
                      width: '100%',
                      height: 36,
                      backgroundColor: '#2D2E30',
                      border: '1px solid #3C4043',
                      borderRadius: 8,
                      paddingLeft: 32,
                      color: '#E8EAED',
                      fontSize: '0.8rem',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>

                {/* Hand Raise Queue */}
                {handsRaisedQueue.length > 0 && (
                  <div style={{ backgroundColor: 'rgba(249, 171, 0, 0.1)', border: '1px solid rgba(249, 171, 0, 0.35)', borderRadius: 10, padding: 12 }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#F9AB00', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                      ✋ Hands Raised ({handsRaisedQueue.length})
                    </div>
                    {handsRaisedQueue.map(p => (
                      <div key={`hr-${p.id}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF' }}>{p.name}</span>
                        {isInstructor && (
                          <button
                            onClick={() => handleLowerHand(p.id)}
                            style={{ background: 'none', border: '1px solid #F9AB00', color: '#F9AB00', borderRadius: 4, padding: '2px 8px', fontSize: '0.7rem', cursor: 'pointer' }}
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
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      onClick={handleMuteAll}
                      style={{
                        flex: 1,
                        padding: '8px 12px',
                        backgroundColor: 'rgba(234, 67, 53, 0.15)',
                        border: '1px solid #EA4335',
                        color: '#F28B82',
                        borderRadius: 8,
                        fontWeight: 700,
                        fontSize: '0.76rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                    >
                      <VolumeX size={14} />
                      Mute All Participants
                    </button>
                  </div>
                )}

                {/* Participants List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontSize: '0.68rem', color: '#9AA0A6', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                    IN CALL ({allDisplayParticipants.length})
                  </div>
                  {allDisplayParticipants
                    .filter(p => p.name.toLowerCase().includes(searchParticipant.toLowerCase()))
                    .map(p => (
                      <div
                        key={p.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          backgroundColor: '#28292C',
                          borderRadius: 8,
                          border: '1px solid #3C4043',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <AvatarTile name={p.name} initials={getInitials(p.name)} isSpeaking={p.isSpeaking} color={p.avatarColor} size={32} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#E8EAED', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {p.name}
                            </div>
                            <div style={{ fontSize: '0.68rem', color: '#9AA0A6' }}>{p.role}</div>
                          </div>
                        </div>

                        {/* Status / Quick Actions */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {p.micOn ? <Mic size={14} color="#81C995" /> : <MicOff size={14} color="#EA4335" />}
                          {p.videoOn ? <Video size={14} color="#81C995" /> : <VideoOff size={14} color="#9AA0A6" />}

                          {/* Host actions on peers */}
                          {isInstructor && !p.isSelf && (
                            <button
                              onClick={() => handleRemoveParticipant(p.id)}
                              title="Remove from meeting"
                              style={{ background: 'none', border: 'none', color: '#F28B82', cursor: 'pointer', padding: 2 }}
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
              <div style={{ flex: 1, padding: '16px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: 800, color: '#E8EAED', marginBottom: 4 }}>
                    Host Meeting Controls
                  </h4>
                  <p style={{ fontSize: '0.76rem', color: '#9AA0A6', lineHeight: 1.5 }}>
                    Use these settings to keep your live classroom secure, focused, and free of distractions.
                  </p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {/* Lock Meeting */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', backgroundColor: '#28292C', borderRadius: 8, border: '1px solid #3C4043' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Lock Classroom</div>
                      <div style={{ fontSize: '0.72rem', color: '#9AA0A6' }}>Prevent new candidates from joining</div>
                    </div>
                    <button
                      onClick={() => setIsRoomLocked(l => !l)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 6,
                        border: 'none',
                        background: isRoomLocked ? '#EA4335' : '#3C4043',
                        color: '#FFF',
                        fontWeight: 700,
                        fontSize: '0.76rem',
                        cursor: 'pointer',
                      }}
                    >
                      {isRoomLocked ? 'Locked' : 'Unlocked'}
                    </button>
                  </div>

                  {/* Allow Screen Sharing */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', backgroundColor: '#28292C', borderRadius: 8, border: '1px solid #3C4043' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Participant Screen Share</div>
                      <div style={{ fontSize: '0.72rem', color: '#9AA0A6' }}>Let scholars share their screens</div>
                    </div>
                    <button
                      onClick={() => setAllowParticipantScreenShare(s => !s)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 6,
                        border: 'none',
                        background: allowParticipantScreenShare ? '#1E8E3E' : '#3C4043',
                        color: '#FFF',
                        fontWeight: 700,
                        fontSize: '0.76rem',
                        cursor: 'pointer',
                      }}
                    >
                      {allowParticipantScreenShare ? 'Allowed' : 'Blocked'}
                    </button>
                  </div>

                  {/* Allow Chat */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', backgroundColor: '#28292C', borderRadius: 8, border: '1px solid #3C4043' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Send Chat Messages</div>
                      <div style={{ fontSize: '0.72rem', color: '#9AA0A6' }}>Let participants chat publicly</div>
                    </div>
                    <button
                      onClick={() => setAllowParticipantChat(c => !c)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 6,
                        border: 'none',
                        background: allowParticipantChat ? '#1E8E3E' : '#3C4043',
                        color: '#FFF',
                        fontWeight: 700,
                        fontSize: '0.76rem',
                        cursor: 'pointer',
                      }}
                    >
                      {allowParticipantChat ? 'Allowed' : 'Paused'}
                    </button>
                  </div>

                  {/* Recording Toggle */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', backgroundColor: '#28292C', borderRadius: 8, border: '1px solid #3C4043' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Cloud Lecture Recording</div>
                      <div style={{ fontSize: '0.72rem', color: '#9AA0A6' }}>Record session for student review</div>
                    </div>
                    <button
                      onClick={handleToggleRecording}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 6,
                        border: 'none',
                        background: isRecording ? '#EA4335' : '#3C4043',
                        color: '#FFF',
                        fontWeight: 700,
                        fontSize: '0.76rem',
                        cursor: 'pointer',
                      }}
                    >
                      {isRecording ? 'Stop REC' : 'Start REC'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* ── REACTIONS POPUP TRAY ── */}
      {showReactionsTray && (
        <div
          style={{
            position: 'absolute',
            bottom: 84,
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: '#28292C',
            border: '1px solid #5F6368',
            borderRadius: 30,
            padding: '8px 16px',
            display: 'flex',
            gap: 12,
            boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
            zIndex: 100,
          }}
        >
          {REACTIONS.map(emoji => (
            <button
              key={emoji}
              onClick={() => fireReaction(emoji)}
              style={{
                background: 'none',
                border: 'none',
                fontSize: '1.6rem',
                cursor: 'pointer',
                transition: 'transform 0.12s',
              }}
              onMouseEnter={e => ((e.currentTarget as HTMLElement).style.transform = 'scale(1.3)')}
              onMouseLeave={e => ((e.currentTarget as HTMLElement).style.transform = 'scale(1)')}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* ── GOOGLE MEET BOTTOM CONTROL BAR ── */}
      <footer
        style={{
          height: 80,
          backgroundColor: '#1E1F22',
          borderTop: '1px solid #3C4043',
          padding: '0 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          zIndex: 40,
        }}
      >
        {/* Left Info: Meeting Code */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 160 }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#E8EAED' }}>
            {liveSession?.id || 'edu-meet-live'}
          </div>
          <span style={{ color: '#5F6368' }}>|</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#81C995', fontSize: '0.72rem', fontWeight: 600 }}>
            <ShieldCheck size={14} />
            <span>Encrypted</span>
          </div>
        </div>

        {/* Center: Core Meeting Controls (Meet Pill Buttons) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          {/* Microphone */}
          <MeetControlBtn
            onClick={() => setMicOn(m => !m)}
            active={micOn}
            danger={!micOn}
            label={micOn ? 'Mute (M)' : 'Unmute (M)'}
          >
            {micOn ? <Mic size={20} /> : <MicOff size={20} />}
          </MeetControlBtn>

          {/* Camera */}
          <MeetControlBtn
            onClick={() => setVideoOn(v => !v)}
            active={videoOn}
            danger={!videoOn}
            label={videoOn ? 'Stop Cam (V)' : 'Start Cam (V)'}
          >
            {videoOn ? <Video size={20} /> : <VideoOff size={20} />}
          </MeetControlBtn>

          {/* Screen Share */}
          <MeetControlBtn
            onClick={toggleScreenShare}
            active={screenShare}
            label={screenShare ? 'Stop Presenting' : 'Share Screen'}
          >
            {screenShare ? <ScreenShareOff size={20} /> : <ScreenShare size={20} />}
          </MeetControlBtn>

          {/* Raise Hand */}
          <MeetControlBtn
            onClick={() => setHandRaised(h => !h)}
            active={handRaised}
            label={handRaised ? 'Lower Hand (H)' : 'Raise Hand (H)'}
          >
            <Hand size={20} color={handRaised ? '#F9AB00' : undefined} />
          </MeetControlBtn>

          {/* Emoji Reactions */}
          <MeetControlBtn
            onClick={() => setShowReactionsTray(t => !t)}
            active={showReactionsTray}
            label="Reactions"
          >
            <Smile size={20} />
          </MeetControlBtn>

          {/* Leave / End Meeting (Google Meet Red Pill) */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, marginLeft: 8 }}>
            <button
              onClick={() => setShowLeaveModal(true)}
              style={{
                width: 60,
                height: 48,
                borderRadius: 24,
                backgroundColor: '#EA4335',
                border: 'none',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                boxShadow: '0 2px 8px rgba(234, 67, 53, 0.4)',
              }}
              onMouseEnter={e => ((e.currentTarget as HTMLElement).style.transform = 'scale(1.05)')}
              onMouseLeave={e => ((e.currentTarget as HTMLElement).style.transform = 'scale(1)')}
              title={isInstructor ? 'End or Leave Session' : 'Leave Call'}
            >
              <PhoneOff size={20} />
            </button>
            <span style={{ fontSize: '0.64rem', color: '#F28B82', fontWeight: 700, userSelect: 'none' }}>
              {isInstructor ? 'End Call' : 'Leave'}
            </span>
          </div>
        </div>

        {/* Right: Drawer Toggles */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 160, justifyContent: 'flex-end' }}>
          {/* Chat Drawer Toggle */}
          <MeetControlBtn
            onClick={() => {
              setSidePanelOpen(open => (activeTab === 'chat' ? !open : true));
              setActiveTab('chat');
              setUnreadCount(0);
            }}
            active={sidePanelOpen && activeTab === 'chat'}
            badge={!sidePanelOpen && unreadCount > 0 ? unreadCount : undefined}
            label="Chat (C)"
          >
            <MessageSquare size={19} />
          </MeetControlBtn>

          {/* People Drawer Toggle */}
          <MeetControlBtn
            onClick={() => {
              setSidePanelOpen(open => (activeTab === 'people' ? !open : true));
              setActiveTab('people');
            }}
            active={sidePanelOpen && activeTab === 'people'}
            badge={handsRaisedQueue.length > 0 ? `✋ ${handsRaisedQueue.length}` : undefined}
            label="People (P)"
          >
            <Users size={19} />
          </MeetControlBtn>

          {/* Host Controls for Faculty */}
          {isInstructor && (
            <MeetControlBtn
              onClick={() => {
                setSidePanelOpen(open => (activeTab === 'host' ? !open : true));
                setActiveTab('host');
              }}
              active={sidePanelOpen && activeTab === 'host'}
              label="Host Controls"
            >
              <ShieldCheck size={19} color="#8AB4F8" />
            </MeetControlBtn>
          )}
        </div>
      </footer>

      {/* ── LEAVE / END CALL CONFIRMATION MODAL ── */}
      {showLeaveModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.7)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10000,
          }}
          onClick={() => setShowLeaveModal(false)}
        >
          <div
            style={{
              backgroundColor: '#28292C',
              border: '1px solid #3C4043',
              borderRadius: 16,
              padding: '28px',
              maxWidth: 420,
              width: '90%',
              textAlign: 'center',
              boxShadow: '0 16px 48px rgba(0,0,0,0.6)',
            }}
            onClick={e => e.stopPropagation()}
          >
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                backgroundColor: 'rgba(234, 67, 53, 0.15)',
                border: '1px solid #EA4335',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
              }}
            >
              <AlertTriangle size={26} color="#EA4335" />
            </div>

            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#E8EAED', marginBottom: 8 }}>
              {isInstructor ? 'End Meeting for Everyone?' : 'Leave Live Classroom?'}
            </h3>

            <p style={{ fontSize: '0.85rem', color: '#9AA0A6', lineHeight: 1.5, marginBottom: 24 }}>
              {isInstructor
                ? 'Ending the meeting will disconnect all participating candidates and stop the cloud lecture recording.'
                : 'Your attendance and participation time have been securely recorded in the course log. You can rejoin at any time while the room remains active.'}
            </p>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
              <button
                onClick={() => setShowLeaveModal(false)}
                style={{
                  padding: '10px 20px',
                  borderRadius: 8,
                  backgroundColor: '#3C4043',
                  border: 'none',
                  color: '#E8EAED',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>

              <button
                onClick={() => {
                  setShowLeaveModal(false);
                  setCurrentPage(isInstructor ? 'teacher-studio' : 'learner-dashboard');
                }}
                style={{
                  padding: '10px 22px',
                  borderRadius: 8,
                  backgroundColor: '#EA4335',
                  border: 'none',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '0.86rem',
                  cursor: 'pointer',
                }}
              >
                {isInstructor ? 'End for All' : 'Leave Classroom'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
