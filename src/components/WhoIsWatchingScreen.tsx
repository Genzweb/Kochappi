import { useEffect, useRef, useState } from 'react';
import { Camera, Check, Loader2, Pencil, Plus, Server, Upload, User, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  getLocalProfileAvatar,
  getPublicUsers,
  getUserAvatarUrl,
  setLocalProfileAvatar,
  uploadUserProfileImage,
} from '../services/jellyfinApi';
import posterAlpine from '../assets/images/poster_alpine_chronicle_1796296022249.jpg';
import posterHarbor from '../assets/images/poster_midnight_harbor_1796296020783.jpg';
import posterOrbital from '../assets/images/poster_orbital_drift_1796296020679.jpg';
import posterAtelier from '../assets/images/poster_solar_atelier_1796296022404.jpg';
import type { JellyfinPublicUser, JellyfinSession } from '../types/jellyfin';
import { CreatorCredit } from './CreatorCredit';

export interface ViewerProfile {
  id: string;
  name: string;
  isCurrentAccount: boolean;
  serverAvatarTag?: string;
}

interface WhoIsWatchingScreenProps {
  session: JellyfinSession;
  avatarVersion: number;
  onSelectProfile: (profile: ViewerProfile) => void;
  onSwitchAccount: (targetUsername?: string) => void;
  onAvatarUpdated: () => void;
}

const PRESET_AVATARS = [
  {
    id: 'kochappi-icon',
    label: 'Kochappi Icon',
    src: '/assets/aistudio/file_0000000000348208b5e729fac5d479f4_2c19ccd6.png',
  },
  {
    id: 'poster-orbital',
    label: 'Orbital',
    src: posterOrbital,
  },
  {
    id: 'poster-harbor',
    label: 'Harbor',
    src: posterHarbor,
  },
  {
    id: 'poster-alpine',
    label: 'Alpine',
    src: posterAlpine,
  },
  {
    id: 'poster-atelier',
    label: 'Atelier',
    src: posterAtelier,
  },
];

async function resizeImageToSquareJpeg(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not supported.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.88));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function resolveProfileAvatarSrc(
  session: JellyfinSession,
  profileId: string,
  serverTag?: string
): string | null {
  const local = getLocalProfileAvatar(profileId);
  if (local) return local;
  if (session.mode === 'live' && serverTag) {
    return getUserAvatarUrl(session.serverUrl, profileId, serverTag, session.useProxy);
  }
  return null;
}

