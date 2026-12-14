export interface ProjectSongDto {
  id: string
  slug?: string
  title: string
  artistName: string
  audioUrl?: string
  audioFileName?: string
  status: 'Strategy Ready' | 'In Review' | 'Scheduled' | 'Draft'
  releaseDate?: string
  campaignsCount?: number
  gradient?: string
  bpm?: number
  genre?: string
  subgenres?: string[]
  similarArtists?: string[]
  calendarPlanGenerated?: boolean
}

export interface ProjectVaultItemDto {
  id: string
  slug?: string
  name: string
  type: 'stem' | 'master' | 'artwork' | 'document'
  size: string
  uploadedAt: string
  fileUrl?: string
}

export interface ProjectCalendarEventAttachmentDto {
  id: string
  name: string
  kind: 'video' | 'audio' | 'image' | 'document' | 'file'
  size?: number
  url: string
  source: 'upload' | 'vault'
}

export interface CalendarPersonDto {
  name: string
  role?: string
  handle?: string
}

export interface CalendarChecklistItemDto {
  id: string
  text: string
  done: boolean
}

/** Type-specific extras: who an outreach goes to, an ad budget, a link, free notes. */
export interface CalendarDetailsDto {
  target?: string
  budget?: string
  url?: string
  notes?: string
}

export interface ProjectCalendarEventDto {
  id: string
  title: string
  date: string // YYYY-MM-DD
  category: 'Release' | 'Content' | 'Pitch' | 'Promo'
  kind?: 'post' | 'video' | 'conversation' | 'ads' | 'pitch' | 'release'
  /** What it actually is — see calendar-types.ts. Older events lack it; `kind` stands in. */
  itemType?: string
  /** planned | inProgress | done | skipped */
  status?: string
  /** Last day of a multi-day item (YYYY-MM-DD). */
  endDate?: string
  durationMin?: number
  location?: string
  people?: CalendarPersonDto[]
  checklist?: CalendarChecklistItemDto[]
  priority?: 'low' | 'normal' | 'high'
  assignee?: string
  details?: CalendarDetailsDto
  /** The item this one prepares for, e.g. the filming for a post. */
  linkedToId?: string
  /** Batch-add only: a temporary name other items in the same batch can point at. */
  ref?: string
  /** Batch-add only: the `ref` of the item this one prepares for. */
  feedsRef?: string
  platforms?: string[]
  caption?: string
  captions?: Record<string, string>
  why?: string
  time?: string
  timeZone?: string
  remind?: boolean
  isRelease?: boolean
  fromOndie?: boolean
  postedAt?: string
  attachments?: ProjectCalendarEventAttachmentDto[]
  songTitle?: string
  songId?: string
  completed?: boolean
}

export interface ProjectCampaignItemDto {
  id: string
  title: string
  platform: 'TikTok' | 'Instagram' | 'Spotify' | 'YouTube'
  status: 'Active' | 'Planned' | 'Completed'
  reach: string
  budget?: string
}

export interface ProjectDto {
  id: string
  name: string
  releaseType?: 'SINGLE' | 'EP' | 'ALBUM'
  gradient: string
  createdAt: string
  releaseTargetDate?: string
  metadata?: Record<string, any>
  songs: ProjectSongDto[]
  vaultItems: ProjectVaultItemDto[]
  calendarEvents: ProjectCalendarEventDto[]
  campaigns: ProjectCampaignItemDto[]
}
