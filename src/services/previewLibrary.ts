import type { JellyfinItem, JellyfinSession } from '../types/jellyfin';

const IMG_HERO_SCIFI = '/src/assets/images/cinema_hero_scifi_1796296019047.jpg';
const IMG_HERO_NOIR = '/src/assets/images/cinema_hero_noir_1796296021336.jpg';
const IMG_POSTER_ORBITAL = '/src/assets/images/poster_orbital_drift_1796296020679.jpg';
const IMG_POSTER_HARBOR = '/src/assets/images/poster_midnight_harbor_1796296020783.jpg';
const IMG_POSTER_ALPINE = '/src/assets/images/poster_alpine_chronicle_1796296022249.jpg';
const IMG_POSTER_ATELIER = '/src/assets/images/poster_solar_atelier_1796296022404.jpg';

export const PREVIEW_HERO_BACKDROP = IMG_HERO_SCIFI;

export const PREVIEW_SESSION: JellyfinSession = {
  mode: 'preview',
  serverUrl: '',
  serverName: 'KochappiMovies (Preview)',
  serverVersion: 'Preview',
  userId: 'preview-user',
  userName: 'Preview Profile',
  accessToken: '',
};

export const PREVIEW_VIEWS: JellyfinItem[] = [
  {
    Id: 'lib-movies',
    Name: 'Movies',
    Type: 'CollectionFolder',
    CollectionType: 'movies',
    _previewBackdropImage: IMG_HERO_SCIFI,
    _previewPrimaryImage: IMG_POSTER_ORBITAL,
  },
  {
    Id: 'lib-shows',
    Name: 'TV Shows',
    Type: 'CollectionFolder',
    CollectionType: 'tvshows',
    _previewBackdropImage: IMG_HERO_NOIR,
    _previewPrimaryImage: IMG_POSTER_ALPINE,
  },
  {
    Id: 'lib-docs',
    Name: 'Documentaries',
    Type: 'CollectionFolder',
    CollectionType: 'movies',
    _previewBackdropImage: IMG_POSTER_ATELIER,
    _previewPrimaryImage: IMG_POSTER_ATELIER,
  },
];