export function WhoIsWatchingScreen({
  session,
  avatarVersion,
  onSelectProfile,
  onSwitchAccount,
  onAvatarUpdated,
}: WhoIsWatchingScreenProps) {
  const [publicUsers, setPublicUsers] = useState<JellyfinPublicUser[]>([]);
  const [manageMode, setManageMode] = useState(false);
  const [editingProfile, setEditingProfile] = useState<ViewerProfile | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    if (session.mode === 'live') {
      void getPublicUsers(session.serverUrl, session.useProxy).then((users) => {
        if (!cancelled) setPublicUsers(users);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [session]);

  const profiles: ViewerProfile[] = [
    {
      id: session.userId,
      name: session.userName,
      isCurrentAccount: true,
      serverAvatarTag: session.userPrimaryImageTag,
    },
    ...publicUsers
      .filter((u) => u.Id !== session.userId)
      .map((u) => ({
        id: u.Id,
        name: u.Name,
        isCurrentAccount: false,
        serverAvatarTag: u.PrimaryImageTag,
      })),
  ];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingProfile) return;
    setUploading(true);
    setUploadStatus(null);
    try {
      const jpegDataUrl = await resizeImageToSquareJpeg(file);
      setLocalProfileAvatar(editingProfile.id, jpegDataUrl);
      if (session.mode === 'live' && editingProfile.isCurrentAccount) {
        const synced = await uploadUserProfileImage(session, editingProfile.id, jpegDataUrl);
        setUploadStatus(synced ? 'Saved & synced to server.' : 'Saved on this device.');
      } else {
        setUploadStatus('Profile picture updated.');
      }
      onAvatarUpdated();
    } catch (err) {
      setUploadStatus(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleChoosePreset = (src: string) => {
    if (!editingProfile) return;
    setLocalProfileAvatar(editingProfile.id, src);
    setUploadStatus('Profile picture updated.');
    onAvatarUpdated();
  };

  const handleResetAvatar = () => {
    if (!editingProfile) return;
    setLocalProfileAvatar(editingProfile.id, null);
    setUploadStatus('Restored default avatar.');
    onAvatarUpdated();
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center px-6 py-12 relative overflow-hidden"
      style={{ backgroundColor: 'var(--theme-bg)' }}
    >
      {/* Ambient accent radial backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          background:
            'radial-gradient(ellipse 65% 45% at 50% 15%, var(--theme-accent-glow) 0%, transparent 72%)',
        }}
      />

      <div className="relative z-10 w-full max-w-4xl flex flex-col items-center text-center">
        <img
          src="/assets/aistudio/file_00000000fa948211ad3ddc31e46a5f66_08b77206.png"
          alt="KochappiMovies"
          referrerPolicy="no-referrer"
          className="h-12 sm:h-14 w-auto object-contain mb-8"
        />

        <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white mb-2">
          {manageMode ? 'Manage Profiles' : "Who's watching?"}
        </h1>
        <p className="text-sm text-[#9DA3B0] mb-10">
          {manageMode
            ? 'Select a profile to set or upload a custom profile picture.'
            : `Connected to ${session.serverName}`}
        </p>

        {/* Profiles Grid */}
        <div
          data-rail-id="profiles-rail"
          className="flex flex-wrap items-center justify-center gap-6 sm:gap-9 mb-12"
        >
          {profiles.map((profile, idx) => {
            const avatarSrc = resolveProfileAvatarSrc(
              session,
              profile.id,
              profile.serverAvatarTag
            );
            return (
              <motion.button
                key={`${profile.id}-${avatarVersion}`}
                type="button"
                data-focusable="true"
                data-auto-focus={idx === 0 ? 'true' : undefined}
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => {
                  if (manageMode) {
                    setEditingProfile(profile);
                    setUploadStatus(null);
                  } else if (profile.isCurrentAccount) {
                    onSelectProfile(profile);
                  } else {
                    onSwitchAccount(profile.name);
                  }
                }}
                className="group flex flex-col items-center gap-3.5 focus:outline-none rounded-2xl p-2 cursor-pointer"
              >
                <div
                  className="relative h-28 w-28 sm:h-36 sm:w-36 rounded-full overflow-hidden border-2 border-white/15 group-hover:border-white group-focus-visible:border-white shadow-2xl transition-colors"
                  style={{ backgroundColor: 'var(--theme-surface)' }}
                >
                  {avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt={profile.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-[#1B2B48] to-[#0B1528] text-white/80">
                      <span className="font-display text-4xl sm:text-5xl font-bold uppercase">
                        {profile.name.slice(0, 1)}
                      </span>
                    </div>
                  )}

                  {manageMode && (
                    <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-1 text-white">
                      <Camera className="h-7 w-7" aria-hidden="true" />
                      <span className="text-[11px] font-semibold">Edit Photo</span>
                    </div>
                  )}
                </div>

                <div className="space-y-0.5">
                  <div className="text-base sm:text-lg font-semibold text-[#D6DCE8] group-hover:text-white group-focus-visible:text-white transition-colors max-w-[140px] truncate">
                    {profile.name}
                  </div>
                  {!profile.isCurrentAccount && (
                    <div className="text-[11px] text-[#7D8A9E]">Sign in</div>
                  )}
                </div>
              </motion.button>
            );
          })}

          {/* Add / Switch Account Tile */}
          <motion.button
            type="button"
            data-focusable="true"
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => onSwitchAccount()}
            className="group flex flex-col items-center gap-3.5 focus:outline-none rounded-2xl p-2 cursor-pointer"
          >
            <div
              className="h-28 w-28 sm:h-36 sm:w-36 rounded-full border-2 border-dashed border-white/20 group-hover:border-white/70 flex items-center justify-center text-white/60 group-hover:text-white transition-colors"
              style={{ backgroundColor: 'var(--theme-surface)' }}
            >
              <Plus className="h-10 w-10" aria-hidden="true" />
            </div>
            <div className="text-base sm:text-lg font-medium text-[#9DA3B0] group-hover:text-white transition-colors">
              Add Account
            </div>
          </motion.button>
        </div>

        {/* Bottom Actions */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            data-focusable="true"
            onClick={() => setManageMode((prev) => !prev)}
            className={`min-h-[48px] inline-flex items-center gap-2 px-6 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              manageMode
                ? 'theme-cta-btn border-transparent'
                : 'border-white/20 bg-white/[0.04] hover:bg-white/10 text-white'
            }`}
          >
            {manageMode ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Done</span>
              </>
            ) : (
              <>
                <Pencil className="h-4 w-4" aria-hidden="true" />
                <span>Manage Profiles</span>
              </>
            )}
          </button>

          <button
            type="button"
            data-focusable="true"
            onClick={() => onSwitchAccount()}
            className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-white/15 bg-white/[0.03] hover:bg-white/10 text-sm font-medium text-[#B8C4D4] hover:text-white transition-colors cursor-pointer"
          >
            <Server className="h-4 w-4" aria-hidden="true" />
            <span>Switch Server</span>
          </button>
        </div>

        <CreatorCredit className="mt-12" />
      </div>

      {/* Edit Profile Picture Modal */}
      <AnimatePresence>
        {editingProfile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={`Set profile picture for ${editingProfile.name}`}
            data-modal-scope="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setEditingProfile(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="w-full max-w-md rounded-2xl border border-white/15 p-6 shadow-2xl space-y-6"
              style={{ backgroundColor: 'var(--theme-surface)' }}
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    Set Profile Picture
                  </h2>
                  <p className="text-xs text-[#9DA3B0] mt-0.5">{editingProfile.name}</p>
                </div>
                <button
                  type="button"
                  data-focusable="true"
                  onClick={() => setEditingProfile(null)}
                  aria-label="Close"
                  className="min-h-[40px] min-w-[40px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Current Preview + Upload Photo */}
              <div className="flex items-center gap-5">
                <div className="h-20 w-20 rounded-full overflow-hidden border-2 border-white/20 shrink-0 bg-[#101C33] flex items-center justify-center">
                  {(() => {
                    const current = resolveProfileAvatarSrc(
                      session,
                      editingProfile.id,
                      editingProfile.serverAvatarTag
                    );
                    return current ? (
                      <img
                        src={current}
                        alt={editingProfile.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <User className="h-8 w-8 text-white/60" />
                    );
                  })()}
                </div>

                <div className="flex-1 space-y-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    data-focusable="true"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl theme-cta-btn font-semibold text-xs px-4 py-2.5 cursor-pointer"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Uploading…</span>
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4" />
                        <span>Upload Photo</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    data-focusable="true"
                    onClick={handleResetAvatar}
                    className="w-full min-h-[38px] rounded-xl bg-white/[0.06] hover:bg-white/10 text-xs font-medium text-[#C8CDD8] cursor-pointer"
                  >
                    Reset to Default
                  </button>
                </div>
              </div>

              {uploadStatus && (
                <p className="text-xs font-medium" style={{ color: 'var(--theme-accent)' }}>
                  {uploadStatus}
                </p>
              )}

              {/* TV-friendly Curated Presets */}
              <div className="space-y-2.5 pt-4 border-t border-white/10">
                <p className="text-xs font-semibold text-[#9DA3B0]">Or Pick an Avatar</p>
                <div className="grid grid-cols-5 gap-2.5">
                  {PRESET_AVATARS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-focusable="true"
                      onClick={() => handleChoosePreset(preset.src)}
                      title={preset.label}
                      className="aspect-square rounded-full overflow-hidden border-2 border-white/15 hover:border-white focus-visible:border-white transition-transform hover:scale-105 cursor-pointer"
                    >
                      <img
                        src={preset.src}
                        alt={preset.label}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
