export type JellyfinItemType =
  | 'Movie'
  | 'Series'
  | 'Season'
  | 'Episode'
  | 'CollectionFolder'
  | 'BoxSet'
  | 'MusicVideo'
  | 'Video'
  | 'Folder';

export interface JellyfinPublicSystemInfo {
  LocalAddress?: string;
  ServerName: string;
  Version: string;
  ProductName?: string;
  Id: string;
  StartupWizardCompleted?: boolean;
}

export interface JellyfinPublicUser {
  Name: string;
  Id: string;
  PrimaryImageTag?: string;
  HasPassword?: boolean;
  HasConfiguredPassword?: boolean;
}

export interface JellyfinQuickConnectResult {
  Authenticated: boolean;
  Secret: string;
  Code: string;
  DeviceId?: string;
  DateAdded?: string;
}

export interface JellyfinMediaStream {
  Codec?: string;
  Language?: string;
  DisplayTitle?: string;
  Title?: string;
  Type: 'Video' | 'Audio' | 'Subtitle' | 'EmbeddedImage' | 'Data';
  Index: number;
  IsDefault?: boolean;
  IsForced?: boolean;
  Width?: number;
  Height?: number;
  BitRate?: number;
  Channels?: number;
  ChannelLayout?: string;
  VideoRange?: string;
  DeliveryMethod?: string;
  DeliveryUrl?: string;
  IsTextSubtitleStream?: boolean;
}

export interface JellyfinMediaSource {
  Id: string;
  Name?: string;
  Container?: string;
  Size?: number;
  Bitrate?: number;
  RunTimeTicks?: number;
  SupportsDirectPlay?: boolean;
  SupportsDirectStream?: boolean;
  SupportsTranscoding?: boolean;
  TranscodingUrl?: string;
  DirectStreamUrl?: string;
  MediaStreams?: JellyfinMediaStream[];
  DefaultAudioStreamIndex?: number;
  DefaultSubtitleStreamIndex?: number;
}

export interface JellyfinPerson {
  Name: string;
  Id: string;
  Role?: string;
  Type: string;
  PrimaryImageTag?: string;
}

export interface JellyfinUserData {
  PlaybackPositionTicks?: number;
  PlayCount?: number;
  IsFavorite?: boolean;
  Played?: boolean;
  PlayedPercentage?: number;
  UnplayedItemCount?: number;
}

export interface JellyfinChapter {
  StartPositionTicks: number;
  Name?: string;
  ImageTag?: string;
}

export interface JellyfinItem {
  Id: string;
  Name: string;
  OriginalTitle?: string;
  Type: JellyfinItemType | string;
  CollectionType?: string;
  Overview?: string;
  Taglines?: string[];
  ProductionYear?: number;
  PremiereDate?: string;
  CommunityRating?: number;
  CriticRating?: number;
  OfficialRating?: string;
  RunTimeTicks?: number;
  Genres?: string[];
  Studios?: Array<{ Name: string; Id?: string }>;
  People?: JellyfinPerson[];
  Chapters?: JellyfinChapter[];
  SeriesId?: string;
  SeriesName?: string;
  SeasonId?: string;
  SeasonName?: string;
  IndexNumber?: number;
  ParentIndexNumber?: number;
  ChildCount?: number;
  ImageTags?: {
    Primary?: string;
    Thumb?: string;
    Logo?: string;
    Banner?: string;
  };
  BackdropImageTags?: string[];
  ParentBackdropImageTags?: string[];
  ParentBackdropItemId?: string;
  SeriesPrimaryImageTag?: string;
  UserData?: JellyfinUserData;
  MediaSources?: JellyfinMediaSource[];
  MediaStreams?: JellyfinMediaStream[];
  /** Used exclusively when browsing the built-in interactive preview showcase */
  _previewPrimaryImage?: string;
  _previewBackdropImage?: string;
  _previewVideoUrl?: string;
}

export interface JellyfinItemsResponse {
  Items: JellyfinItem[];
  TotalRecordCount: number;
  StartIndex?: number;
}

export interface JellyfinPlaybackInfoResponse {
  MediaSources: JellyfinMediaSource[];
  PlaySessionId: string;
}

export interface JellyfinSession {
  mode: 'live' | 'preview';
  serverUrl: string;
  useProxy?: boolean;
  serverName: string;
  serverVersion: string;
  userId: string;
  userName: string;
  userPrimaryImageTag?: string;
  accessToken: string;
}

export interface SavedServerBookmark {
  url: string;
  serverName: string;
  lastUsername?: string;
  lastConnectedAt: string;
}

export interface PlaybackResolution {
  url: string;
  isHls: boolean;
  playSessionId: string;
  mediaSourceId: string;
  playMethod: 'DirectPlay' | 'DirectStream' | 'Transcode';
  audioStreams: JellyfinMediaStream[];
  subtitleStreams: JellyfinMediaStream[];
  selectedAudioIndex?: number;
  selectedSubtitleIndex?: number;
}
