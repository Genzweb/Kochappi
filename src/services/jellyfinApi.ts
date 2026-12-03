import type {
  JellyfinItem,
  JellyfinItemsResponse,
  JellyfinMediaSource,
  JellyfinMediaStream,
  JellyfinPlaybackInfoResponse,
  JellyfinPublicSystemInfo,
  JellyfinPublicUser,
  JellyfinQuickConnectResult,
  JellyfinSession,
  PlaybackResolution,
  SavedServerBookmark,
} from '../types/jellyfin';

const DEVICE_ID_STORAGE_KEY = 'kino_device_id';
const SAVED_SERVERS_STORAGE_KEY = 'kino_saved_servers';
const CLIENT_NAME = 'KochappiMovies';
const CLIENT_VERSION = '1.0.0';

function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web Client';
  const ua = navigator.userAgent;
  if (/Tizen|Web0S|SMART-TV|AppleTV|Android TV|GoogleTV|BRAVIA/i.test(ua)) {
    return 'Smart TV';
  }
  if (/iPhone|iPad|Android|Mobile/i.test(ua)) {
    return 'Mobile Web';
  }
  return 'Desktop & TV Web';
}

export function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `kino-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'kino-ephemeral-device';
  }
}

/**
 * Validates and normalizes a user-supplied Jellyfin server URL.
 * Strictly permits only http: and https: protocols to block unsafe schemes.
 */
export function normalizeServerUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Please enter your Jellyfin server address.');
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    // Default to http:// for raw IP:port addresses (e.g. 140.245.199.64:8096), https:// for hostnames
    const looksLikeIpOrPort = /^\d{1,3}(\.\d{1,3}){3}(:\d+)?(\/|$)/.test(candidate);
    candidate = looksLikeIpOrPort ? `http://${candidate}` : `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error(
      'Invalid server URL. Example: http://140.245.199.64:8096 or https://jellyfin.example.com'
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only HTTP and HTTPS server addresses are supported.');
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  return `${parsed.origin}${cleanPath}`;
}

