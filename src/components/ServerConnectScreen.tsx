import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Monitor,
  QrCode,
  Server,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  authenticateByName,
  authenticateWithQuickConnect,
  getSavedServers,
  initiateQuickConnect,
  persistSession,
  pingJellyfinServer,
  pollQuickConnect,
  removeServerBookmark,
  saveServerBookmark,
} from '../services/jellyfinApi';
import type {
  JellyfinPublicSystemInfo,
  JellyfinQuickConnectResult,
  JellyfinSession,
  SavedServerBookmark,
} from '../types/jellyfin';
import type { AppEdition } from '../utils/appEdition';
import { CreatorCredit } from './CreatorCredit';

const BRAND_LOGO_SRC = '/assets/aistudio/file_00000000fa948211ad3ddc31e46a5f66_08b77206.png';

interface ValidatedServer {
  serverUrl: string;
  useProxy: boolean;
  info: JellyfinPublicSystemInfo;
  quickConnectEnabled: boolean;
}

interface ServerConnectScreenProps {
  edition: AppEdition;
  onChangeEdition: (next: AppEdition) => void;
  onAuthenticated: (session: JellyfinSession, rememberMe: boolean) => void;
  onEnterPreview: () => void;
  onCancel?: () => void;
  prefillUsername?: string;
  prefillServerUrl?: string;
}

