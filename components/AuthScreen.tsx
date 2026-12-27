import React, { useEffect, useRef, useState } from 'react';
import {
  Crown,
  Shield,
  Globe,
  AlertTriangle,
  Clock,
  RefreshCw,
  Camera,
  User,
  Check,
  Sparkles,
} from 'lucide-react';
import { api, ApiError, BanInfo, setAuthToken } from '../services/api';
import {
  consumeGoogleRedirectResult,
  initGoogleOneTap,
  isEmbeddedAndroidWebView,
  loadCloudUserAccountSafe,
  loadCloudUserMedia,
  loadCloudUserRooms,
  signInWithGoogle,
  signInWithGoogleIdToken,
  syncCloudUserAccount,
  syncCloudUserMedia,
  syncCloudUserRoom,
} from '../services/firebase';
import { compressImageToCloudDataUrl } from '../utils/imagePicker';
import { COUNTRIES, UserProfile } from '../types';

interface AuthScreenProps {
  onAuthenticated: (user: UserProfile, ownedItemIds?: string[]) => void;
  onOpenAdminPanel: () => void;
  blockedInfo?: BanInfo | null;
  onRetryDeviceResume?: () => Promise<void> | void;
}

interface PendingNewAccount {
  token: string;
  user: UserProfile;
  ownedItemIds: string[];
  firebaseUid: string;
  firebaseEmail: string;
}