export const PREVIEW_ITEMS: JellyfinItem[] = [
  {
    Id: 'prev-orbital',
    Name: 'Helios Station',
    Type: 'Movie',
    ProductionYear: 2025,
    OfficialRating: 'PG-13',
    CommunityRating: 8.6,
    RunTimeTicks: 82_800_000_000, // 2h 18m
    Genres: ['Sci-Fi', 'Drama'],
    Overview:
      'Aboard a solitary atmospheric observatory above an amber gas giant, a flight engineer decodes an unscheduled signal that challenges everything the expedition knows about its return window.',
    Studios: [{ Name: 'Meridian Pictures' }],
    People: [
      { Id: 'p1', Name: 'Soren Lindqvist', Role: 'Commander Henrik', Type: 'Actor' },
      { Id: 'p2', Name: 'Amara Osei', Role: 'Dr. Nadia Vance', Type: 'Actor' },
      { Id: 'p3', Name: 'Kenji Takahashi', Role: 'Director', Type: 'Director' },
    ],
    MediaStreams: [
      { Type: 'Video', Index: 0, Width: 3840, Height: 2160, Codec: 'hevc', VideoRange: 'HDR10' },
      { Type: 'Audio', Index: 1, Codec: 'eac3', Channels: 6, ChannelLayout: '5.1', Language: 'eng', DisplayTitle: 'English (Dolby Digital+ 5.1)' },
      { Type: 'Audio', Index: 2, Codec: 'aac', Channels: 2, ChannelLayout: 'Stereo', Language: 'jpn', DisplayTitle: 'Japanese (AAC Stereo)' },
      { Type: 'Subtitle', Index: 3, Language: 'eng', DisplayTitle: 'English (SDH)', IsTextSubtitleStream: true },
      { Type: 'Subtitle', Index: 4, Language: 'spa', DisplayTitle: 'Spanish', IsTextSubtitleStream: true },
    ],
    UserData: {
      PlaybackPositionTicks: 29_400_000_000,
      PlayedPercentage: 36,
      IsFavorite: true,
      Played: false,
    },
    _previewPrimaryImage: IMG_POSTER_ORBITAL,
    _previewBackdropImage: IMG_HERO_SCIFI,
  },
  {
    Id: 'prev-harbor',
    Name: 'Midnight Harbor',
    Type: 'Movie',
    ProductionYear: 2024,
    OfficialRating: 'R',
    CommunityRating: 8.2,
    RunTimeTicks: 68_400_000_000, // 1h 54m
    Genres: ['Thriller', 'Mystery', 'Noir'],
    Overview:
      'When an automated North Atlantic lighthouse goes dark during an autumn gale, an insurance investigator uncovers a decades-old maritime ledger hidden inside the harbour archive.',
    Studios: [{ Name: 'Nordic Film Co.' }],
    People: [
      { Id: 'p4', Name: 'Freja Holm', Role: 'Inspector Astrid', Type: 'Actor' },
      { Id: 'p5', Name: 'Tomasz Kowalski', Role: 'Harbormaster', Type: 'Actor' },
    ],
    MediaStreams: [
      { Type: 'Video', Index: 0, Width: 3840, Height: 2160, Codec: 'h264', VideoRange: 'SDR' },
      { Type: 'Audio', Index: 1, Codec: 'dts', Channels: 6, ChannelLayout: '5.1', Language: 'eng', DisplayTitle: 'English (DTS 5.1)' },
      { Type: 'Subtitle', Index: 2, Language: 'eng', DisplayTitle: 'English', IsTextSubtitleStream: true },
    ],
    UserData: {
      PlaybackPositionTicks: 46_000_000_000,
      PlayedPercentage: 67,
      IsFavorite: false,
      Played: false,
    },
    _previewPrimaryImage: IMG_POSTER_HARBOR,
    _previewBackdropImage: IMG_HERO_NOIR,
  },
  {
    Id: 'prev-alpine',
    Name: 'The Glacier Line',
    Type: 'Series',
    ProductionYear: 2025,
    OfficialRating: 'TV-MA',
    CommunityRating: 8.9,
    RunTimeTicks: 31_200_000_000,
    Genres: ['Drama', 'Mystery'],
    ChildCount: 2,
    Overview:
      'Across two winters aboard a high-altitude transalpine sleeper train, passengers and rail engineers confront shifting borders and vanished cargo on Europe’s steepest viaduct.',
    Studios: [{ Name: 'Alpenhaus Television' }],
    People: [
      { Id: 'p6', Name: 'Clara Richter', Role: 'Chief Conductor', Type: 'Actor' },
      { Id: 'p7', Name: 'Matteo Bellini', Role: 'Cartographer', Type: 'Actor' },
    ],
    MediaStreams: [
      { Type: 'Video', Index: 0, Width: 3840, Height: 2160, Codec: 'hevc', VideoRange: 'HDR10' },
      { Type: 'Audio', Index: 1, Codec: 'aac', Channels: 6, ChannelLayout: '5.1', Language: 'eng', DisplayTitle: 'English (5.1)' },
    ],
    UserData: {
      IsFavorite: true,
      Played: false,
      UnplayedItemCount: 4,
    },
    _previewPrimaryImage: IMG_POSTER_ALPINE,
    _previewBackdropImage: IMG_POSTER_ALPINE,
  },
  {
    Id: 'prev-atelier',
    Name: 'Timber & Daylight',
    Type: 'Movie',
    ProductionYear: 2024,
    OfficialRating: 'PG',
    CommunityRating: 8.4,
    RunTimeTicks: 54_000_000_000, // 1h 30m
    Genres: ['Documentary', 'Architecture'],
    Overview:
      'An intimate portrait of Pacific Northwest studio architects building hand-joined cedar retreats designed to age naturally with coastal rain, mist, and winter light.',
    Studios: [{ Name: 'Cascadia Nonfiction' }],
    People: [
      { Id: 'p8', Name: 'Elias Ward', Role: 'Architect', Type: 'Actor' },
      { Id: 'p9', Name: 'Hannah Mei', Role: 'Director', Type: 'Director' },
    ],
    MediaStreams: [
      { Type: 'Video', Index: 0, Width: 1920, Height: 1080, Codec: 'h264', VideoRange: 'SDR' },
      { Type: 'Audio', Index: 1, Codec: 'aac', Channels: 2, ChannelLayout: 'Stereo', Language: 'eng', DisplayTitle: 'English (Stereo)' },
      { Type: 'Subtitle', Index: 2, Language: 'eng', DisplayTitle: 'English', IsTextSubtitleStream: true },
    ],
    UserData: {
      IsFavorite: false,
      Played: true,
    },
    _previewPrimaryImage: IMG_POSTER_ATELIER,
    _previewBackdropImage: IMG_POSTER_ATELIER,
  },
];