export function isLocalOrPrivateHost(serverUrl: string): boolean {
  try {
    const host = new URL(serverUrl).hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.localhost') ||
      host === '::1' ||
      host.startsWith('127.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.')
    ) {
      return true;
    }
    const m = /^172\.(\d+)\./.exec(host);
    if (m) {
      const second = Number(m[1]);
      if (second >= 16 && second <= 31) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Determines whether requests to `serverUrl` should go through Kino's same-origin
 * HTTPS proxy (`/api/jf/:encodedOrigin/...`) to avoid browser mixed-content or CORS blocks.
 * Private LAN hosts always connect directly from the local browser.
 */
export function shouldPreferProxy(serverUrl: string): boolean {
  if (isLocalOrPrivateHost(serverUrl)) return false;
  if (typeof window === 'undefined') return false;
  if (window.location.protocol === 'https:' && serverUrl.startsWith('http://')) {
    return true;
  }
  return false;
}

export function buildServerBase(serverUrl: string, useProxy?: boolean): string {
  if (useProxy && !isLocalOrPrivateHost(serverUrl)) {
    return `/api/jf/${encodeBase64Url(serverUrl)}`;
  }
  return serverUrl;
}

export function buildJellyfinAuthHeader(accessToken?: string): string {
  const parts = [
    `Client="${CLIENT_NAME}"`,
    `Device="${getDeviceLabel()}"`,
    `DeviceId="${getDeviceId()}"`,
    `Version="${CLIENT_VERSION}"`,
  ];
  if (accessToken) {
    parts.push(`Token="${accessToken}"`);
  }
  return `MediaBrowser ${parts.join(', ')}`;
}

export function getSavedServers(): SavedServerBookmark[] {
  try {
    const raw = localStorage.getItem(SAVED_SERVERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is SavedServerBookmark =>
        typeof entry?.url === 'string' &&
        typeof entry?.serverName === 'string' &&
        /^https?:\/\//i.test(entry.url)
    );
  } catch {
    return [];
  }
}

export function saveServerBookmark(bookmark: SavedServerBookmark): SavedServerBookmark[] {
  const existing = getSavedServers().filter((s) => s.url !== bookmark.url);
  const next = [bookmark, ...existing].slice(0, 6);
  try {
    localStorage.setItem(SAVED_SERVERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

export function removeServerBookmark(url: string): SavedServerBookmark[] {
  const next = getSavedServers().filter((s) => s.url !== url);
  try {
    localStorage.setItem(SAVED_SERVERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

async function jellyfinFetch<T>(
  serverUrl: string,
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    signal?: AbortSignal;
    useProxy?: boolean;
  } = {}
): Promise<T> {
  const base = buildServerBase(serverUrl, options.useProxy);
  const url = `${base}${path}`;
  const headers: Record<string, string> = {
    Authorization: buildJellyfinAuthHeader(options.token),
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: options.signal,
    });
  } catch (err) {
    const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
    const isHttpServer = serverUrl.startsWith('http://');
    if (isHttpsPage && isHttpServer && isLocalOrPrivateHost(serverUrl)) {
      throw new Error(
        'This local LAN server uses HTTP while KochappiMovies is opened over HTTPS. Open the app over HTTP on your home network or connect via an HTTPS URL (Caddy, Nginx, Tailscale Serve, or Cloudflare Tunnel).'
      );
    }
    throw new Error(
      err instanceof Error && err.name === 'AbortError'
        ? 'Connection timed out. Check that your Jellyfin server is online and reachable.'
        : 'Could not reach your Jellyfin server. Verify the URL and that the server is running.'
    );
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('Invalid username, password, or expired session.');
    }
    if (response.status === 403) {
      throw new Error('Access denied by Jellyfin server.');
    }
    if (response.status === 404) {
      throw new Error('Jellyfin endpoint not found. Check your server URL or base path.');
    }
    throw new Error(`Jellyfin server returned HTTP ${response.status}.`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    const text = await response.text();
    if (!text) return undefined as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return text as unknown as T;
    }
  }

  return (await response.json()) as T;
}

export async function pingJellyfinServer(rawUrl: string): Promise<{
  serverUrl: string;
  useProxy: boolean;
  info: JellyfinPublicSystemInfo;
  quickConnectEnabled: boolean;
}> {
  const serverUrl = normalizeServerUrl(rawUrl);
  const preferProxy = shouldPreferProxy(serverUrl);
  const isPrivate = isLocalOrPrivateHost(serverUrl);

  const attempt = async (useProxy: boolean) => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 9000);
    try {
      const info = await jellyfinFetch<JellyfinPublicSystemInfo>(serverUrl, '/System/Info/Public', {
        signal: controller.signal,
        useProxy,
      });
      if (!info || !info.ServerName) {
        throw new Error('Server responded, but did not return valid Jellyfin system info.');
      }

      let quickConnectEnabled = false;
      try {
        const qc = await jellyfinFetch<boolean>(serverUrl, '/QuickConnect/Enabled', {
          signal: controller.signal,
          useProxy,
        });
        quickConnectEnabled = Boolean(qc);
      } catch {
        quickConnectEnabled = false;
      }

      return { serverUrl, useProxy, info, quickConnectEnabled };
    } finally {
      window.clearTimeout(timeout);
    }
  };

  try {
    return await attempt(preferProxy);
  } catch (primaryErr) {
    // If direct fetch failed on a public host (e.g. CORS or mixed-content), automatically retry through proxy
    if (!preferProxy && !isPrivate) {
      return await attempt(true);
    }
    throw primaryErr;
  }
}

export async function getPublicUsers(
  serverUrl: string,
  useProxy?: boolean
): Promise<JellyfinPublicUser[]> {
  try {
    return await jellyfinFetch<JellyfinPublicUser[]>(serverUrl, '/Users/Public', { useProxy });
  } catch {
    return [];
  }
}

export async function authenticateByName(
  serverUrl: string,
  username: string,
  password: string,
  serverInfo: JellyfinPublicSystemInfo,
  useProxy?: boolean
): Promise<JellyfinSession> {
  const res = await jellyfinFetch<{
    AccessToken: string;
    User: { Id: string; Name: string; PrimaryImageTag?: string };
  }>(serverUrl, '/Users/AuthenticateByName', {
    method: 'POST',
    useProxy,
    body: {
      Username: username.trim(),
      Pw: password,
    },
  });

  return {
    mode: 'live',
    serverUrl,
    useProxy,
    serverName: serverInfo.ServerName,
    serverVersion: serverInfo.Version,
    userId: res.User.Id,
    userName: res.User.Name,
    userPrimaryImageTag: res.User.PrimaryImageTag,
    accessToken: res.AccessToken,
  };
}

export async function initiateQuickConnect(
  serverUrl: string,
  useProxy?: boolean
): Promise<JellyfinQuickConnectResult> {
  return jellyfinFetch<JellyfinQuickConnectResult>(serverUrl, '/QuickConnect/Initiate', {
    method: 'POST',
    useProxy,
  });
}

export async function pollQuickConnect(
  serverUrl: string,
  secret: string,
  useProxy?: boolean
): Promise<JellyfinQuickConnectResult> {
  const query = new URLSearchParams({ secret });
  return jellyfinFetch<JellyfinQuickConnectResult>(
    serverUrl,
    `/QuickConnect/Connect?${query.toString()}`,
    { useProxy }
  );
}

export async function authenticateWithQuickConnect(
  serverUrl: string,
  secret: string,
  serverInfo: JellyfinPublicSystemInfo,
  useProxy?: boolean
): Promise<JellyfinSession> {
  const res = await jellyfinFetch<{
    AccessToken: string;
    User: { Id: string; Name: string; PrimaryImageTag?: string };
  }>(serverUrl, '/Users/AuthenticateWithQuickConnect', {
    method: 'POST',
    useProxy,
    body: { Secret: secret },
  });

  return {
    mode: 'live',
    serverUrl,
    useProxy,
    serverName: serverInfo.ServerName,
    serverVersion: serverInfo.Version,
    userId: res.User.Id,
    userName: res.User.Name,
    userPrimaryImageTag: res.User.PrimaryImageTag,
    accessToken: res.AccessToken,
  };
}

const STANDARD_FIELDS =
  'Overview,Genres,CommunityRating,OfficialRating,RunTimeTicks,ProductionYear,MediaSources,MediaStreams,PrimaryImageAspectRatio,BasicSyncInfo,Studios,Taglines,People,Chapters';

export async function getUserViews(session: JellyfinSession): Promise<JellyfinItem[]> {
  const res = await jellyfinFetch<JellyfinItemsResponse>(
    session.serverUrl,
    `/Users/${encodeURIComponent(session.userId)}/Views`,
    { token: session.accessToken, useProxy: session.useProxy }
  );
  return res.Items ?? [];
}

export async function getResumeItems(session: JellyfinSession, limit = 12): Promise<JellyfinItem[]> {
  const params = new URLSearchParams({
    Limit: String(limit),
    Recursive: 'true',
    Fields: STANDARD_FIELDS,
    ImageTypeLimit: '1',
    EnableImageTypes: 'Primary,Backdrop,Thumb',
    MediaTypes: 'Video',
  });
  const res = await jellyfinFetch<JellyfinItemsResponse>(
    session.serverUrl,
    `/Users/${encodeURIComponent(session.userId)}/Items/Resume?${params.toString()}`,
    { token: session.accessToken, useProxy: session.useProxy }
  );
  return res.Items ?? [];
}

export async function getNextUpItems(session: JellyfinSession, limit = 12): Promise<JellyfinItem[]> {
  const params = new URLSearchParams({
    UserId: session.userId,
    Limit: String(limit),
    Fields: STANDARD_FIELDS,
    ImageTypeLimit: '1',
    EnableImageTypes: 'Primary,Backdrop,Thumb',
  });
  const res = await jellyfinFetch<JellyfinItemsResponse>(
    session.serverUrl,
    `/Shows/NextUp?${params.toString()}`,
    { token: session.accessToken, useProxy: session.useProxy }
  );
  return res.Items ?? [];
}

export async function getLatestItems(
  session: JellyfinSession,
  parentId?: string,
  limit = 16
): Promise<JellyfinItem[]> {
  const params = new URLSearchParams({
    Limit: String(limit),
    Fields: STANDARD_FIELDS,
    ImageTypeLimit: '1',
    EnableImageTypes: 'Primary,Backdrop,Thumb',
  });
  if (parentId) params.set('ParentId', parentId);
  const res = await jellyfinFetch<JellyfinItem[]>(
    session.serverUrl,
    `/Users/${encodeURIComponent(session.userId)}/Items/Latest?${params.toString()}`,
    { token: session.accessToken, useProxy: session.useProxy }
  );
  return Array.isArray(res) ? res : [];
}

export interface LibraryQueryOptions {
  parentId?: string;
  includeItemTypes?: string[];
  sortBy?: string;
  sortOrder?: 'Ascending' | 'Descending';
  filters?: string[];
  genres?: string[];
  searchTerm?: string;
  startIndex?: number;
  limit?: number;
}

export async function getLibraryItems(
  session: JellyfinSession,
  options: LibraryQueryOptions = {}
): Promise<JellyfinItemsResponse> {
  const params = new URLSearchParams({
    Recursive: 'true',
    Fields: STANDARD_FIELDS,
    ImageTypeLimit: '1',
    EnableImageTypes: 'Primary,Backdrop,Thumb',
    StartIndex: String(options.startIndex ?? 0),
    Limit: String(options.limit ?? 48),
  });

  if (options.parentId) params.set('ParentId', options.parentId);
  if (options.includeItemTypes?.length) {
    params.set('IncludeItemTypes', options.includeItemTypes.join(','));
  }
  if (options.sortBy) params.set('SortBy', options.sortBy);
  if (options.sortOrder) params.set('SortOrder', options.sortOrder);
  if (options.filters?.length) params.set('Filters', options.filters.join(','));
  if (options.genres?.length) params.set('Genres', options.genres.join('|'));
  if (options.searchTerm?.trim()) params.set('SearchTerm', options.searchTerm.trim());

  return jellyfinFetch<JellyfinItemsResponse>(
    session.serverUrl,
    `/Users/${encodeURIComponent(session.userId)}/Items?${params.toString()}`,
    { token: session.accessToken, useProxy: session.useProxy }
  );
}

export async function getItemDetail(
  session: JellyfinSession,
  itemId: string
): Promise<JellyfinItem> {
  return jellyfinFetch<JellyfinItem>(
    session.serverUrl,
    `/Users/${encodeURIComponent(session.userId)}/Items/${encodeURIComponent(itemId)}`,
    { token: session.accessToken, useProxy: session.useProxy }
  );
}

export async function getSeriesSeasons(
  session: JellyfinSession,
  seriesId: string
): Promise<JellyfinItem[]> {
  const params = new URLSearchParams({
    UserId: session.userId,
    Fields: 'ItemCounts,PrimaryImageAspectRatio,Overview',
  });
  const res = await jellyfinFetch<JellyfinItemsResponse>(
    session.serverUrl,
    `/Shows/${encodeURIComponent(seriesId)}/Seasons?${params.toString()}`,
    { token: session.accessToken, useProxy: session.useProxy }
  );
  return res.Items ?? [];
}

export async function getSeasonEpisodes(
  session: JellyfinSession,
  seriesId: string,
  seasonId?: string
): Promise<JellyfinItem[]> {
  const params = new URLSearchParams({
    UserId: session.userId,
    Fields: STANDARD_FIELDS,
  });
  if (seasonId) params.set('SeasonId', seasonId);
  const res = await jellyfinFetch<JellyfinItemsResponse>(
    session.serverUrl,
    `/Shows/${encodeURIComponent(seriesId)}/Episodes?${params.toString()}`,
    { token: session.accessToken, useProxy: session.useProxy }
  );
  return res.Items ?? [];
}

export async function getSimilarItems(
  session: JellyfinSession,
  itemId: string,
  limit = 10
): Promise<JellyfinItem[]> {
  const params = new URLSearchParams({
    UserId: session.userId,
    Limit: String(limit),
    Fields: 'Overview,ProductionYear,CommunityRating,RunTimeTicks,Genres',
  });
  const res = await jellyfinFetch<JellyfinItemsResponse>(
    session.serverUrl,
    `/Items/${encodeURIComponent(itemId)}/Similar?${params.toString()}`,
    { token: session.accessToken, useProxy: session.useProxy }
  );
  return res.Items ?? [];
}

export async function getGenres(session: JellyfinSession, parentId?: string): Promise<string[]> {
  const params = new URLSearchParams({
    UserId: session.userId,
    Recursive: 'true',
    SortBy: 'SortName',
  });
  if (parentId) params.set('ParentId', parentId);
  const res = await jellyfinFetch<JellyfinItemsResponse>(
    session.serverUrl,
    `/Genres?${params.toString()}`,
    { token: session.accessToken, useProxy: session.useProxy }
  );
  return (res.Items ?? []).map((g) => g.Name);
}

export async function setFavoriteStatus(
  session: JellyfinSession,
  itemId: string,
  isFavorite: boolean
): Promise<void> {
  await jellyfinFetch(
    session.serverUrl,
    `/Users/${encodeURIComponent(session.userId)}/FavoriteItems/${encodeURIComponent(itemId)}`,
    {
      method: isFavorite ? 'POST' : 'DELETE',
      token: session.accessToken,
      useProxy: session.useProxy,
    }
  );
}

export async function setPlayedStatus(
  session: JellyfinSession,
  itemId: string,
  isPlayed: boolean
): Promise<void> {
  await jellyfinFetch(
    session.serverUrl,
    `/Users/${encodeURIComponent(session.userId)}/PlayedItems/${encodeURIComponent(itemId)}`,
    {
      method: isPlayed ? 'POST' : 'DELETE',
      token: session.accessToken,
      useProxy: session.useProxy,
    }
  );
}

/**
 * Queries Jellyfin PlaybackInfo with a web/TV DeviceProfile and resolves either
 * Direct Play MP4/WebM or HLS transcoded master.m3u8 stream URLs (routed through proxy when needed).
 */
export async function resolvePlaybackStream(
  session: JellyfinSession,
  itemId: string,
  options: {
    audioStreamIndex?: number;
    subtitleStreamIndex?: number;
    maxBitrate?: number;
  } = {}
): Promise<PlaybackResolution> {
  const maxBitrate = options.maxBitrate ?? 40_000_000;
  const deviceProfile = {
    MaxStreamingBitrate: maxBitrate,
    MaxStaticBitrate: maxBitrate,
    DirectPlayProfiles: [
      {
        Container: 'mp4,m4v',
        Type: 'Video',
        VideoCodec: 'h264,hevc,vp9,av1',
        AudioCodec: 'aac,mp3,opus,flac',
      },
      {
        Container: 'webm',
        Type: 'Video',
        VideoCodec: 'vp8,vp9,av1',
        AudioCodec: 'vorbis,opus',
      },
    ],
    TranscodingProfiles: [
      {
        Container: 'ts',
        Type: 'Video',
        VideoCodec: 'h264',
        AudioCodec: 'aac,mp3',
        Protocol: 'hls',
        Context: 'Streaming',
        MaxAudioChannels: '6',
        MinSegments: 2,
        BreakOnNonKeyFrames: true,
      },
    ],
    SubtitleProfiles: [
      { Format: 'vtt', Method: 'External' },
      { Format: 'srt', Method: 'External' },
      { Format: 'ass', Method: 'Encode' },
      { Format: 'ssa', Method: 'Encode' },
      { Format: 'pgssub', Method: 'Encode' },
    ],
  };

  const query = new URLSearchParams({
    UserId: session.userId,
    MaxStreamingBitrate: String(maxBitrate),
    AutoOpenLiveStream: 'true',
  });
  if (options.audioStreamIndex !== undefined) {
    query.set('AudioStreamIndex', String(options.audioStreamIndex));
  }
  if (options.subtitleStreamIndex !== undefined && options.subtitleStreamIndex >= 0) {
    query.set('SubtitleStreamIndex', String(options.subtitleStreamIndex));
  }

  const info = await jellyfinFetch<JellyfinPlaybackInfoResponse>(
    session.serverUrl,
    `/Items/${encodeURIComponent(itemId)}/PlaybackInfo?${query.toString()}`,
    {
      method: 'POST',
      token: session.accessToken,
      useProxy: session.useProxy,
      body: { DeviceProfile: deviceProfile },
    }
  );

  const source: JellyfinMediaSource | undefined = info.MediaSources?.[0];
  if (!source) {
    throw new Error('No playable media source returned by Jellyfin.');
  }

  const base = buildServerBase(session.serverUrl, session.useProxy);
  const streams = source.MediaStreams ?? [];
  const audioStreams = streams.filter((s) => s.Type === 'Audio');
  const subtitleStreams = streams.filter((s) => s.Type === 'Subtitle');

  const selectedAudioIndex =
    options.audioStreamIndex ?? source.DefaultAudioStreamIndex ?? audioStreams[0]?.Index;
  const selectedSubtitleIndex = options.subtitleStreamIndex ?? source.DefaultSubtitleStreamIndex;

  const canDirectPlay =
    source.SupportsDirectPlay &&
    options.audioStreamIndex === undefined &&
    ['mp4', 'm4v', 'webm'].includes((source.Container ?? '').toLowerCase());

  if (canDirectPlay) {
    const directParams = new URLSearchParams({
      static: 'true',
      MediaSourceId: source.Id,
      DeviceId: getDeviceId(),
      api_key: session.accessToken,
    });
    return {
      url: `${base}/Videos/${encodeURIComponent(itemId)}/stream.${source.Container}?${directParams.toString()}`,
      isHls: false,
      playSessionId: info.PlaySessionId,
      mediaSourceId: source.Id,
      playMethod: 'DirectPlay',
      audioStreams,
      subtitleStreams,
      selectedAudioIndex,
      selectedSubtitleIndex,
    };
  }

  if (source.TranscodingUrl) {
    let relativeOrFull = source.TranscodingUrl;
    if (relativeOrFull.startsWith('http://') || relativeOrFull.startsWith('https://')) {
      try {
        const parsed = new URL(relativeOrFull);
        relativeOrFull = `${parsed.pathname}${parsed.search}`;
      } catch {
        // leave as-is
      }
    }
    const normalizedPath = relativeOrFull.startsWith('/')
      ? relativeOrFull
      : `/${relativeOrFull}`;
    const hasKey = /[?&](api_key|ApiKey)=/i.test(normalizedPath);
    const sep = normalizedPath.includes('?') ? '&' : '?';
    const finalUrl = hasKey
      ? `${base}${normalizedPath}`
      : `${base}${normalizedPath}${sep}api_key=${encodeURIComponent(session.accessToken)}`;
    return {
      url: finalUrl,
      isHls: normalizedPath.toLowerCase().includes('.m3u8'),
      playSessionId: info.PlaySessionId,
      mediaSourceId: source.Id,
      playMethod: 'Transcode',
      audioStreams,
      subtitleStreams,
      selectedAudioIndex,
      selectedSubtitleIndex,
    };
  }

  const hlsParams = new URLSearchParams({
    MediaSourceId: source.Id,
    DeviceId: getDeviceId(),
    PlaySessionId: info.PlaySessionId,
    VideoCodec: 'h264',
    AudioCodec: 'aac',
    MaxStreamingBitrate: String(maxBitrate),
    TranscodingMaxAudioChannels: '6',
    SegmentContainer: 'ts',
    MinSegments: '2',
    BreakOnNonKeyFrames: 'true',
    api_key: session.accessToken,
  });
  if (selectedAudioIndex !== undefined) {
    hlsParams.set('AudioStreamIndex', String(selectedAudioIndex));
  }

  return {
    url: `${base}/Videos/${encodeURIComponent(itemId)}/master.m3u8?${hlsParams.toString()}`,
    isHls: true,
    playSessionId: info.PlaySessionId,
    mediaSourceId: source.Id,
    playMethod: 'Transcode',
    audioStreams,
    subtitleStreams,
    selectedAudioIndex,
    selectedSubtitleIndex,
  };
}

export async function stopActiveEncoding(
  session: JellyfinSession,
  playSessionId: string
): Promise<void> {
  if (session.mode !== 'live' || !playSessionId) return;
  const params = new URLSearchParams({
    DeviceId: getDeviceId(),
    PlaySessionId: playSessionId,
  });
  try {
    await jellyfinFetch(session.serverUrl, `/Videos/ActiveEncodings?${params.toString()}`, {
      method: 'DELETE',
      token: session.accessToken,
      useProxy: session.useProxy,
    });
  } catch {
    // Non-blocking cleanup
  }
}

export function getSubtitleVttUrl(
  session: JellyfinSession,
  itemId: string,
  mediaSourceId: string,
  stream: JellyfinMediaStream
): string {
  const base = buildServerBase(session.serverUrl, session.useProxy);
  if (stream.DeliveryUrl) {
    let deliveryPath = stream.DeliveryUrl;
    if (deliveryPath.startsWith('http://') || deliveryPath.startsWith('https://')) {
      try {
        const parsed = new URL(deliveryPath);
        deliveryPath = `${parsed.pathname}${parsed.search}`;
      } catch {
        // leave as-is
      }
    }
    const normalized = deliveryPath.startsWith('/') ? deliveryPath : `/${deliveryPath}`;
    const hasKey = /[?&](api_key|ApiKey)=/i.test(normalized);
    const sep = normalized.includes('?') ? '&' : '?';
    return hasKey
      ? `${base}${normalized}`
      : `${base}${normalized}${sep}api_key=${encodeURIComponent(session.accessToken)}`;
  }

  const params = new URLSearchParams({ api_key: session.accessToken });
  return `${base}/Videos/${encodeURIComponent(itemId)}/${encodeURIComponent(
    mediaSourceId
  )}/Subtitles/${stream.Index}/0/Stream.vtt?${params.toString()}`;
}

export async function reportPlaybackEvent(
  session: JellyfinSession,
  event: 'start' | 'progress' | 'stop',
  payload: {
    itemId: string;
    mediaSourceId: string;
    playSessionId: string;
    positionTicks: number;
    isPaused: boolean;
    playMethod: 'DirectPlay' | 'DirectStream' | 'Transcode';
  }
): Promise<void> {
  if (session.mode !== 'live') return;
  const path =
    event === 'start'
      ? '/Sessions/Playing'
      : event === 'progress'
        ? '/Sessions/Playing/Progress'
        : '/Sessions/Playing/Stopped';
  try {
    await jellyfinFetch(session.serverUrl, path, {
      method: 'POST',
      token: session.accessToken,
      useProxy: session.useProxy,
      body: {
        ItemId: payload.itemId,
        MediaSourceId: payload.mediaSourceId,
        PlaySessionId: payload.playSessionId,
        PositionTicks: Math.max(0, Math.floor(payload.positionTicks)),
        IsPaused: payload.isPaused,
        PlayMethod: payload.playMethod,
        CanSeek: true,
      },
    });
  } catch {
    // Non-blocking progress reporting
  }
}

export function getItemImageUrl(
  session: JellyfinSession,
  item: JellyfinItem,
  type: 'Primary' | 'Backdrop' | 'Thumb' = 'Primary',
  maxWidth = 600
): string | null {
  if (session.mode === 'preview') {
    if (type === 'Backdrop' || type === 'Thumb') {
      return item._previewBackdropImage ?? item._previewPrimaryImage ?? null;
    }
    return item._previewPrimaryImage ?? item._previewBackdropImage ?? null;
  }

  const base = buildServerBase(session.serverUrl, session.useProxy);

  if (type === 'Backdrop') {
    if (item.BackdropImageTags?.length) {
      return `${base}/Items/${encodeURIComponent(
        item.Id
      )}/Images/Backdrop/0?maxWidth=${maxWidth}&quality=90&tag=${encodeURIComponent(
        item.BackdropImageTags[0]
      )}`;
    }
    if (item.ParentBackdropItemId && item.ParentBackdropImageTags?.length) {
      return `${base}/Items/${encodeURIComponent(
        item.ParentBackdropItemId
      )}/Images/Backdrop/0?maxWidth=${maxWidth}&quality=90&tag=${encodeURIComponent(
        item.ParentBackdropImageTags[0]
      )}`;
    }
    if (item.ImageTags?.Thumb) {
      return `${base}/Items/${encodeURIComponent(
        item.Id
      )}/Images/Thumb?maxWidth=${maxWidth}&quality=90&tag=${encodeURIComponent(
        item.ImageTags.Thumb
      )}`;
    }
  }

  if (type === 'Thumb' && item.ImageTags?.Thumb) {
    return `${base}/Items/${encodeURIComponent(
      item.Id
    )}/Images/Thumb?maxWidth=${maxWidth}&quality=90&tag=${encodeURIComponent(
      item.ImageTags.Thumb
    )}`;
  }

  if (item.ImageTags?.Primary) {
    return `${base}/Items/${encodeURIComponent(
      item.Id
    )}/Images/Primary?maxWidth=${maxWidth}&quality=90&tag=${encodeURIComponent(
      item.ImageTags.Primary
    )}`;
  }

  if (item.SeriesId && item.SeriesPrimaryImageTag) {
    return `${base}/Items/${encodeURIComponent(
      item.SeriesId
    )}/Images/Primary?maxWidth=${maxWidth}&quality=90&tag=${encodeURIComponent(
      item.SeriesPrimaryImageTag
    )}`;
  }

  return null;
}

export function getUserAvatarUrl(
  serverUrl: string,
  userId: string,
  tag?: string,
  useProxy?: boolean
): string | null {
  if (!tag || !serverUrl) return null;
  const base = buildServerBase(serverUrl, useProxy);
  return `${base}/Users/${encodeURIComponent(userId)}/Images/Primary?maxWidth=160&quality=90&tag=${encodeURIComponent(
    tag
  )}`;
}

export function formatTicksToDuration(ticks?: number): string {
  if (!ticks || ticks <= 0) return '';
  const totalMinutes = Math.round(ticks / 600_000_000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return `${Math.max(1, mins)}m`;
}

export function formatTicksRemaining(runTimeTicks?: number, positionTicks?: number): string {
  if (!runTimeTicks || runTimeTicks <= 0) return '';
  const remaining = Math.max(0, runTimeTicks - (positionTicks ?? 0));
  const mins = Math.max(1, Math.round(remaining / 600_000_000));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m > 0 ? `${h}h ${m}m left` : `${h}h left`;
  }
  return `${mins}m left`;
}

export function formatSecondsToTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) {
    return `${h}:${pad(m)}:${pad(s)}`;
  }
  return `${m}:${pad(s)}`;
}

