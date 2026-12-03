import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Loader2,
  Monitor,
  Play,
  QrCode,
  Server,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import {
  authenticateByName,
  authenticateWithQuickConnect,
  getPublicUsers,
  getSavedServers,
  getUserAvatarUrl,
  initiateQuickConnect,
  pingJellyfinServer,
  pollQuickConnect,
  removeServerBookmark,
  saveServerBookmark,
} from '../services/jellyfinApi';
import { PREVIEW_HERO_BACKDROP } from '../services/previewLibrary';
import type {
  JellyfinPublicSystemInfo,
  JellyfinPublicUser,
  JellyfinQuickConnectResult,
  JellyfinSession,
  SavedServerBookmark,
} from '../types/jellyfin';
import { MediaImage } from './MediaImage';

interface ServerConnectScreenProps {
  onAuthenticated: (session: JellyfinSession) => void;
  onEnterPreview: () => void;
  onCancel?: () => void;
}

type AuthTab = 'credentials' | 'quickconnect';

export function ServerConnectScreen({
  onAuthenticated,
  onEnterPreview,
  onCancel,
}: ServerConnectScreenProps) {
  const [savedServers, setSavedServers] = useState<SavedServerBookmark[]>(() => getSavedServers());
  const [serverInput, setServerInput] = useState(() => savedServers[0]?.url ?? '');
  const [step, setStep] = useState<'server' | 'auth'>('server');

  const [verifiedUrl, setVerifiedUrl] = useState('');
  const [verifiedUseProxy, setVerifiedUseProxy] = useState(false);
  const [serverInfo, setServerInfo] = useState<JellyfinPublicSystemInfo | null>(null);
  const [quickConnectAvailable, setQuickConnectAvailable] = useState(false);
  const [publicUsers, setPublicUsers] = useState<JellyfinPublicUser[]>([]);

  const [authTab, setAuthTab] = useState<AuthTab>('credentials');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [quickConnect, setQuickConnect] = useState<JellyfinQuickConnectResult | null>(null);
  const [qcLoading, setQcLoading] = useState(false);
  const qcTimerRef = useRef<number | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Stop Quick Connect polling cleanly on unmount or tab change
  useEffect(() => {
    return () => {
      if (qcTimerRef.current) window.clearInterval(qcTimerRef.current);
    };
  }, []);

  const stopQuickConnectPolling = () => {
    if (qcTimerRef.current) {
      window.clearInterval(qcTimerRef.current);
      qcTimerRef.current = null;
    }
  };

  const handleConnectServer = async (targetUrl?: string) => {
    const raw = (targetUrl ?? serverInput).trim();
    setError(null);
    setBusy(true);
    try {
      const { serverUrl, useProxy, info, quickConnectEnabled } = await pingJellyfinServer(raw);
      setVerifiedUrl(serverUrl);
      setVerifiedUseProxy(useProxy);
      setServerInfo(info);
      setQuickConnectAvailable(quickConnectEnabled);
      setServerInput(serverUrl);

      const bookmark = savedServers.find((s) => s.url === serverUrl);
      if (bookmark?.lastUsername) {
        setUsername(bookmark.lastUsername);
      }

      const users = await getPublicUsers(serverUrl, useProxy);
      setPublicUsers(users);
      setAuthTab(quickConnectEnabled ? 'quickconnect' : 'credentials');
      setStep('auth');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach media server.');
    } finally {
      setBusy(false);
    }
  };

  const startQuickConnect = async () => {
    if (!verifiedUrl || !serverInfo) return;
    stopQuickConnectPolling();
    setError(null);
    setQcLoading(true);
    try {
      const result = await initiateQuickConnect(verifiedUrl, verifiedUseProxy);
      setQuickConnect(result);

      qcTimerRef.current = window.setInterval(async () => {
        try {
          const status = await pollQuickConnect(verifiedUrl, result.Secret, verifiedUseProxy);
          if (status.Authenticated) {
            stopQuickConnectPolling();
            const session = await authenticateWithQuickConnect(
              verifiedUrl,
              result.Secret,
              serverInfo,
              verifiedUseProxy
            );
            setSavedServers(
              saveServerBookmark({
                url: verifiedUrl,
                serverName: serverInfo.ServerName,
                lastUsername: session.userName,
                lastConnectedAt: new Date().toISOString(),
              })
            );
            onAuthenticated(session);
          }
        } catch {
          // Keep polling until code expires or user refreshes
        }
      }, 3000);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Quick Connect could not be started on this server. Try signing in with your username and password.'
      );
      setAuthTab('credentials');
    } finally {
      setQcLoading(false);
    }
  };

  useEffect(() => {
    if (step === 'auth' && authTab === 'quickconnect' && quickConnectAvailable) {
      void startQuickConnect();
    } else {
      stopQuickConnectPolling();
      setQuickConnect(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, authTab, quickConnectAvailable]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedUrl || !serverInfo) return;
    if (!username.trim()) {
      setError('Enter your username.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const session = await authenticateByName(
        verifiedUrl,
        username,
        password,
        serverInfo,
        verifiedUseProxy
      );
      setSavedServers(
        saveServerBookmark({
          url: verifiedUrl,
          serverName: serverInfo.ServerName,
          lastUsername: session.userName,
          lastConnectedAt: new Date().toISOString(),
        })
      );
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveBookmark = (url: string) => {
    setSavedServers(removeServerBookmark(url));
  };

  const formattedCode = quickConnect?.Code
    ? quickConnect.Code.replace(/(.{3})(.{3})/, '$1 $2')
    : '';

  return (
    <div className="min-h-screen bg-[#08090C] text-[#F4F4F6] flex flex-col">
      {/* Main 2-column Cinema Split */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left: Connection Workspace */}
        <section className="lg:col-span-5 xl:col-span-5 flex flex-col justify-between px-6 py-8 sm:px-10 md:px-14 lg:py-12">
          <div>
            {/* Brand Header */}
            <div className="flex items-center justify-between gap-4 mb-10">
              <img
                src="/assets/aistudio/file_000000005c08820895dd51affaca556f_97377975.png"
                alt="KochappiMovies"
                referrerPolicy="no-referrer"
                className="h-11 sm:h-12 w-auto object-contain"
              />
              {onCancel && (
                <button
                  type="button"
                  data-focusable="true"
                  onClick={onCancel}
                  className="min-h-[44px] px-4 py-2 text-sm font-medium text-[#9DA3B0] hover:text-white transition-colors rounded-lg whitespace-nowrap shrink-0"
                >
                  Back
                </button>
              )}
            </div>

            {step === 'server' ? (
              <div className="max-w-md">
                <p className="text-xs font-medium text-[#E5A93B] mb-2">KochappiMovies</p>
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-[1.15] mb-3">
                  Your media library, built for TV and mobile.
                </h1>
                <p className="text-sm sm:text-base text-[#9DA3B0] leading-relaxed mb-8">
                  Connect to your server for Direct Play, adaptive HLS streaming, Quick Connect,
                  and living-room D-pad navigation.
                </p>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleConnectServer();
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="jellyfin-server-url"
                      className="block text-xs font-medium text-[#C8CDD8] mb-2"
                    >
                      Server Address
                    </label>
                    <div className="relative">
                      <Server
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#6B7280]"
                        aria-hidden="true"
                      />
                      <input
                        id="jellyfin-server-url"
                        type="text"
                        inputMode="url"
                        autoComplete="url"
                        data-focusable="true"
                        placeholder="https://media.yourdomain.com or http://server-ip:8096"
                        value={serverInput}
                        onChange={(e) => setServerInput(e.target.value)}
                        className="w-full min-h-[48px] pl-10 pr-4 py-3 rounded-xl bg-[#12141A] border border-white/10 text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[#E5A93B]"
                      />
                    </div>
                    <p className="mt-2 text-xs text-[#6B7280]">
                      Supports HTTPS domains, Tailscale, Cloudflare Tunnel, or local LAN addresses.
                    </p>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-500/10 border border-red-500/25 px-4 py-3 text-xs leading-relaxed text-red-200"
                    >
                      {error}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-3 pt-1">
                    <button
                      type="submit"
                      disabled={busy}
                      data-focusable="true"
                      className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5A93B] hover:bg-[#F0BC58] disabled:opacity-60 text-[#08090C] font-semibold text-sm px-5 py-3 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {busy ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          <span>Connecting</span>
                        </>
                      ) : (
                        <>
                          <span>Connect Server</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      data-focusable="true"
                      onClick={onEnterPreview}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#181B22] hover:bg-[#222630] border border-white/10 text-white font-medium text-sm px-5 py-3 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Play className="h-4 w-4 text-[#E5A93B]" aria-hidden="true" />
                      <span>Preview Interface</span>
                    </button>
                  </div>
                </form>

                {/* Saved Server Bookmarks */}
                {savedServers.length > 0 && (
                  <div className="mt-8 pt-6 border-t border-white/[0.08]">
                    <h2 className="text-xs font-medium text-[#9DA3B0] mb-3">Saved Servers</h2>
                    <div className="space-y-2">
                      {savedServers.map((bookmark) => (
                        <div
                          key={bookmark.url}
                          className="flex items-center justify-between gap-2 rounded-xl bg-[#12141A] border border-white/[0.07] px-3.5 py-2.5"
                        >
                          <button
                            type="button"
                            data-focusable="true"
                            onClick={() => void handleConnectServer(bookmark.url)}
                            className="flex-1 min-h-[40px] text-left rounded-lg px-1 focus:outline-none cursor-pointer"
                          >
                            <div className="text-sm font-medium text-white truncate">
                              {bookmark.serverName}
                            </div>
                            <div className="text-xs text-[#6B7280] truncate">
                              {bookmark.url}
                              {bookmark.lastUsername ? ` · ${bookmark.lastUsername}` : ''}
                            </div>
                          </button>
                          <button
                            type="button"
                            data-focusable="true"
                            onClick={() => handleRemoveBookmark(bookmark.url)}
                            aria-label={`Remove ${bookmark.serverName}`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#6B7280] hover:text-red-400 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="max-w-md">
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => {
                    stopQuickConnectPolling();
                    setStep('server');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-2 min-h-[44px] text-sm font-medium text-[#9DA3B0] hover:text-white mb-4 transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Change Server</span>
                </button>

                <div className="mb-6">
                  <div className="flex items-center gap-2 text-xs text-[#E5A93B] mb-1">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      Connected · Server {serverInfo?.Version}
                    </span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                    {serverInfo?.ServerName}
                  </h1>
                  <p className="text-xs text-[#6B7280] mt-1 truncate">{verifiedUrl}</p>
                </div>

                {/* Auth Mode Segmented Tabs */}
                {quickConnectAvailable && (
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#12141A] border border-white/[0.08] mb-6">
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => setAuthTab('quickconnect')}
                      className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        authTab === 'quickconnect'
                          ? 'bg-[#1F2430] text-white'
                          : 'text-[#9DA3B0] hover:text-white'
                      }`}
                    >
                      <QrCode className="h-4 w-4" aria-hidden="true" />
                      <span>Quick Connect</span>
                    </button>
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => setAuthTab('credentials')}
                      className={`min-h-[44px] inline-flex items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        authTab === 'credentials'
                          ? 'bg-[#1F2430] text-white'
                          : 'text-[#9DA3B0] hover:text-white'
                      }`}
                    >
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>Password</span>
                    </button>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    className="mb-4 rounded-xl bg-red-500/10 border border-red-500/25 px-4 py-3 text-xs leading-relaxed text-red-200"
                  >
                    {error}
                  </div>
                )}

                {authTab === 'quickconnect' && quickConnectAvailable ? (
                  <div className="rounded-2xl bg-[#12141A] border border-white/[0.08] p-6 text-center">
                    <p className="text-xs font-medium text-[#9DA3B0] mb-3">
                      Enter this code on your phone or browser under Quick Connect to sign in
                    </p>
                    {qcLoading ? (
                      <div className="py-8 flex items-center justify-center">
                        <Loader2 className="h-6 w-6 animate-spin text-[#E5A93B]" />
                      </div>
                    ) : (
                      <div className="font-mono tabular-nums text-4xl sm:text-5xl font-medium tracking-[0.22em] text-white py-4">
                        {formattedCode || '--- ---'}
                      </div>
                    )}
                    <p className="text-xs text-[#6B7280] mt-2">
                      Waiting for approval · Refreshes automatically
                    </p>
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => void startQuickConnect()}
                      className="mt-5 min-h-[44px] px-4 py-2 rounded-lg bg-[#181B22] hover:bg-[#222630] text-xs font-medium text-[#C8CDD8] transition-colors cursor-pointer"
                    >
                      Generate New Code
                    </button>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Public User Avatars (ideal for TV one-click selection) */}
                    {publicUsers.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-[#9DA3B0] mb-2.5">Select Profile</p>
                        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
                          {publicUsers.map((user) => {
                            const avatar = getUserAvatarUrl(
                              verifiedUrl,
                              user.Id,
                              user.PrimaryImageTag,
                              verifiedUseProxy
                            );
                            const selected =
                              username.toLowerCase() === user.Name.toLowerCase();
                            return (
                              <button
                                key={user.Id}
                                type="button"
                                data-focusable="true"
                                onClick={() => setUsername(user.Name)}
                                className={`flex flex-col items-center gap-1.5 min-w-[72px] p-2 rounded-xl border transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-[#1B1F29] border-[#E5A93B]'
                                    : 'bg-[#12141A] border-white/[0.07] hover:border-white/20'
                                }`}
                              >
                                {avatar ? (
                                  <img
                                    src={avatar}
                                    alt={user.Name}
                                    referrerPolicy="no-referrer"
                                    className="h-11 w-11 rounded-full object-cover"
                                  />
                                ) : (
                                  <div className="h-11 w-11 rounded-full bg-[#1F2430] flex items-center justify-center text-[#9DA3B0]">
                                    <User className="h-5 w-5" aria-hidden="true" />
                                  </div>
                                )}
                                <span className="text-xs font-medium text-white truncate max-w-[68px]">
                                  {user.Name}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <form onSubmit={handleSignIn} className="space-y-4">
                      <div>
                        <label
                          htmlFor="jf-username"
                          className="block text-xs font-medium text-[#C8CDD8] mb-1.5"
                        >
                          Username
                        </label>
                        <input
                          id="jf-username"
                          type="text"
                          autoComplete="username"
                          data-focusable="true"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="Enter username"
                          className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#12141A] border border-white/10 text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[#E5A93B]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="jf-password"
                          className="block text-xs font-medium text-[#C8CDD8] mb-1.5"
                        >
                          Password
                        </label>
                        <input
                          id="jf-password"
                          type="password"
                          autoComplete="current-password"
                          data-focusable="true"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Leave blank if no password is set"
                          className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#12141A] border border-white/10 text-sm text-white placeholder:text-[#6B7280] focus:outline-none focus:border-[#E5A93B]"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        data-focusable="true"
                        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5A93B] hover:bg-[#F0BC58] disabled:opacity-60 text-[#08090C] font-semibold text-sm px-5 py-3 transition-colors cursor-pointer"
                      >
                        {busy ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            <span>Signing In</span>
                          </>
                        ) : (
                          <span>Sign In to {serverInfo?.ServerName}</span>
                        )}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Quiet Capability Footer */}
          <div className="mt-10 pt-6 border-t border-white/[0.06] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#6B7280]">
            <span className="inline-flex items-center gap-1.5">
              <Monitor className="h-3.5 w-3.5 text-[#9DA3B0]" aria-hidden="true" />
              10-Foot TV Remote
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Smartphone className="h-3.5 w-3.5 text-[#9DA3B0]" aria-hidden="true" />
              Mobile Touch
            </span>
            <span aria-hidden="true">·</span>
            <span>Direct Play &amp; HLS</span>
          </div>
        </section>

        {/* Right: Cinematic Showcase Visual (Matching Split Height) */}
        <section className="hidden lg:block lg:col-span-7 xl:col-span-7 relative min-h-[540px] lg:h-full overflow-hidden border-l border-white/[0.06]">
          <MediaImage
            src={PREVIEW_HERO_BACKDROP}
            alt="Orbital cinema showcase frame"
            loading="eager"
            className="h-full w-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#08090C] via-[#08090C]/35 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#08090C]/80 via-transparent to-transparent" />

          <div className="absolute bottom-12 left-12 right-12 max-w-xl">
            <p className="text-xs font-medium text-[#E5A93B] mb-2">Living Room &amp; Pocket Ready</p>
            <h2 className="font-display text-3xl font-bold tracking-tight text-white mb-3">
              Seamless playback across every screen in your home.
            </h2>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#C8CDD8]">
              <span>Arrow-key D-pad focus</span>
              <span aria-hidden="true">·</span>
              <span>Quick Connect sign-in</span>
              <span aria-hidden="true">·</span>
              <span>Subtitles &amp; audio tracks</span>
              <span aria-hidden="true">·</span>
              <span>Real-time watch sync</span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