export function ServerConnectScreen({
  edition,
  onChangeEdition,
  onAuthenticated,
  onEnterPreview,
  onCancel,
  prefillUsername,
  prefillServerUrl,
}: ServerConnectScreenProps) {
  const [savedServers, setSavedServers] = useState<SavedServerBookmark[]>(() => getSavedServers());
  const [serverInput, setServerInput] = useState(
    () => prefillServerUrl ?? savedServers[0]?.url ?? ''
  );

  // Step 1: Server validation -> Step 2: Choose Username/Password OR Link with Code
  const [step, setStep] = useState<'server' | 'auth'>('server');
  const [validatedServer, setValidatedServer] = useState<ValidatedServer | null>(null);
  const [authMethod, setAuthMethod] = useState<'password' | 'code'>('password');

  const [username, setUsername] = useState(() => prefillUsername ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [showForgotHint, setShowForgotHint] = useState(false);

  const [quickConnect, setQuickConnect] = useState<JellyfinQuickConnectResult | null>(null);
  const [qcLoading, setQcLoading] = useState(false);
  const qcTimerRef = useRef<number | null>(null);
  const swipeStartXRef = useRef<number | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopQuickConnectPolling = useCallback(() => {
    if (qcTimerRef.current) {
      window.clearInterval(qcTimerRef.current);
      qcTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopQuickConnectPolling();
  }, [stopQuickConnectPolling]);

  const completeSignIn = useCallback(
    async (session: JellyfinSession, serverInfo: JellyfinPublicSystemInfo) => {
      setSavedServers(
        saveServerBookmark({
          url: session.serverUrl,
          serverName: serverInfo.ServerName,
          lastUsername: session.userName,
          lastConnectedAt: new Date().toISOString(),
        })
      );
      if (rememberMe) {
        await persistSession(session);
      }
      onAuthenticated(session, rememberMe);
    },
    [onAuthenticated, rememberMe]
  );

  const beginQuickConnectFor = useCallback(
    async (server: ValidatedServer) => {
      if (!server.quickConnectEnabled) {
        setError('Link with Code is not enabled on this server. Sign in with Username & Password.');
        setAuthMethod('password');
        return;
      }

      stopQuickConnectPolling();
      setError(null);
      setAuthMethod('code');
      setQcLoading(true);
      setQuickConnect(null);

      try {
        const result = await initiateQuickConnect(server.serverUrl, server.useProxy);
        setQuickConnect(result);

        qcTimerRef.current = window.setInterval(async () => {
          try {
            const status = await pollQuickConnect(server.serverUrl, result.Secret, server.useProxy);
            if (status.Authenticated) {
              stopQuickConnectPolling();
              const session = await authenticateWithQuickConnect(
                server.serverUrl,
                result.Secret,
                server.info,
                server.useProxy
              );
              await completeSignIn(session, server.info);
            }
          } catch {
            // Keep polling until approved
          }
        }, 3000);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not generate a link code.');
        setAuthMethod('password');
      } finally {
        setQcLoading(false);
      }
    },
    [completeSignIn, stopQuickConnectPolling]
  );

  const validateAndProceed = useCallback(
    async (rawAddress: string, presetUser?: string) => {
      const trimmed = rawAddress.trim();
      if (!trimmed) {
        setError('Enter your server address to continue.');
        return;
      }

      setBusy(true);
      setError(null);
      try {
        const result = await pingJellyfinServer(trimmed);
        setServerInput(result.serverUrl);
        setValidatedServer(result);
        setStep('auth');
        setQuickConnect(null);
        stopQuickConnectPolling();

        if (presetUser) {
          setUsername(presetUser);
        } else {
          const matchingBookmark = savedServers.find((s) => s.url === result.serverUrl);
          if (matchingBookmark?.lastUsername && !username) {
            setUsername(matchingBookmark.lastUsername);
          }
        }

        // TV edition defaults directly to Link with Code when supported (remote friendly); Mobile defaults to Password
        if (edition === 'tv' && result.quickConnectEnabled && !presetUser) {
          void beginQuickConnectFor(result);
        } else {
          setAuthMethod('password');
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to reach that server. Check the address and try again.'
        );
      } finally {
        setBusy(false);
      }
    },
    [beginQuickConnectFor, edition, savedServers, stopQuickConnectPolling, username]
  );

  // If switching to another user from "Who's Watching?", auto-validate the known server and jump to auth
  useEffect(() => {
    if (prefillServerUrl && prefillUsername) {
      void validateAndProceed(prefillServerUrl, prefillUsername);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleServerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await validateAndProceed(serverInput);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validatedServer) {
      setStep('server');
      return;
    }
    setError(null);
    setShowForgotHint(false);

    if (!username.trim()) {
      setError('Enter your username.');
      return;
    }

    setBusy(true);
    try {
      const session = await authenticateByName(
        validatedServer.serverUrl,
        username,
        password,
        validatedServer.info,
        validatedServer.useProxy
      );
      await completeSignIn(session, validatedServer.info);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const startQuickConnectMode = async () => {
    if (!validatedServer) return;
    await beginQuickConnectFor(validatedServer);
  };

  const handleSwitchToPassword = () => {
    stopQuickConnectPolling();
    setAuthMethod('password');
    setError(null);
  };

  const handleBackToServer = () => {
    stopQuickConnectPolling();
    setStep('server');
    setAuthMethod('password');
    setQuickConnect(null);
    setError(null);
  };

  const handleSwipeStart = (clientX: number) => {
    swipeStartXRef.current = clientX;
  };

  const handleSwipeEnd = (clientX: number) => {
    if (swipeStartXRef.current === null) return;
    const delta = clientX - swipeStartXRef.current;
    swipeStartXRef.current = null;
    if (step === 'auth' && authMethod === 'password' && delta > 36) {
      void startQuickConnectMode();
    } else if (step === 'auth' && authMethod === 'code' && delta < -36) {
      handleSwitchToPassword();
    }
  };

  const formattedCode = quickConnect?.Code
    ? quickConnect.Code.replace(/(.{3})(.{3})/, '$1 $2')
    : '';

  return (
    <div className="midnight-brick-bg relative min-h-screen w-full flex flex-col items-center justify-between px-4 py-8 sm:py-10 overflow-hidden select-none">
      {/* Overhead Architectural Wall Sconce Fixture casting warm light down onto card */}
      <div className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center">
        <div className="w-36 sm:w-44 h-9 rounded-b-lg bg-gradient-to-b from-[#161B26] via-[#262C38] to-[#11151E] border-x border-b border-white/15 shadow-2xl flex items-end justify-center pb-1.5">
          <div className="w-24 sm:w-28 h-2.5 rounded-full bg-[#FFF4D6] shadow-[0_6px_32px_12px_rgba(255,214,138,0.65)]" />
        </div>
        <div
          className="w-[340px] sm:w-[440px] h-40 -mt-1 opacity-85"
          style={{
            background:
              'radial-gradient(ellipse 60% 85% at 50% 0%, rgba(255, 224, 158, 0.34) 0%, rgba(255, 200, 120, 0.08) 48%, transparent 80%)',
          }}
        />
      </div>

      {/* Top Spacer */}
      <div className="h-4 shrink-0" aria-hidden="true" />

      {/* Center Content Stack */}
      <div className="relative z-20 w-full flex flex-col items-center my-auto py-4">
        {/* Updated KochappiMovies Brand Logo */}
        <div className="mb-4 flex items-center justify-center">
          <img
            src={BRAND_LOGO_SRC}
            alt="KochappiMovies"
            referrerPolicy="no-referrer"
            className="h-12 sm:h-14 w-auto object-contain drop-shadow-[0_6px_22px_rgba(0,0,0,0.75)]"
          />
        </div>

        {/* Separate TV Version / Mobile Version Switcher */}
        <div className="mb-5 inline-flex items-center gap-1 p-1 rounded-full bg-[#07142B]/85 backdrop-blur-xl border border-white/15 shadow-lg">
          <button
            type="button"
            data-focusable="true"
            onClick={() => onChangeEdition('tv')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              edition === 'tv'
                ? 'bg-gradient-to-r from-[#00B4FF] to-[#00E5B4] text-[#04111E] shadow-sm'
                : 'text-[#A8C4E0] hover:text-white'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
            <span>TV Version</span>
          </button>
          <button
            type="button"
            data-focusable="true"
            onClick={() => onChangeEdition('mobile')}
            className={`min-h-[36px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
              edition === 'mobile'
                ? 'bg-gradient-to-r from-[#00B4FF] to-[#00E5B4] text-[#04111E] shadow-sm'
                : 'text-[#A8C4E0] hover:text-white'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mobile Version</span>
          </button>
        </div>

        {/* Main Frosted Glass Card (Exact Midnight Reference Proportions & Glow) */}
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-[420px] rounded-[22px] bg-gradient-to-b from-[#0E1E38]/82 via-[#08152B]/88 to-[#051024]/92 backdrop-blur-2xl border border-[#24A9FF]/40 shadow-[0_0_50px_rgba(0,145,255,0.22),0_28px_60px_rgba(0,0,0,0.75)] px-7 py-8 sm:px-9 sm:py-9 overflow-hidden"
        >
          {/* Top warm lamp edge sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-56 h-[2px] bg-gradient-to-r from-transparent via-[#FFE8B6]/80 to-transparent"
          />

          {onCancel && (
            <button
              type="button"
              data-focusable="true"
              onClick={onCancel}
              className="absolute top-4 right-4 min-h-[40px] px-3 text-xs font-medium text-[#7AA7D6] hover:text-white transition-colors rounded-lg cursor-pointer"
            >
              Back
            </button>
          )}

          <AnimatePresence mode="wait">
            {step === 'server' ? (
              /* STEP 1: Ask ONLY for Server Details */
              <motion.div
                key="server-step"
                initial={{ opacity: 0, x: -18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                <h1 className="font-display text-center text-3xl sm:text-[38px] font-bold tracking-tight bg-gradient-to-r from-[#00B8FF] via-[#00E1C6] to-[#00F59B] bg-clip-text text-transparent mb-2">
                  Connect Server
                </h1>
                <p className="text-center text-xs sm:text-[13px] text-[#A8BCD6] mb-7">
                  Enter your server address to verify and sign in.
                </p>

                <form onSubmit={handleServerSubmit} className="space-y-4">
                  <div className="relative">
                    <Server
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-[#00C4FF]"
                      aria-hidden="true"
                    />
                    <input
                      id="server-address-input"
                      type="text"
                      inputMode="url"
                      autoComplete="url"
                      data-focusable="true"
                      data-auto-focus="true"
                      placeholder="Server URL (e.g. http://ip:8096)"
                      value={serverInput}
                      onChange={(e) => setServerInput(e.target.value)}
                      className="w-full min-h-[52px] pl-12 pr-5 py-3 rounded-full bg-[#091830]/65 border border-white/25 text-[15px] text-white placeholder:text-white/60 focus:outline-none focus:border-[#00C4FF] transition-colors"
                    />
                  </div>

                  {savedServers.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <p className="text-[11px] font-medium text-[#7EA2C8] px-1">Saved Servers</p>
                      <div className="flex flex-wrap items-center gap-2">
                        {savedServers.map((bookmark) => (
                          <div
                            key={bookmark.url}
                            className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] border border-white/12 pl-3.5 pr-1.5 py-1 text-xs text-[#C7DCF4]"
                          >
                            <button
                              type="button"
                              data-focusable="true"
                              onClick={() => void validateAndProceed(bookmark.url)}
                              className="hover:text-white transition-colors cursor-pointer truncate max-w-[190px]"
                            >
                              {bookmark.serverName}
                            </button>
                            <button
                              type="button"
                              onClick={() => setSavedServers(removeServerBookmark(bookmark.url))}
                              aria-label={`Remove ${bookmark.serverName}`}
                              className="p-1 text-white/40 hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-500/15 border border-red-400/35 px-4 py-2.5 text-xs leading-relaxed text-red-200"
                    >
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    data-focusable="true"
                    className="w-full min-h-[52px] mt-1 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#00B4FF] via-[#00DEC4] to-[#00F59B] hover:brightness-110 active:scale-[0.99] disabled:opacity-65 text-[#04111E] font-display font-bold text-base shadow-[0_6px_28px_rgba(0,222,196,0.38)] transition-all cursor-pointer"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                        <span>Validating Server…</span>
                      </>
                    ) : (
                      <span>Continue</span>
                    )}
                  </button>
                </form>

                <div className="mt-6 text-center text-xs sm:text-[13px] text-[#B8C7DD]">
                  <span>Want to look around first? </span>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={onEnterPreview}
                    className="font-semibold text-[#00EAAC] hover:text-[#4EFFC9] transition-colors cursor-pointer"
                  >
                    Preview App
                  </button>
                </div>
              </motion.div>
            ) : authMethod === 'password' ? (
              /* STEP 2A: Validated Server -> Username & Password Login + Option to Link with Code */
              <motion.div
                key="auth-password-pane"
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              >
                {/* Validated Server Indicator & Back to Step 1 */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2 mb-5 rounded-full bg-white/[0.05] border border-[#00DFC2]/25 text-xs">
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={handleBackToServer}
                    className="inline-flex items-center gap-1.5 text-[#9DC3E6] hover:text-white transition-colors min-w-0 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 text-[#00C4FF] shrink-0" aria-hidden="true" />
                    <span className="truncate font-medium text-white">
                      {validatedServer?.info.ServerName ?? 'Server Connected'}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={handleBackToServer}
                    className="text-[#00E5B4] hover:text-white font-semibold shrink-0 cursor-pointer"
                  >
                    Change
                  </button>
                </div>

                {/* Gradient Login Title */}
                <h1 className="font-display text-center text-4xl sm:text-[42px] font-bold tracking-tight bg-gradient-to-r from-[#00B8FF] via-[#00E1C6] to-[#00F59B] bg-clip-text text-transparent mb-5">
                  Login
                </h1>

                {/* Explicit Choice Between Password & Link with Code */}
                <div className="grid grid-cols-2 gap-1.5 p-1 mb-5 rounded-full bg-[#061329]/80 border border-white/12">
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={handleSwitchToPassword}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#00B4FF] to-[#00E5B4] text-[#04111E] text-xs font-bold cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Password</span>
                  </button>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => void startQuickConnectMode()}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-[#A8C4E0] hover:text-white transition-colors cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Link with Code</span>
                  </button>
                </div>

                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  {/* Rounded Username Input */}
                  <div className="relative">
                    <User
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-[#00C4FF]"
                      aria-hidden="true"
                    />
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      data-focusable="true"
                      data-auto-focus="true"
                      placeholder="Username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full min-h-[52px] pl-12 pr-5 py-3 rounded-full bg-[#091830]/65 border border-white/25 text-[15px] text-white placeholder:text-white/65 focus:outline-none focus:border-[#00C4FF] transition-colors"
                    />
                  </div>

                  {/* Rounded Password Input with Mint Lock + Cyan Eye Toggle */}
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-[18px] w-[18px] text-[#00E8A4]"
                      aria-hidden="true"
                    />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      data-focusable="true"
                      placeholder="Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full min-h-[52px] pl-12 pr-12 py-3 rounded-full bg-[#091830]/65 border border-white/25 text-[15px] text-white placeholder:text-white/65 focus:outline-none focus:border-[#00E8A4] transition-colors"
                    />
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#00D0E8] hover:text-white transition-colors cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                      ) : (
                        <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {/* Remember Me + Forgot Password Row */}
                  <div className="flex items-center justify-between gap-2 pt-0.5 px-1 text-xs sm:text-[13px]">
                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => setRememberMe((prev) => !prev)}
                      className="inline-flex items-center gap-2.5 min-h-[40px] text-[#DCE6F5] hover:text-white cursor-pointer"
                    >
                      <span
                        className={`h-4 w-4 rounded-[4px] border flex items-center justify-center transition-colors ${
                          rememberMe
                            ? 'bg-[#00DFC2] border-[#00DFC2] text-[#04101D]'
                            : 'border-white/50 bg-transparent'
                        }`}
                      >
                        {rememberMe && <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />}
                      </span>
                      <span>Remember me</span>
                    </button>

                    <button
                      type="button"
                      data-focusable="true"
                      onClick={() => setShowForgotHint((prev) => !prev)}
                      className="min-h-[40px] text-[#17B8FF] hover:text-[#5AD2FF] font-medium transition-colors cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>

                  {showForgotHint && (
                    <p className="rounded-xl bg-[#0C2142]/80 border border-[#00B8FF]/25 px-3.5 py-2.5 text-xs text-[#B7D8F7] leading-relaxed">
                      Passwords are managed on {validatedServer?.info.ServerName ?? 'your server'}.
                      Ask your server admin to reset it, or use Link with Code below.
                    </p>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-500/15 border border-red-400/35 px-4 py-2.5 text-xs leading-relaxed text-red-200"
                    >
                      {error}
                    </div>
                  )}

                  {/* Signature Cyan-to-Mint Gradient Login Pill Button */}
                  <button
                    type="submit"
                    disabled={busy}
                    data-focusable="true"
                    className="w-full min-h-[52px] mt-1 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#00B4FF] via-[#00DEC4] to-[#00F59B] hover:brightness-110 active:scale-[0.99] disabled:opacity-65 text-[#04111E] font-display font-bold text-base shadow-[0_6px_28px_rgba(0,222,196,0.38)] transition-all cursor-pointer"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                        <span>Signing in…</span>
                      </>
                    ) : (
                      <span>Login</span>
                    )}
                  </button>
                </form>

                {/* Exact Reference Footer: SWIPE FOR CODE >>> */}
                <div
                  onPointerDown={(e) => handleSwipeStart(e.clientX)}
                  onPointerUp={(e) => handleSwipeEnd(e.clientX)}
                  className="mt-6 pt-1"
                >
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => void startQuickConnectMode()}
                    className="group w-full min-h-[44px] flex items-center justify-center gap-3 text-xs font-semibold tracking-[0.18em] text-[#45C7F2] hover:text-white transition-colors cursor-pointer"
                  >
                    <span className="h-[1.5px] w-14 bg-gradient-to-r from-transparent via-[#00C4FF]/80 to-[#00DFC2]" />
                    <span className="whitespace-nowrap">SWIPE FOR CODE</span>
                    <span className="h-[1.5px] w-5 bg-[#00DFC2]/70" />
                    <span className="inline-flex items-center -space-x-1.5 text-[#00F0A4] group-hover:translate-x-1 transition-transform">
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      <ChevronRight className="h-4 w-4 opacity-85" aria-hidden="true" />
                      <ChevronRight className="h-4 w-4 opacity-65" aria-hidden="true" />
                    </span>
                  </button>
                </div>
              </motion.div>
            ) : (
              /* STEP 2B: Validated Server -> Link with Code (Quick Connect) */
              <motion.div
                key="auth-code-pane"
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 18 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                onPointerDown={(e) => handleSwipeStart(e.clientX)}
                onPointerUp={(e) => handleSwipeEnd(e.clientX)}
                className="text-center space-y-5"
              >
                {/* Validated Server Indicator */}
                <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-full bg-white/[0.05] border border-[#00DFC2]/25 text-xs">
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={handleBackToServer}
                    className="inline-flex items-center gap-1.5 text-[#9DC3E6] hover:text-white transition-colors min-w-0 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 text-[#00C4FF] shrink-0" aria-hidden="true" />
                    <span className="truncate font-medium text-white">
                      {validatedServer?.info.ServerName ?? 'Server Connected'}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={handleBackToServer}
                    className="text-[#00E5B4] hover:text-white font-semibold shrink-0 cursor-pointer"
                  >
                    Change
                  </button>
                </div>

                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight bg-gradient-to-r from-[#00B8FF] via-[#00E1C6] to-[#00F59B] bg-clip-text text-transparent">
                  Link with Code
                </h1>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#061329]/80 border border-white/12">
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={handleSwitchToPassword}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-full text-xs font-semibold text-[#A8C4E0] hover:text-white transition-colors cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Password</span>
                  </button>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={() => void startQuickConnectMode()}
                    className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#00B4FF] to-[#00E5B4] text-[#04111E] text-xs font-bold cursor-pointer"
                  >
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Link with Code</span>
                  </button>
                </div>

                <p className="text-xs sm:text-sm text-[#B8C7DD] leading-relaxed">
                  Approve this 6-digit code on your phone or browser under{' '}
                  <strong className="text-white font-semibold">
                    {validatedServer?.info.ServerName ?? 'your server'}
                  </strong>{' '}
                  Quick Connect.
                </p>

                <div className="rounded-2xl bg-[#061329]/85 border border-[#00DFC2]/30 py-6 px-4">
                  {qcLoading ? (
                    <div className="py-3 flex items-center justify-center">
                      <Loader2 className="h-7 w-7 animate-spin text-[#00DFC2]" />
                    </div>
                  ) : (
                    <div className="font-mono tabular-nums text-4xl sm:text-5xl font-semibold tracking-[0.24em] text-white">
                      {formattedCode || '--- ---'}
                    </div>
                  )}
                  <p className="text-[11px] text-[#7EA4CB] mt-3">
                    Waiting for approval · Signs in automatically
                  </p>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-500/15 border border-red-400/35 px-4 py-2.5 text-xs leading-relaxed text-red-200"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => void startQuickConnectMode()}
                  className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#00B4FF] via-[#00DEC4] to-[#00F59B] text-[#04111E] font-display font-bold text-sm cursor-pointer"
                >
                  Generate New Code
                </button>

                <button
                  type="button"
                  data-focusable="true"
                  onClick={handleSwitchToPassword}
                  className="group w-full min-h-[44px] flex items-center justify-center gap-2.5 text-xs font-semibold tracking-[0.16em] text-[#45C7F2] hover:text-white transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center -space-x-1.5 text-[#00F0A4] group-hover:-translate-x-1 transition-transform">
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    <ChevronLeft className="h-4 w-4 opacity-80" aria-hidden="true" />
                  </span>
                  <span>USE PASSWORD INSTEAD</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      {/* Footer Credit on Login Page */}
      <footer className="relative z-20 pt-6 pb-2">
        <CreatorCredit />
      </footer>
    </div>
  );
}