export function getVideoQualityLabel(item: JellyfinItem): string | null {
  const streams = item.MediaSources?.[0]?.MediaStreams ?? item.MediaStreams ?? [];
  const video = streams.find((s) => s.Type === 'Video');
  if (!video) return null;
  const width = video.Width ?? 0;
  const height = video.Height ?? 0;
  const res =
    width >= 3800 || height >= 2000
      ? '4K'
      : width >= 1900 || height >= 1000
        ? '1080p'
        : width >= 1200 || height >= 700
          ? '720p'
          : 'SD';
  const hdr = video.VideoRange && video.VideoRange !== 'SDR' ? ` ${video.VideoRange}` : '';
  return `${res}${hdr}`;
}

export function getAudioLabel(item: JellyfinItem): string | null {
  const streams = item.MediaSources?.[0]?.MediaStreams ?? item.MediaStreams ?? [];
  const audio = streams.find((s) => s.Type === 'Audio');
  if (!audio) return null;
  const codec = audio.Codec?.toUpperCase() ?? '';
  const layout =
    audio.ChannelLayout ??
    (audio.Channels === 6 ? '5.1' : audio.Channels === 8 ? '7.1' : audio.Channels === 2 ? 'Stereo' : '');
  return [codec, layout].filter(Boolean).join(' ');
}

