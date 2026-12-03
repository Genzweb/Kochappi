import {
  Check,
  Keyboard,
  LogOut,
  Monitor,
  Palette,
  Server,
  ShieldCheck,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { THEME_LIST, type ThemeId } from '../themes/themes';
import type { JellyfinSession } from '../types/jellyfin';
import type { AppEdition } from '../utils/appEdition';
import { PWAInstallButton } from './PWAInstallButton';
import { resolveProfileAvatarSrc } from './WhoIsWatchingScreen';

interface ServerDrawerProps {
  session: JellyfinSession;
  edition: AppEdition;
  onChangeEdition: (next: AppEdition) => void;
  avatarVersion: number;
  activeThemeId: ThemeId;
  onChangeTheme: (themeId: ThemeId) => void;
  defaultMaxBitrate: number;
  onChangeMaxBitrate: (bitrate: number) => void;
  onOpenWhoIsWatching: () => void;
  onSwitchServer: () => void;
  onSignOut: () => void;
  onClose: () => void;
}

const BITRATE_PRESETS = [
  { label: 'Original / 4K', detail: 'Up to 40 Mbps', value: 40_000_000 },
  { label: '1080p High', detail: '12 Mbps', value: 12_000_000 },
  { label: '720p Mobile', detail: '4 Mbps', value: 4_000_000 },
  { label: 'Data Saver', detail: '1.5 Mbps', value: 1_500_000 },
];

export function ServerDrawer({
  session,
  edition,
  onChangeEdition,
  avatarVersion,
  activeThemeId,
  onChangeTheme,
  defaultMaxBitrate,
  onChangeMaxBitrate,
  onOpenWhoIsWatching,
  onSwitchServer,
  onSignOut,
  onClose,
}: ServerDrawerProps) {
  // Include avatarVersion so switching or uploading a profile photo re-resolves immediately
  const avatarUrl =
    avatarVersion >= 0
      ? resolveProfileAvatarSrc(session, session.userId, session.userPrimaryImageTag)
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Account, themes, and playback settings"
      data-modal-scope="true"
      className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end bg-black/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full md:w-[440px] max-h-[92vh] md:max-h-full overflow-y-auto no-scrollbar rounded-t-3xl md:rounded-none bg-[var(--theme-surface)] border-t md:border-t-0 md:border-l border-white/10 p-6 sm:p-8 flex flex-col justify-between gap-7">
        <div className="space-y-6">
          {/* Mobile grab handle */}
          <div className="md:hidden flex justify-center -mt-2 mb-1">
            <div className="w-10 h-1.5 rounded-full bg-white/25" />
          </div>

          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-bold text-white">Account &amp; Themes</h2>
            <button
              type="button"
              data-focusable="true"
              onClick={onClose}
              aria-label="Close settings panel"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[var(--theme-elevated)] hover:bg-white/15 text-white transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Active Profile & Server Summary */}
          <section className="rounded-2xl bg-[var(--theme-elevated)]/85 border border-white/[0.08] p-4 space-y-3.5">
            <div className="flex items-center gap-3.5">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={session.userName}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-full object-cover shrink-0 border border-white/20"
                />
              ) : (
                <div className="h-12 w-12 rounded-full shrink-0 border border-white/20 bg-white/10 flex items-center justify-center font-display text-lg font-bold text-white uppercase">
                  {session.userName.slice(0, 1)}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-base font-semibold text-white truncate">
                  {session.userName}
                </div>
                <div className="text-xs text-[#9DA3B0] truncate">
                  {session.serverName}
                  {session.mode === 'live' ? ` · v${session.serverVersion}` : ' · Local Preview'}
                </div>
              </div>
            </div>

            <button
              type="button"
              data-focusable="true"
              onClick={onOpenWhoIsWatching}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Users className="h-4 w-4" style={{ color: 'var(--theme-accent)' }} aria-hidden="true" />
              <span>Who&apos;s Watching · Change Profile Photo</span>
            </button>

            {session.serverUrl && (
              <p className="text-xs font-mono text-[#7C889C] truncate pt-2 border-t border-white/[0.06]">
                {session.serverUrl}
              </p>
            )}
          </section>

          {/* Separate TV / Mobile Version Switcher */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-white">App Version</h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-focusable="true"
                onClick={() => onChangeEdition('tv')}
                style={
                  edition === 'tv'
                    ? {
                        borderColor: 'var(--theme-accent)',
                        backgroundColor: 'rgba(255,255,255,0.09)',
                      }
                    : undefined
                }
                className={`min-h-[58px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  edition === 'tv'
                    ? 'text-white'
                    : 'bg-[var(--theme-elevated)]/65 border-white/[0.08] text-[#C8CDD8] hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Monitor className="h-4 w-4" style={{ color: 'var(--theme-accent)' }} />
                  <span>TV Version</span>
                </div>
                <div className="text-[11px] text-[#9DA3B0] mt-1 font-mono">/tv · 10-foot UI</div>
              </button>

              <button
                type="button"
                data-focusable="true"
                onClick={() => onChangeEdition('mobile')}
                style={
                  edition === 'mobile'
                    ? {
                        borderColor: 'var(--theme-accent)',
                        backgroundColor: 'rgba(255,255,255,0.09)',
                      }
                    : undefined
                }
                className={`min-h-[58px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                  edition === 'mobile'
                    ? 'text-white'
                    : 'bg-[var(--theme-elevated)]/65 border-white/[0.08] text-[#C8CDD8] hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Smartphone className="h-4 w-4" style={{ color: 'var(--theme-accent)' }} />
                  <span>Mobile Version</span>
                </div>
                <div className="text-[11px] text-[#9DA3B0] mt-1 font-mono">/mobile · Touch UI</div>
              </button>
            </div>
            <PWAInstallButton edition={edition} />
          </section>

          {/* App Theme Selector (Midnight Default, Netflix, Prime Video, Hulu, HBO Max) */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Palette
                className="h-4 w-4"
                style={{ color: 'var(--theme-accent)' }}
                aria-hidden="true"
              />
              <h3 className="text-sm font-semibold text-white">App Theme</h3>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {THEME_LIST.map((theme) => {
                const selected = activeThemeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    data-focusable="true"
                    onClick={() => onChangeTheme(theme.id)}
                    style={
                      selected
                        ? { borderColor: theme.accent, backgroundColor: 'rgba(255,255,255,0.08)' }
                        : undefined
                    }
                    className={`min-h-[54px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'text-white shadow-lg'
                        : 'bg-[var(--theme-elevated)]/65 border-white/[0.08] text-[#C8CDD8] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        aria-hidden="true"
                        className="h-8 w-8 rounded-full shrink-0 border border-white/25 shadow-inner"
                        style={{
                          background: `linear-gradient(135deg, ${theme.swatchStart} 0%, ${theme.swatchEnd} 100%)`,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{theme.name}</div>
                        <div className="text-[11px] text-[#9DA3B0] truncate">{theme.tagline}</div>
                      </div>
                    </div>
                    {selected && (
                      <span
                        className="h-6 w-6 rounded-full flex items-center justify-center shrink-0"
                        style={{ backgroundColor: theme.accent, color: theme.accentFg }}
                      >
                        <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Default Streaming Quality */}
          <section className="space-y-3 pt-4 border-t border-white/[0.08]">
            <div>
              <h3 className="text-sm font-semibold text-white">Default Streaming Quality</h3>
              <p className="text-xs text-[#9DA3B0] mt-0.5">
                Choose Original for home TV Wi-Fi or lower bitrates for mobile cellular data.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {BITRATE_PRESETS.map((preset) => {
                const selected = defaultMaxBitrate === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    data-focusable="true"
                    onClick={() => onChangeMaxBitrate(preset.value)}
                    style={
                      selected
                        ? {
                            borderColor: 'var(--theme-accent)',
                            backgroundColor: 'rgba(255,255,255,0.09)',
                          }
                        : undefined
                    }
                    className={`min-h-[56px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'text-white'
                        : 'bg-[var(--theme-elevated)]/65 border-white/[0.08] text-[#C8CDD8] hover:border-white/20'
                    }`}
                  >
                    <div className="text-xs font-semibold">{preset.label}</div>
                    <div className="text-[11px] text-[#9DA3B0] mt-0.5 tabular-nums">
                      {preset.detail}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* TV & Mobile Navigation Guide */}
          <section className="pt-4 border-t border-white/[0.08] space-y-2.5">
            <h3 className="text-sm font-semibold text-white">TV &amp; Mobile Controls</h3>
            <div className="space-y-2 text-xs text-[#9DA3B0]">
              <div className="flex items-start gap-2.5">
                <Keyboard
                  className="h-4 w-4 shrink-0 mt-0.5"
                  style={{ color: 'var(--theme-accent)' }}
                  aria-hidden="true"
                />
                <span>
                  <strong className="text-[#F4F4F6] font-medium">TV D-Pad / Arrows:</strong> Move
                  focus across posters, rails, and tabs. Press Enter to open and Escape to go back.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Monitor
                  className="h-4 w-4 shrink-0 mt-0.5"
                  style={{ color: 'var(--theme-accent)' }}
                  aria-hidden="true"
                />
                <span>
                  <strong className="text-[#F4F4F6] font-medium">Player Shortcuts:</strong> Space to
                  play/pause, Left/Right to skip 10s, Up/Down for volume, F for fullscreen.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 mt-0.5"
                  style={{ color: 'var(--theme-accent)' }}
                  aria-hidden="true"
                />
                <span>
                  <strong className="text-[#F4F4F6] font-medium">Auto-Login:</strong> When Remember
                  Me is checked, your session stays encrypted in an HttpOnly cookie across restarts.
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Bottom Actions */}
        <div className="space-y-2.5 pt-4 border-t border-white/[0.08]">
          <button
            type="button"
            data-focusable="true"
            onClick={onSwitchServer}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl theme-cta-btn font-semibold text-sm px-4 py-3 transition-all cursor-pointer"
          >
            <Server className="h-4 w-4" aria-hidden="true" />
            <span>
              {session.mode === 'preview' ? 'Connect Your Server' : 'Switch Server / Account'}
            </span>
          </button>

          {session.mode === 'live' && (
            <button
              type="button"
              data-focusable="true"
              onClick={onSignOut}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--theme-elevated)] hover:bg-white/15 border border-white/10 text-sm font-medium text-[#C8CDD8] hover:text-white px-4 py-3 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
