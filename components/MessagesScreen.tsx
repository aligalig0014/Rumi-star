import React, { useEffect, useState, useRef } from 'react';
import {
  Send,
  ArrowLeft,
  Check,
  X,
  SquarePen,
  Mic,
  Image as ImageIcon,
  Square,
  Lock,
  Play,
  Pause,
} from 'lucide-react';
import { api } from '../services/api';
import { wsClient } from '../services/wsClient';
import {
  MessageThread,
  PrivateMessage,
  FriendRequestItem,
  UserProfile,
  CompactUser,
} from '../types';
import { VideoVipFrame, CustomUidPlate } from './VideoVipFrame';
import { readImageFileAsDataUrl } from '../utils/imagePicker';

interface MessagesScreenProps {
  currentUserId: string;
  currentUserSvipLevel?: number;
  initialPeerId?: string | null;
  initialSubTab?: 'chats' | 'friends' | 'requests' | 'notifications';
  onClearInitialPeer: () => void;
  onNotificationsRead: () => void;
}

const VoiceMessageBubble: React.FC<{
  mediaUrl: string;
  durationSec?: number;
  mine: boolean;
}> = ({ mediaUrl, durationSec = 0, mine }) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [totalSec, setTotalSec] = useState(Math.max(1, Number(durationSec || 0)));

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      void el.play().catch(() => {});
    }
  };

  const fmt = (sec: number) => {
    const s = Math.max(0, Math.round(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  };

  return (
    <div className="flex items-center gap-2.5 min-w-[168px]">
      <audio
        ref={audioRef}
        src={mediaUrl}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentSec(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setTotalSec(Math.round(d));
        }}
        onTimeUpdate={(e) => {
          setCurrentSec(e.currentTarget.currentTime || 0);
        }}
        className="hidden"
      />
      <button
        type="button"
        onClick={togglePlay}
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition ${
          mine
            ? 'bg-white/25 hover:bg-white/35 text-white'
            : 'bg-blue-600 hover:bg-blue-700 text-white'
        }`}
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-0.5 h-4">
          {[35, 70, 50, 90, 60, 80, 45, 75, 55, 85, 40, 65].map((h, i) => (
            <span
              key={i}
              style={{ height: `${h}%` }}
              className={`w-1 rounded-full transition-opacity ${
                mine ? 'bg-white/85' : 'bg-blue-500/80'
              } ${playing ? 'animate-pulse' : 'opacity-75'}`}
            />
          ))}
        </div>
        <div className={`text-[10px] font-bold mt-0.5 tabular-nums ${mine ? 'text-blue-100' : 'text-slate-500'}`}>
          🎤 {playing ? `${fmt(currentSec)} / ${fmt(totalSec)}` : fmt(totalSec)}
        </div>
      </div>
    </div>
  );
};

export const MessagesScreen: React.FC<MessagesScreenProps> = ({
  currentUserId,
  currentUserSvipLevel = 0,
  initialPeerId,
  initialSubTab = 'chats',
  onClearInitialPeer,
  onNotificationsRead,
}) => {
  const [tab, setTab] = useState<'chats' | 'friends' | 'requests'>(
    initialSubTab === 'notifications' ? 'chats' : initialSubTab
  );
  const [threads, setThreads] = useState<MessageThread[]>([]);
  const [friends, setFriends] = useState<CompactUser[]>([]);
  const [activePeerId, setActivePeerId] = useState<string | null>(initialPeerId || null);
  const [activePeer, setActivePeer] = useState<UserProfile | null>(null);
  const [messages, setMessages] = useState<PrivateMessage[]>([]);
  const [text, setText] = useState('');

  const [requests, setRequests] = useState<FriendRequestItem[]>([]);
  const endRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [mediaNotice, setMediaNotice] = useState<string>('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingStartRef = useRef<number>(0);
  const recordingCanceledRef = useRef<boolean>(false);

  const canSendMedia = Number(currentUserSvipLevel || 0) >= 1;

  const showMediaNotice = (msg: string) => {
    setMediaNotice(msg);
    window.setTimeout(() => {
      setMediaNotice((curr) => (curr === msg ? '' : curr));
    }, 3500);
  };

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        recordingCanceledRef.current = true;
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      recordingStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    setTab(initialSubTab === 'notifications' ? 'chats' : initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (initialPeerId) {
      setTab('chats');
      setActivePeerId(initialPeerId);
      onClearInitialPeer();
    }
  }, [initialPeerId, onClearInitialPeer]);

  const loadAll = async () => {
    try {
      const [tRes, fRes] = await Promise.all([
        api.getMessageThreads(),
        api.getFriendRequests(),
      ]);
      setThreads(tRes.threads);
      setRequests(fRes.incoming);
      setFriends(fRes.friends || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadAll();
    const offDm = wsClient.on('dm:new', (payload) => {
      const data = payload as { message: PrivateMessage };
      if (
        activePeerId &&
        (data.message.sender_id === activePeerId || data.message.receiver_id === activePeerId)
      ) {
        setMessages((prev) =>
          prev.some((m) => m.id === data.message.id) ? prev : [...prev, data.message]
        );
      }
      loadAll();
    });

    const offNotif = wsClient.on('notification:new', () => {
      loadAll();
    });

    return () => {
      offDm();
      offNotif();
    };
  }, [activePeerId]);

  useEffect(() => {
    if (!activePeerId) return;
    api
      .getMessagesWithUser(activePeerId)
      .then((res) => {
        setMessages(res.messages);
        setActivePeer(res.peer);
        loadAll();
        onNotificationsRead();
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePeerId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePeerId || !text.trim()) return;
    const msgText = text.trim();
    setText('');
    try {
      const res = await api.sendDirectMessage(activePeerId, msgText);
      setMessages((prev) => [...prev, res.message]);
      loadAll();
    } catch {
      setText(msgText);
    }
  };

  const handlePhotoButtonClick = () => {
    if (!canSendMedia) {
      showMediaNotice('SVIP 1 open hone par aap Inbox me Photo aur Voice Message send kar sakte hain!');
      return;
    }
    photoInputRef.current?.click();
  };

  const handlePhotoFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePeerId) return;
    if (!canSendMedia) {
      showMediaNotice('SVIP 1+ required to send photos in Inbox.');
      return;
    }
    setUploadingPhoto(true);
    try {
      const dataUrl = await readImageFileAsDataUrl(file, { maxDimension: 960, quality: 0.82 });
      const res = await api.sendDirectMessage(activePeerId, '📷 Photo', {
        messageType: 'image',
        mediaUrl: dataUrl,
      });
      setMessages((prev) => [...prev, res.message]);
      loadAll();
    } catch (err) {
      showMediaNotice(err instanceof Error ? err.message : 'Unable to send photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const cleanupRecordingTracks = () => {
    if (recordingTimerRef.current) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    recordingStreamRef.current?.getTracks().forEach((t) => t.stop());
    recordingStreamRef.current = null;
    mediaRecorderRef.current = null;
    setRecordingVoice(false);
    setRecordingSeconds(0);
  };

  const handleStartVoiceRecord = async () => {
    if (!activePeerId) return;
    if (!canSendMedia) {
      showMediaNotice('SVIP 1 open hone par aap Inbox me Voice Message aur Photo send kar sakte hain!');
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showMediaNotice('Voice recording is not supported on this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recordingStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      recordingChunksRef.current = [];
      recordingCanceledRef.current = false;
      recordingStartRef.current = Date.now();
      setRecordingSeconds(0);
      setRecordingVoice(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordingChunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const peerForSend = activePeerId;
        const canceled = recordingCanceledRef.current;
        const durationSec = Math.max(1, Math.round((Date.now() - recordingStartRef.current) / 1000));
        const mime = recorder.mimeType || preferredMime || 'audio/webm';
        const blob = new Blob(recordingChunksRef.current, { type: mime });
        cleanupRecordingTracks();

        if (canceled || !peerForSend || blob.size < 200) return;

        const reader = new FileReader();
        reader.onloadend = async () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (!dataUrl.startsWith('data:audio/')) {
            showMediaNotice('Voice message could not be encoded.');
            return;
          }
          try {
            const res = await api.sendDirectMessage(peerForSend, `🎤 Voice (${durationSec}s)`, {
              messageType: 'voice',
              mediaUrl: dataUrl,
              durationSec,
            });
            setMessages((prev) => [...prev, res.message]);
            loadAll();
          } catch (err) {
            showMediaNotice(err instanceof Error ? err.message : 'Unable to send voice message');
          }
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      recordingTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordingStartRef.current) / 1000);
        setRecordingSeconds(elapsed);
        if (elapsed >= 60 && mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 300);
    } catch {
      cleanupRecordingTracks();
      showMediaNotice('Microphone permission allow karein voice message record karne ke liye.');
    }
  };

  const handleStopAndSendVoice = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      recordingCanceledRef.current = false;
      mediaRecorderRef.current.stop();
    }
  };

  const handleCancelVoice = () => {
    recordingCanceledRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecordingTracks();
    }
  };

  const handleFriendRespond = async (requestId: string, action: 'accept' | 'decline') => {
    try {
      await api.respondFriendRequest(requestId, action);
      setRequests((prev) => prev.filter((r) => r.id !== requestId));
      loadAll();
    } catch {
      // ignore
    }
  };

  if (tab === 'chats' && activePeerId) {
    const isOfficialRumiStar = activePeerId === 'u_rumi_official';
    return (
      <div className="flex flex-col h-[calc(100vh-8.5rem)] max-w-4xl mx-auto bg-white border border-blue-200 rounded-3xl overflow-hidden shadow-lg text-slate-900">
        <div className="px-4 py-3 border-b border-blue-200/80 flex items-center gap-3 bg-[#F4F8FF]">
          <button
            type="button"
            onClick={() => setActivePeerId(null)}
            className="p-1.5 rounded-xl bg-white border border-blue-200 hover:bg-blue-50 text-blue-700"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          {activePeer && (
            <>
              <VideoVipFrame
                src={activePeer.avatarUrl}
                name={activePeer.username}
                svipLevel={activePeer.svipLevel}
                vipLevel={activePeer.vipLevel}
                equippedFrame={activePeer.equippedFrame}
                selectedFrameId={activePeer.selectedFrameId}
                frameEquipped={activePeer.frameEquipped}
                size="xs"
                showBadge={false}
              />
              <div>
                <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <span>{activePeer.username}</span>
                  {isOfficialRumiStar && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black text-[9px] font-black uppercase">
                      Official
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                  {isOfficialRumiStar ? (
                    <span>Official RUMI STAR Notifications & Alerts</span>
                  ) : (
                    <>
                      <CustomUidPlate uid={activePeer.uniqueUid} isCustomUid={activePeer.isCustomUid} size="xs" />
                      <span>• {activePeer.country}</span>
                    </>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-gradient-to-b from-[#FAFBFD] to-[#F2F6FF]">
          {messages.length === 0 ? (
            <div className="text-center text-xs text-slate-500 py-10">
              {isOfficialRumiStar
                ? 'No official notifications from RUMI STAR yet.'
                : `Start a private conversation with ${activePeer?.username || 'this user'}.`}
            </div>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === currentUserId;
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm shadow-sm whitespace-pre-line ${
                      mine
                        ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white rounded-br-sm'
                        : isOfficialRumiStar
                        ? 'bg-white border border-amber-300/80 text-slate-800 rounded-bl-sm'
                        : 'bg-white border border-blue-200/80 text-slate-800 rounded-bl-sm'
                    }`}
                  >
                    {m.message_type === 'image' && m.media_url ? (
                      <button
                        type="button"
                        onClick={() => setLightboxImage(m.media_url || null)}
                        className="block overflow-hidden rounded-xl border border-white/20"
                      >
                        <img
                          src={m.media_url}
                          alt="Photo message"
                          className="max-w-[220px] max-h-[240px] object-cover rounded-xl"
                        />
                      </button>
                    ) : m.message_type === 'voice' && m.media_url ? (
                      <VoiceMessageBubble
                        mediaUrl={m.media_url}
                        durationSec={m.duration_sec}
                        mine={mine}
                      />
                    ) : (
                      <div>{m.message}</div>
                    )}
                    {m.created_at && (
                      <div className={`text-[9.5px] mt-1 ${mine ? 'text-blue-100' : 'text-slate-400'}`}>
                        {new Date(m.created_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {mediaNotice && (
          <div className="px-3.5 py-2 bg-amber-50 border-t border-amber-200 text-amber-800 text-xs font-bold flex items-center justify-between gap-2">
            <span>{mediaNotice}</span>
            <button
              type="button"
              onClick={() => setMediaNotice('')}
              className="p-0.5 rounded-full hover:bg-amber-200/60 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isOfficialRumiStar ? (
          <div className="px-4 py-3 border-t border-blue-200/80 bg-[#F4F8FF] text-center text-[11px] font-semibold text-slate-500">
            Official notifications from RUMI STAR appear here automatically.
          </div>
        ) : recordingVoice ? (
          <div className="p-3 border-t border-rose-200 bg-rose-50 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-3 h-3 rounded-full bg-rose-500 animate-ping" />
              <span className="text-sm font-extrabold text-rose-700 tabular-nums">
                Recording Voice... 0:{String(recordingSeconds).padStart(2, '0')}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancelVoice}
                className="px-3 py-1.5 rounded-full bg-white border border-rose-200 text-xs font-bold text-rose-600 hover:bg-rose-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStopAndSendVoice}
                className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-extrabold shadow flex items-center gap-1.5 hover:brightness-110"
              >
                <Square className="w-3 h-3 fill-current" />
                Send Voice
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSend} className="p-2.5 sm:p-3 border-t border-blue-200/80 flex items-center gap-1.5 sm:gap-2 bg-[#F4F8FF]">
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoFileSelected}
              className="hidden"
            />
            <button
              type="button"
              onClick={handlePhotoButtonClick}
              disabled={uploadingPhoto}
              title={canSendMedia ? 'Send Photo' : 'SVIP 1+ required to send photos'}
              className={`relative p-2.5 rounded-full border transition shrink-0 ${
                canSendMedia
                  ? 'bg-white border-blue-200 text-blue-600 hover:bg-blue-50'
                  : 'bg-slate-100 border-slate-200 text-slate-400'
              }`}
              aria-label="Send Photo"
            >
              <ImageIcon className="w-4 h-4" />
              {!canSendMedia && (
                <Lock className="w-2.5 h-2.5 text-amber-500 absolute -top-0.5 -right-0.5 bg-white rounded-full" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleStartVoiceRecord()}
              title={canSendMedia ? 'Record Voice Message' : 'SVIP 1+ required to send voice messages'}
              className={`relative p-2.5 rounded-full border transition shrink-0 ${
                canSendMedia
                  ? 'bg-white border-blue-200 text-emerald-600 hover:bg-emerald-50'
                  : 'bg-slate-100 border-slate-200 text-slate-400'
              }`}
              aria-label="Record Voice Message"
            >
              <Mic className="w-4 h-4" />
              {!canSendMedia && (
                <Lock className="w-2.5 h-2.5 text-amber-500 absolute -top-0.5 -right-0.5 bg-white rounded-full" />
              )}
            </button>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={uploadingPhoto ? 'Sending photo...' : 'Write a private message...'}
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-full bg-white border border-blue-200 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              className="p-2.5 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-sm hover:brightness-110 shrink-0"
              aria-label="Send DM"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}

        {lightboxImage && (
          <div
            onClick={() => setLightboxImage(null)}
            className="fixed inset-0 z-[120] bg-black/90 flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 text-white flex items-center justify-center"
              aria-label="Close photo preview"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxImage}
              alt="Full photo"
              className="max-w-full max-h-[85vh] object-contain rounded-2xl shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-16 relative text-slate-900">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="font-display text-lg font-extrabold text-slate-900">Messages</h1>
      </div>

      {/* 3-Tab Pill Bar: Chat | Friends | Requests */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-white border border-blue-200 shadow-sm">
        <button
          type="button"
          onClick={() => setTab('chats')}
          className={`py-2 rounded-xl text-xs font-extrabold transition ${
            tab === 'chats'
              ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow'
              : 'text-slate-600 hover:text-blue-700'
          }`}
        >
          Chat
        </button>
        <button
          type="button"
          onClick={() => setTab('friends')}
          className={`py-2 rounded-xl text-xs font-extrabold transition ${
            tab === 'friends'
              ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow'
              : 'text-slate-600 hover:text-blue-700'
          }`}
        >
          Friends ({friends.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('requests')}
          className={`py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 transition ${
            tab === 'requests'
              ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow'
              : 'text-slate-600 hover:text-blue-700'
          }`}
        >
          Requests
          {requests.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-[10px] text-white">
              {requests.length}
            </span>
          )}
        </button>
      </div>

      {tab === 'chats' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {threads.length === 0 ? (
            <div className="md:col-span-2 p-8 rounded-2xl bg-white border border-blue-200 text-center text-xs text-slate-600 shadow-sm">
              No direct chats yet. Visit Friends or tap a user profile to start chatting.
            </div>
          ) : (
            threads.map((t) => {
              const isOfficial = t.user.id === 'u_rumi_official';
              return (
                <button
                  key={t.user.id}
                  type="button"
                  onClick={() => setActivePeerId(t.user.id)}
                  className={`w-full p-3.5 rounded-2xl border shadow-sm flex items-center gap-3 text-left transition ${
                    isOfficial
                      ? 'bg-gradient-to-r from-amber-50/90 via-white to-blue-50/60 hover:from-amber-100/70 border-amber-300/90'
                      : 'bg-white hover:bg-blue-50/75 border-blue-200/80'
                  }`}
                >
                  <VideoVipFrame
                    src={t.user.avatar_url}
                    name={t.user.username}
                    svipLevel={t.user.svip_level}
                    vipLevel={t.user.vip_level}
                    equippedFrame={t.user.equipped_frame}
                    selectedFrameId={t.user.selected_frame_id}
                    frameEquipped={t.user.frame_equipped !== 0}
                    size="xs"
                    showBadge={false}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-slate-900 truncate flex items-center gap-1.5">
                        <span className="truncate">{t.user.username}</span>
                        {isOfficial && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-400 text-black text-[9px] font-black uppercase shrink-0">
                            Official
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] text-slate-500 shrink-0">
                        {t.lastAt
                          ? new Date(t.lastAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : ''}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-xs text-slate-600 truncate">
                        {t.lastMessage || `Tap to chat with ${t.user.username}`}
                      </span>
                      {t.unreadCount > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center shrink-0">
                          {t.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}

      {tab === 'friends' && (
        <div className="space-y-2">
          {friends.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white border border-blue-200 text-center text-xs text-slate-600 shadow-sm">
              Add friends from Discover or Voice Rooms to message them quickly here.
            </div>
          ) : (
            friends.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setTab('chats');
                  setActivePeerId(f.id);
                }}
                className="w-full p-3 rounded-2xl bg-white hover:bg-blue-50/75 border border-blue-200/80 shadow-sm flex items-center justify-between text-left"
              >
                <div className="flex items-center gap-3">
                  <VideoVipFrame
                    src={f.avatar_url}
                    name={f.username}
                    svipLevel={f.svip_level}
                    vipLevel={f.vip_level}
                    equippedFrame={f.equipped_frame}
                    selectedFrameId={f.selected_frame_id}
                    frameEquipped={f.frame_equipped !== 0}
                    size="xs"
                    showBadge={false}
                  />
                  <div>
                    <div className="text-sm font-bold text-slate-900">{f.username}</div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                      <CustomUidPlate uid={f.unique_uid} size="xs" />
                      <span>• {f.country}</span>
                    </div>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-full bg-gradient-to-r from-blue-600 to-sky-500 text-xs font-bold text-white shadow-sm">
                  Chat
                </span>
              </button>
            ))
          )}
        </div>
      )}

      {tab === 'requests' && (
        <div className="space-y-2.5">
          {requests.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white border border-blue-200 text-center text-xs text-slate-600 shadow-sm">
              No pending friend requests right now.
            </div>
          ) : (
            requests.map((r) => (
              <div
                key={r.id}
                className="p-3.5 rounded-2xl bg-white border border-blue-200/80 shadow-sm flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <VideoVipFrame
                    src={r.avatar_url}
                    name={r.username}
                    svipLevel={r.svip_level}
                    vipLevel={r.vip_level}
                    equippedFrame={r.equipped_frame}
                    frameEquipped={r.frame_equipped !== 0}
                    size="xs"
                    showBadge={false}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">{r.username}</div>
                    <div className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap mt-0.5">
                      <CustomUidPlate uid={r.unique_uid} size="xs" />
                      <span>• Lv.{r.user_level}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleFriendRespond(r.id, 'accept')}
                    className="p-2 rounded-full bg-emerald-500 text-white hover:bg-emerald-600 shadow-sm"
                    aria-label="Accept friend request"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleFriendRespond(r.id, 'decline')}
                    className="p-2 rounded-full bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100"
                    aria-label="Decline friend request"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Floating Compose Button */}
      {tab === 'chats' && threads[0] && (
        <button
          type="button"
          onClick={() => setActivePeerId(threads[0].user.id)}
          className="fixed bottom-20 md:bottom-6 right-5 w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-sky-500 text-white shadow-xl shadow-blue-500/35 flex items-center justify-center hover:brightness-110 transition"
          aria-label="Start Chat"
          title="Start Chat"
        >
          <SquarePen className="w-5 h-5" />
        </button>
      )}
    </div>
  );
};