/* ---------- Persistent Encrypted HttpOnly Session ---------- */

export async function restorePersistedSession(): Promise<JellyfinSession | null> {
  try {
    const res = await fetch('/api/session', {
      method: 'GET',
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { session?: JellyfinSession | null };
    if (data?.session && data.session.mode === 'live' && data.session.accessToken) {
      return data.session;
    }
    return null;
  } catch {
    return null;
  }
}

export async function persistSession(session: JellyfinSession): Promise<void> {
  if (session.mode !== 'live') return;
  try {
    await fetch('/api/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'KochappiMovies',
      },
      body: JSON.stringify(session),
    });
  } catch {
    // Non-blocking fallback
  }
}

export async function clearPersistedSession(): Promise<void> {
  try {
    await fetch('/api/session', {
      method: 'DELETE',
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'KochappiMovies',
      },
    });
  } catch {
    // Non-blocking
  }
}

/* ---------- Cast / Person Photos, Details & Filmography ---------- */

export function getPersonImageUrl(
  session: JellyfinSession,
  personId: string,
  primaryImageTag?: string,
  maxWidth = 240
): string | null {
  if (session.mode === 'preview' || !personId) return null;
  const base = buildServerBase(session.serverUrl, session.useProxy);
  if (primaryImageTag) {
    return `${base}/Items/${encodeURIComponent(personId)}/Images/Primary?maxWidth=${maxWidth}&quality=90&tag=${encodeURIComponent(primaryImageTag)}`;
  }
  return `${base}/Items/${encodeURIComponent(personId)}/Images/Primary?maxWidth=${maxWidth}&quality=90`;
}