function formatCountdown(ms: number): string {
  if (ms <= 0) return '00h 00m 00s';
  const totalSec = Math.floor(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Invalid image file.'));
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        const maxSide = 512;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthenticated,
  onOpenAdminPanel,
  blockedInfo,
  onRetryDeviceResume,
}) => {
  const [pendingRefUid, setPendingRefUid] = useState<string>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromUrl = (params.get('ref') || '').trim();
      if (fromUrl) {
        window.localStorage.setItem('rumi_pending_ref_uid', fromUrl);
        return fromUrl;
      }
      return (window.localStorage.getItem('rumi_pending_ref_uid') || '').trim();
    } catch {
      return '';
    }
  });

  const [googleLoading, setGoogleLoading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [error, setError] = useState('');
  const [localBan, setLocalBan] = useState<BanInfo | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // New-user onboarding profile setup state
  const [pendingNewAccount, setPendingNewAccount] = useState<PendingNewAccount | null>(null);
  const [setupName, setSetupName] = useState('');
  const [setupGender, setSetupGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [setupCountry, setSetupCountry] = useState('Pakistan');
  const [setupAvatarPreview, setSetupAvatarPreview] = useState('');
  const [setupAvatarDataUrl, setSetupAvatarDataUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeBan = localBan || blockedInfo || null;

  useEffect(() => {
    if (!activeBan?.bannedUntil) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeBan?.bannedUntil]);

  const inAndroidWebView = isEmbeddedAndroidWebView();

  const completeFirebaseAuth = async (
    firebaseUser: { uid: string; email: string | null; displayName: string | null; photoURL: string | null },
    idToken: string
  ) => {
    const [cloudRead, cloudRooms, cloudMedia] = await Promise.all([
      loadCloudUserAccountSafe(firebaseUser.uid, 2),
      loadCloudUserRooms(firebaseUser.uid).catch(() => []),
      loadCloudUserMedia(firebaseUser.uid).catch(() => ({ avatar: null, roomCover: null, items: [] })),
    ]);

    if (!cloudRead.ok) {
      throw new Error('Could not verify your saved cloud account due to weak internet. Please tap Sign In again to protect your ID & coins.');
    }
    const cloudSnapshot = cloudRead.snapshot;

    const result = await api.firebaseLogin({
      idToken,
      referrerUid: pendingRefUid || undefined,
      cloudSnapshot: cloudSnapshot ? { ...cloudSnapshot } : null,
      cloudRooms: cloudRooms.map((r) => ({ ...r })),
      cloudAvatarMedia: cloudMedia.avatar
        ? { dataUrl: cloudMedia.avatar.dataUrl, updatedAtMs: cloudMedia.avatar.updatedAtMs }
        : null,
      cloudRoomCoverMedia: cloudMedia.roomCover
        ? {
            roomId: cloudMedia.roomCover.targetId,
            dataUrl: cloudMedia.roomCover.dataUrl,
            updatedAtMs: cloudMedia.roomCover.updatedAtMs,
          }
        : null,
    });

    try {
      const startedAtMs = Date.now();
      const syncRes = await syncCloudUserAccount(
        firebaseUser.uid,
        result.user,
        result.ownedItemIds || [],
        { force: true, fallbackEmail: firebaseUser.email || '' }
      );
      if (syncRes.synced) {
        setAuthToken(result.token);
        api.ackCloudSync(syncRes.syncedAtMs || Date.now(), startedAtMs).catch(() => undefined);
      }
      if (result.ownedRoom) {
        await syncCloudUserRoom(
          result.ownedRoom,
          firebaseUser.uid,
          result.user.originalUniqueUid || result.user.uniqueUid,
          { force: true }
        );
      }
      // Back up already-live local /uploads/... Profile DP or Room DP if not backed up in cloud yet
      if (!cloudMedia.avatar && result.user?.avatarUrl?.startsWith('/uploads/')) {
        compressImageToCloudDataUrl(result.user.avatarUrl, { maxDimension: 420, maxChars: 175000 })
          .then((compact) => {
            if (compact) {
              return syncCloudUserMedia({
                ownerFirebaseUid: firebaseUser.uid,
                kind: 'avatar',
                targetId: firebaseUser.uid,
                dataUrl: compact,
              });
            }
            return false;
          })
          .catch(() => undefined);
      }
      const ownedRoomId = String(result.ownedRoom?.id || result.ownedRoom?.roomId || '');
      const ownedRoomCover = String(result.ownedRoom?.coverUrl || '');
      if (!cloudMedia.roomCover && ownedRoomId && ownedRoomCover.startsWith('/uploads/rooms/')) {
        compressImageToCloudDataUrl(ownedRoomCover, { maxDimension: 560, maxChars: 215000 })
          .then((compact) => {
            if (compact) {
              return syncCloudUserMedia({
                ownerFirebaseUid: firebaseUser.uid,
                kind: 'room_cover',
                targetId: ownedRoomId,
                dataUrl: compact,
              });
            }
            return false;
          })
          .catch(() => undefined);
      }
    } catch {
      // Background sync will retry automatically
    }

    try {
      if (result.user?.email) {
        window.localStorage.setItem('rumi_last_login_email', result.user.email);
      }
    } catch {
      // ignore
    }

    if (result.isNewAccount && pendingRefUid) {
      try {
        window.localStorage.removeItem('rumi_pending_ref_uid');
      } catch {
        // ignore
      }
      setPendingRefUid('');
    }

    setAuthToken(result.token);

    if (result.isNewAccount) {
      setPendingNewAccount({
        token: result.token,
        user: result.user,
        ownedItemIds: result.ownedItemIds || [],
        firebaseUid: firebaseUser.uid,
        firebaseEmail: firebaseUser.email || result.user.email || '',
      });
      setSetupName(result.user.username || firebaseUser.displayName || '');
      const initialGender =
        result.user.gender === 'Female'
          ? 'Female'
          : result.user.gender === 'Other'
          ? 'Other'
          : 'Male';
      setSetupGender(initialGender);
      setSetupCountry(result.user.country || 'Pakistan');
      setSetupAvatarPreview(result.user.avatarUrl || firebaseUser.photoURL || '');
      setSetupAvatarDataUrl(null);
      return;
    }

    onAuthenticated(result.user, result.ownedItemIds || []);
  };

  const handleGoogleIdTokenCredential = async (googleIdToken: string) => {
    setError('');
    setLocalBan(null);
    setGoogleLoading(true);
    try {
      const { firebaseUser, idToken } = await signInWithGoogleIdToken(googleIdToken);
      await completeFirebaseAuth(firebaseUser, idToken);
    } catch (err) {
      if (err instanceof ApiError && err.banInfo) {
        setLocalBan(err.banInfo);
      }
      setError(err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  // Auto-handle redirect sign-in return, Google One Tap 1-tap phone Gmail chooser, and native APK bridge
  useEffect(() => {
    if (pendingNewAccount) return;

    let active = true;
    consumeGoogleRedirectResult()
      .then(async (redirected) => {
        if (!active || !redirected) return;
        setGoogleLoading(true);
        try {
          await completeFirebaseAuth(redirected.firebaseUser, redirected.idToken);
        } catch (err) {
          if (err instanceof ApiError && err.banInfo) setLocalBan(err.banInfo);
          setError(err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.');
        } finally {
          if (active) setGoogleLoading(false);
        }
      })
      .catch(() => undefined);

    const stopOneTap = initGoogleOneTap((googleIdToken) => {
      if (active) void handleGoogleIdTokenCredential(googleIdToken);
    });

    const w = window as unknown as {
      rumiGoogleSignInWithIdToken?: (token: string) => void;
    };
    w.rumiGoogleSignInWithIdToken = (token: string) => {
      if (active && token) void handleGoogleIdTokenCredential(token);
    };

    return () => {
      active = false;
      stopOneTap();
      delete w.rumiGoogleSignInWithIdToken;
    };
  }, [pendingNewAccount]);

  const handleGoogleSignIn = async () => {
    setError('');
    setLocalBan(null);
    setGoogleLoading(true);
    try {
      // If wrapped inside an Android APK that provides a native Google Sign-In bridge, invoke it directly!
      const androidBridge = (window as unknown as {
        AndroidGoogleSignIn?: { startSignIn?: () => void };
        Android?: { startGoogleSignIn?: () => void };
      });
      if (typeof androidBridge.AndroidGoogleSignIn?.startSignIn === 'function') {
        androidBridge.AndroidGoogleSignIn.startSignIn();
        return;
      }
      if (typeof androidBridge.Android?.startGoogleSignIn === 'function') {
        androidBridge.Android.startGoogleSignIn();
        return;
      }

      const { firebaseUser, idToken } = await signInWithGoogle();
      await completeFirebaseAuth(firebaseUser, idToken);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/redirect-started') {
        return;
      }
      if (err instanceof ApiError && err.banInfo) {
        setLocalBan(err.banInfo);
      }
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Google sign-in popup was closed. Please try again.');
      } else if (code === 'auth/popup-blocked') {
        setError('Browser blocked the Google sign-in popup. Please allow popups for this site and tap again.');
      } else if (code === 'auth/unauthorized-domain') {
        setError('Google sign-in domain is initializing. Please refresh and try again.');
      } else {
        setError(err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleOpenInChromeForOneTap = () => {
    try {
      const url = new URL(window.location.href);
      const intentUrl = `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${url.protocol.replace(':', '')};package=com.android.chrome;end`;
      window.location.href = intentUrl;
    } catch {
      // ignore
    }
  };

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (JPG, PNG, or WebP).');
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file);
      setSetupAvatarPreview(compressed);
      setSetupAvatarDataUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load profile photo.');
    }
  };

  const handleCompleteProfileSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingNewAccount) return;
    const cleanName = setupName.trim();
    if (cleanName.length < 2) {
      setError('Please enter an ID Name with at least 2 characters.');
      return;
    }

    setError('');
    setSavingProfile(true);
    try {
      setAuthToken(pendingNewAccount.token);
      let latestUser = pendingNewAccount.user;

      if (setupAvatarDataUrl) {
        const avatarRes = await api.uploadAvatar(setupAvatarDataUrl);
        if (avatarRes?.user) {
          latestUser = avatarRes.user;
        }
        compressImageToCloudDataUrl(setupAvatarDataUrl, { maxDimension: 420, maxChars: 175000 })
          .then((compact) => {
            if (compact) {
              return syncCloudUserMedia({
                ownerFirebaseUid: pendingNewAccount.firebaseUid,
                kind: 'avatar',
                targetId: pendingNewAccount.firebaseUid,
                dataUrl: compact,
                force: true,
              });
            }
            return false;
          })
          .catch(() => undefined);
      }

      const profileRes = await api.updateProfile({
        username: cleanName,
        bio: latestUser.bio || 'New on RUMI STAR!',
        country: setupCountry,
        language: latestUser.language || 'Urdu',
        gender: setupGender,
        age: latestUser.age || 24,
      });
      if (profileRes?.user) {
        latestUser = profileRes.user;
      }

      // Immediately save updated profile (Name, Gender, Country, Avatar) to Cloud Firestore
      try {
        await syncCloudUserAccount(
          pendingNewAccount.firebaseUid,
          latestUser,
          pendingNewAccount.ownedItemIds,
          { force: true, fallbackEmail: pendingNewAccount.firebaseEmail }
        );
      } catch {
        // App.tsx background sync will retry automatically
      }

      onAuthenticated(latestUser, pendingNewAccount.ownedItemIds);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save your profile. Please try again.');
    } finally {
      setSavingProfile(false);
    }
  };

  const msLeft = activeBan?.bannedUntil ? Math.max(0, activeBan.bannedUntil - nowMs) : 0;
  const expiredAndReady = Boolean(activeBan?.bannedUntil && msLeft <= 0);

  return (
    <div className="min-h-[100dvh] malik-bg flex items-center justify-center px-4 py-8 relative overflow-hidden">
      {/* RUMI STAR Cosmic Dragon Ambient Backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src="/assets/backgrounds/rumi_dragon_cosmic.jpg"
          alt=""
          aria-hidden="true"
          className="w-full h-full object-cover opacity-25 scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#090316]/75 via-[#110528]/80 to-[#090316]/95" />
        <div className="absolute -top-24 left-1/3 -translate-x-1/2 w-[520px] h-[360px] rounded-full bg-fuchsia-600/20 blur-[130px]" />
        <div className="absolute bottom-0 right-1/4 w-[380px] h-[340px] rounded-full bg-amber-500/12 blur-[120px]" />
      </div>

      <div className="w-full max-w-5xl relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Desktop Website Hero Column */}
        <div className="hidden lg:flex lg:col-span-6 flex-col gap-5 pr-4">
          <div className="inline-flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-[0.2em]">
            <Crown className="w-4 h-4" />
            <span>Live Social Voice Lounges</span>
          </div>
          <div className="flex items-center gap-4">
            <img
              src="/assets/logos/rumi_star_flame.jpg"
              alt="RUMI STAR"
              className="w-20 h-20 rounded-3xl object-cover border-2 border-amber-400/75 shadow-[0_0_30px_rgba(251,191,36,0.4)]"
            />
            <h1 className="font-display text-4xl xl:text-5xl font-black tracking-tight text-white leading-tight">
              RUMI <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-orange-500 bg-clip-text text-transparent">STAR</span>
            </h1>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed max-w-md">
            Host live multi-mic voice rooms, send 3D animated gifts, compete in PK arenas, unlock SVIP 1–7 frames, and connect across desktop and mobile browsers on RUMI STAR.
          </p>
          <div className="grid grid-cols-2 gap-3 pt-2 max-w-md text-xs">
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
              <div className="font-bold text-white">Live Multi-Mic Lounges</div>
              <div className="text-slate-400 mt-0.5">Real-time voice seats, host controls &amp; custom themes</div>
            </div>
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
              <div className="font-bold text-white">3D Gifts &amp; SVIP 1–7</div>
              <div className="text-slate-400 mt-0.5">Animated profile frames, leaderboards &amp; room games</div>
            </div>
          </div>
        </div>

        {/* Auth Card Column */}
        <div className="lg:col-span-6 w-full max-w-md mx-auto bg-[#150a28]/90 backdrop-blur-xl border border-amber-400/20 rounded-3xl p-6 shadow-2xl shadow-purple-950/60">
          {pendingNewAccount ? (
            /* New Google User Profile Setup Step */
            <div>
              <div className="flex flex-col items-center text-center mb-5">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 text-[11px] font-bold mb-2">
                  <Sparkles className="w-3.5 h-3.5" />
                  Permanent ID: {pendingNewAccount.user.uniqueUid}
                </div>
                <h2 className="font-display text-2xl font-black tracking-tight bg-gradient-to-r from-amber-200 via-white to-amber-300 bg-clip-text text-transparent">
                  Complete Your Profile
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Set your ID Name, Gender, Country &amp; Profile Photo before entering RUMI STAR
                </p>
              </div>

              {error && (
                <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-medium">
                  {error}
                </div>
              )}

              <form onSubmit={handleCompleteProfileSetup} className="space-y-4">
                {/* Profile Photo Picker */}
                <div className="flex flex-col items-center">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-24 h-24 rounded-full p-[2px] bg-gradient-to-tr from-amber-400 via-fuchsia-500 to-purple-600 shadow-lg shadow-fuchsia-600/30 block group"
                    >
                      <div className="w-full h-full rounded-full overflow-hidden bg-[#1e1036] flex items-center justify-center">
                        {setupAvatarPreview ? (
                          <img
                            src={setupAvatarPreview}
                            alt="Profile preview"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <User className="w-10 h-10 text-slate-400" />
                        )}
                      </div>
                      <span className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-amber-400 text-black flex items-center justify-center shadow-md border-2 border-[#150a28] group-hover:scale-105 transition">
                        <Camera className="w-4 h-4" />
                      </span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarFileChange}
                      className="hidden"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-2 text-xs font-bold text-amber-300 hover:text-amber-200 transition"
                  >
                    Change Profile Photo
                  </button>
                </div>

                {/* ID Name */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-amber-400" /> ID Name
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={32}
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    placeholder="Enter your display name"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-fuchsia-500"
                  />
                </div>

                {/* Gender */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Gender
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['Male', 'Female', 'Other'] as const).map((g) => {
                      const active = setupGender === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setSetupGender(g)}
                          className={`py-2.5 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                            active
                              ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 border-fuchsia-400 text-white shadow-md'
                              : 'bg-black/40 border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          {active && <Check className="w-3.5 h-3.5" />}
                          <span>{g}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Country */}
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-fuchsia-400" /> Country
                  </label>
                  <select
                    value={setupCountry}
                    onChange={(e) => setSetupCountry(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/10 text-sm text-white focus:outline-none focus:border-fuchsia-500"
                  >
                    {COUNTRIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c} className="bg-[#16091e]">
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-fuchsia-600 via-purple-600 to-amber-500 font-display font-bold text-sm text-white shadow-lg shadow-fuchsia-600/25 hover:brightness-110 active:scale-[0.99] transition disabled:opacity-50"
                >
                  {savingProfile ? 'Saving Profile...' : 'Save & Enter RUMI STAR'}
                </button>
              </form>
            </div>
          ) : (
            /* Gmail / Google Only Sign-In Screen */
            <div>
              {/* Brand Header */}
              <div className="flex flex-col items-center text-center mb-6">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-500 to-fuchsia-600 p-[2px] shadow-lg shadow-amber-500/35 mb-3 overflow-hidden">
                  <img
                    src="/assets/logos/rumi_star_flame.jpg"
                    alt="RUMI STAR"
                    className="w-full h-full rounded-[14px] object-cover"
                  />
                </div>
                <div className="lg:hidden inline-flex items-center gap-1.5 text-amber-400 text-[10px] font-bold uppercase tracking-[0.2em] mb-1">
                  <Crown className="w-3.5 h-3.5" />
                  Live Social Voice Lounges
                </div>
                <h2 className="font-display text-2xl font-black tracking-tight bg-gradient-to-r from-amber-200 via-white to-amber-300 bg-clip-text text-transparent">
                  RUMI STAR
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Multi-mic voice rooms, PK battles, virtual gifts &amp; private messaging
                </p>
              </div>

              {activeBan && (
                <div className="mb-4 p-3.5 rounded-2xl bg-rose-500/20 border border-rose-400/50 text-rose-100 text-xs space-y-2 shadow-lg">
                  <div className="flex items-start gap-2 font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                    <div>
                      <div className="text-rose-200 font-black uppercase tracking-wide text-[11px]">
                        User ID Blocked — Room Entry Disabled
                      </div>
                      <div className="text-white/95 mt-0.5">{activeBan.reason}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-rose-300/20 text-[11px]">
                    <span className="flex items-center gap-1 text-amber-200 font-bold">
                      <Clock className="w-3.5 h-3.5" />
                      {activeBan.bannedUntil > 0
                        ? expiredAndReady
                          ? 'Block timer finished!'
                          : `Auto-unblock in ${formatCountdown(msLeft)}`
                        : activeBan.remainingText || 'Manual Admin unblock required'}
                    </span>
                    {onRetryDeviceResume && (
                      <button
                        type="button"
                        onClick={() => {
                          setLocalBan(null);
                          setError('');
                          onRetryDeviceResume();
                        }}
                        className="px-2.5 py-1 rounded-full bg-amber-400 text-black font-extrabold text-[10px] flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Check Unblock
                      </button>
                    )}
                  </div>
                </div>
              )}

              {pendingRefUid && (
                <div className="mb-4 px-3 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center justify-between">
                  <span>Invite Link Active (Inviter ID: {pendingRefUid})</span>
                  <span className="text-[10px] text-emerald-300">🪙 7 Lakh Bonus</span>
                </div>
              )}

              {error && (
                <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs font-medium">
                  {error}
                </div>
              )}

              {/* Real Firebase Google / Gmail Sign-In Only */}
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={googleLoading}
                  className="w-full py-3.5 px-4 rounded-2xl bg-white text-slate-900 font-bold text-sm shadow-lg shadow-black/30 hover:bg-amber-50 active:scale-[0.99] transition flex items-center justify-center gap-2.5 disabled:opacity-60"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                    />
                  </svg>
                  <span>{googleLoading ? 'Signing in with Google...' : 'Continue with Google (Gmail)'}</span>
                </button>
                {inAndroidWebView && (
                  <button
                    type="button"
                    onClick={handleOpenInChromeForOneTap}
                    className="w-full py-2.5 px-3.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 font-bold text-xs transition"
                  >
                    1-Tap Phone Gmail Login (Open via Chrome)
                  </button>
                )}
                <p className="text-[11px] text-center text-emerald-300/90 leading-relaxed">
                  Login sirf aapke Gmail (Google) account se hota hai — aapka real ID, Level, Coins &amp; SVIP hamesha save rehta hai.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