export const PREVIEW_SEASONS: Record<string, JellyfinItem[]> = {
  'prev-alpine': [
    {
      Id: 'prev-alpine-s1',
      Name: 'Season 1',
      Type: 'Season',
      IndexNumber: 1,
      SeriesId: 'prev-alpine',
      SeriesName: 'The Glacier Line',
      _previewPrimaryImage: IMG_POSTER_ALPINE,
    },
    {
      Id: 'prev-alpine-s2',
      Name: 'Season 2',
      Type: 'Season',
      IndexNumber: 2,
      SeriesId: 'prev-alpine',
      SeriesName: 'The Glacier Line',
      _previewPrimaryImage: IMG_POSTER_ALPINE,
    },
  ],
};

export const PREVIEW_EPISODES: Record<string, JellyfinItem[]> = {
  'prev-alpine-s1': [
    {
      Id: 'prev-alpine-s1e1',
      Name: 'Departure at Dusk',
      Type: 'Episode',
      SeriesId: 'prev-alpine',
      SeriesName: 'The Glacier Line',
      SeasonId: 'prev-alpine-s1',
      SeasonName: 'Season 1',
      ParentIndexNumber: 1,
      IndexNumber: 1,
      RunTimeTicks: 31_200_000_000,
      Overview: 'Snow shutters the pass as the night express pulls out of Zurich with an unmanifested carriage.',
      UserData: { Played: true, PlayedPercentage: 100 },
      _previewPrimaryImage: IMG_POSTER_ALPINE,
      _previewBackdropImage: IMG_HERO_NOIR,
    },
    {
      Id: 'prev-alpine-s1e2',
      Name: 'The Stone Viaduct',
      Type: 'Episode',
      SeriesId: 'prev-alpine',
      SeriesName: 'The Glacier Line',
      SeasonId: 'prev-alpine-s1',
      SeasonName: 'Season 1',
      ParentIndexNumber: 1,
      IndexNumber: 2,
      RunTimeTicks: 30_600_000_000,
      Overview: 'A signal failure halts the consist mid-span while conductor Clara audits the passenger manifests.',
      UserData: { Played: false, PlaybackPositionTicks: 14_400_000_000, PlayedPercentage: 47 },
      _previewPrimaryImage: IMG_HERO_NOIR,
      _previewBackdropImage: IMG_HERO_NOIR,
    },
    {
      Id: 'prev-alpine-s1e3',
      Name: 'Switchback',
      Type: 'Episode',
      SeriesId: 'prev-alpine',
      SeriesName: 'The Glacier Line',
      SeasonId: 'prev-alpine-s1',
      SeasonName: 'Season 1',
      ParentIndexNumber: 1,
      IndexNumber: 3,
      RunTimeTicks: 32_400_000_000,
      Overview: 'An unexpected detour toward the upper depot reveals who chartered the private sleeper car.',
      UserData: { Played: false },
      _previewPrimaryImage: IMG_POSTER_HARBOR,
      _previewBackdropImage: IMG_HERO_SCIFI,
    },
  ],
  'prev-alpine-s2': [
    {
      Id: 'prev-alpine-s2e1',
      Name: 'First Frost',
      Type: 'Episode',
      SeriesId: 'prev-alpine',
      SeriesName: 'The Glacier Line',
      SeasonId: 'prev-alpine-s2',
      SeasonName: 'Season 2',
      ParentIndexNumber: 2,
      IndexNumber: 1,
      RunTimeTicks: 33_000_000_000,
      Overview: 'One year later, the refurbished mountain line reopens under new management.',
      UserData: { Played: false },
      _previewPrimaryImage: IMG_POSTER_ALPINE,
      _previewBackdropImage: IMG_POSTER_ALPINE,
    },
  ],
};