export async function getPersonDetail(
  session: JellyfinSession,
  personId: string
): Promise<JellyfinItem> {
  return jellyfinFetch<JellyfinItem>(
    session.serverUrl,
    `/Users/${encodeURIComponent(session.userId)}/Items/${encodeURIComponent(personId)}`,
    { token: session.accessToken, useProxy: session.useProxy }
  );
}

export async function getPersonFilmography(
  session: JellyfinSession,
  personId: string
): Promise<JellyfinItem[]> {
  const params = new URLSearchParams({
    Recursive: 'true',
    PersonIds: personId,
    IncludeItemTypes: 'Movie,Series',
    Fields: STANDARD_FIELDS,
    SortBy: 'PremiereDate,SortName',
    SortOrder: 'Descending',
    Limit: '24',
  });
  const res = await jellyfinFetch<JellyfinItemsResponse>(
    session.serverUrl,
    `/Users/${encodeURIComponent(session.userId)}/Items?${params.toString()}`,
    { token: session.accessToken, useProxy: session.useProxy }
  );
  return res.Items ?? [];
}

/* ---------- Custom Profile Pictures (Server Upload + Local Cache) ---------- */

const LOCAL_AVATAR_PREFIX = 'kochappi_profile_avatar_';

export function getLocalProfileAvatar(userId: string): string | null {
  try {
    const val = localStorage.getItem(`${LOCAL_AVATAR_PREFIX}${userId}`);
    if (
      val &&
      (val.startsWith('data:image/') ||
        val.startsWith('/assets/') ||
        val.startsWith('/src/assets/'))
    ) {
      return val;
    }
    return null;
  } catch {
    return null;
  }
}

export function setLocalProfileAvatar(userId: string, avatarSrc: string | null): void {
  try {
    if (!avatarSrc) {
      localStorage.removeItem(`${LOCAL_AVATAR_PREFIX}${userId}`);
    } else {
      localStorage.setItem(`${LOCAL_AVATAR_PREFIX}${userId}`, avatarSrc);
    }
  } catch {
    // Ignore quota errors
  }
}

export async function uploadUserProfileImage(
  session: JellyfinSession,
  userId: string,
  jpegDataUrl: string
): Promise<boolean> {
  if (session.mode !== 'live') return false;
  const commaIdx = jpegDataUrl.indexOf(',');
  const base64Body = commaIdx >= 0 ? jpegDataUrl.slice(commaIdx + 1) : jpegDataUrl;
  const base = buildServerBase(session.serverUrl, session.useProxy);
  try {
    const res = await fetch(`${base}/Users/${encodeURIComponent(userId)}/Images/Primary`, {
      method: 'POST',
      headers: {
        Authorization: buildJellyfinAuthHeader(session.accessToken),
        'Content-Type': 'image/jpeg',
      },
      body: base64Body,
    });
    return res.ok;
  } catch {
    return false;
  }
}

