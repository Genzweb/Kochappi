import { Keyboard, LogOut, Monitor, Server, Smartphone, X } from 'lucide-react';
import { getUserAvatarUrl } from '../services/jellyfinApi';
import type { JellyfinSession } from '../types/jellyfin';

interface ServerDrawerProps {
  session: JellyfinSession;
  defaultMaxBitrate: number;
  onChangeMaxBitrate: (bitrate: number) => void;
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
  defaultMaxBitrate,
  onChangeMaxBitrate,
  onSwitchServer,
  onSignOut,
  onClose,
}: ServerDrawerProps) {
  const avatarUrl =
    session.mode === 'live'
      ? getUserAvatarUrl(
          session.serverUrl,
          session.userId,
          session.userPrimaryImageTag,
          session.useProxy
        )
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Server and playback settings"
      data-modal-scope="true"
      className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end bg-black/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full md:w-[420px] max-h-[90vh] md:max-h-full overflow-y-auto no-scrollbar rounded-t-3xl md:rounded-none bg-[#0D0F14] border-t md:border-t-0 md:border-l border-white/10 p-6 sm:p-8 flex flex-col justify-between gap-8">
        <div className="space-y-7">
          {/* Mobile grab handle */}
          <div className="md:hidden flex justify-center -mt-2 mb-2">
            <div className="w-10 h-1.5 rounded-full bg-white/25" />
          </div>

          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-xl font-bold text-white">Server &amp; Preferences</h2>
            <button
              type="button"
              data-focusable="true"
              onClick={onClose}
              aria-label="Close server panel"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#181B22] hover:bg-[#242834] text-white transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Active Session Summary */}
          <section className="rounded-2xl bg-[#12141A] border border-white/[0.08] p-4 space-y-3">
            <div className="flex items-center gap-3.5">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={session.userName}
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-full object-cover shrink-0"
                />
              ) : (
                <img
                  src="/assets/aistudio/file_0000000000348208b5e729fac5d479f4_2c19ccd6.png"
                  alt="KochappiMovies"
                  referrerPolicy="no-referrer"
                  className="h-12 w-12 rounded-xl object-cover shrink-0 border border-white/10"
                />
              )}
              <div className="min-w-0">
                <div className="text-base font-semibold text-white truncate">
                  {session.serverName}
                </div>
                <div className="text-xs text-[#9DA3B0] truncate">
                  {session.userName}
                  {session.mode === 'live' ? ` · Jellyfin ${session.serverVersion}` : ' · Local Preview'}
                </div>
              </div>
            </div>
            {session.serverUrl && (
              <p className="text-xs font-mono text-[#6B7280] truncate pt-2 border-t border-white/[0.06]">
                {session.serverUrl}
              </p>
            )}
          </section>

          {/* Default Streaming Quality */}
          <section className="space-y-3">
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
                    className={`min-h-[56px] p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#E5A93B]/15 border-[#E5A93B] text-white'
                        : 'bg-[#12141A] border-white/[0.08] text-[#C8CDD8] hover:border-white/20'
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
          <section className="pt-5 border-t border-white/[0.08] space-y-3">
            <h3 className="text-sm font-semibold text-white">TV &amp; Mobile Controls</h3>
            <div className="space-y-2.5 text-xs text-[#9DA3B0]">
              <div className="flex items-start gap-2.5">
                <Keyboard className="h-4 w-4 text-[#E5A93B] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="text-[#F4F4F6] font-medium">TV D-Pad / Arrows:</strong> Move
                  focus across posters, rails, and tabs. Press Enter to open and Escape to go back.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Monitor className="h-4 w-4 text-[#E5A93B] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="text-[#F4F4F6] font-medium">Player Shortcuts:</strong> Space to
                  play/pause, Left/Right to skip 10s, Up/Down for volume, F for fullscreen.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <Smartphone className="h-4 w-4 text-[#E5A93B] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <strong className="text-[#F4F4F6] font-medium">Session Security:</strong> Your
                  Jellyfin access token stays in active memory and is never persisted to browser
                  storage.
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
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5A93B] hover:bg-[#F0BC58] text-[#08090C] font-semibold text-sm px-4 py-3 transition-colors cursor-pointer"
          >
            <Server className="h-4 w-4" aria-hidden="true" />
            <span>
              {session.mode === 'preview' ? 'Connect Your Jellyfin Server' : 'Switch Jellyfin Server'}
            </span>
          </button>

          {session.mode === 'live' && (
            <button
              type="button"
              data-focusable="true"
              onClick={onSignOut}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#181B22] hover:bg-[#242834] border border-white/10 text-sm font-medium text-[#C8CDD8] hover:text-white px-4 py-3 transition-colors cursor-pointer"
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
