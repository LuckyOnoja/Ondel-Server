/**
 * What a calendar item is.
 *
 * A calendar holds far more than posts: filming days, pitches, deadlines,
 * shows, ad budgets. Each item has a TYPE; each type belongs to a FAMILY, and
 * the family decides what "done" means. The client keeps a richer mirror of
 * this table (apps/app/src/lib/calendarKinds.ts); the ids here must match it.
 *
 * `kind` and `category` are the older, coarser fields other code still reads.
 * They are derived from the type so the two never disagree.
 */

export type ItemFamily = 'publish' | 'create' | 'outreach' | 'deadline' | 'event' | 'paid' | 'milestone'

export type LegacyKind = 'post' | 'video' | 'conversation' | 'ads' | 'pitch' | 'release'
export type LegacyCategory = 'Release' | 'Content' | 'Pitch' | 'Promo'

export const ITEM_TYPES = {
  // Publish — something goes live on a platform
  post: { family: 'publish', kind: 'post' },
  reel: { family: 'publish', kind: 'video' },
  story: { family: 'publish', kind: 'post' },
  carousel: { family: 'publish', kind: 'post' },
  live: { family: 'publish', kind: 'video' },
  release: { family: 'publish', kind: 'release' },
  // Create — work the artist does before anything is published
  film: { family: 'create', kind: 'video' },
  shoot: { family: 'create', kind: 'video' },
  record: { family: 'create', kind: 'post' },
  edit: { family: 'create', kind: 'video' },
  write: { family: 'create', kind: 'post' },
  design: { family: 'create', kind: 'post' },
  rehearse: { family: 'create', kind: 'post' },
  // Outreach — asking someone for something
  pitch: { family: 'outreach', kind: 'pitch' },
  press: { family: 'outreach', kind: 'pitch' },
  followup: { family: 'outreach', kind: 'pitch' },
  creator: { family: 'outreach', kind: 'conversation' },
  collab: { family: 'outreach', kind: 'conversation' },
  // Deadline — a file or form that has to be somewhere by a day
  upload: { family: 'deadline', kind: 'post' },
  deliver: { family: 'deadline', kind: 'post' },
  // Event — happens at a time, with other people or in a place
  show: { family: 'event', kind: 'conversation' },
  party: { family: 'event', kind: 'conversation' },
  interview: { family: 'event', kind: 'conversation' },
  session: { family: 'event', kind: 'conversation' },
  meeting: { family: 'event', kind: 'conversation' },
  // Paid — money going out
  ads: { family: 'paid', kind: 'ads' },
  budget: { family: 'paid', kind: 'ads' },
  // Milestone — nothing to make or send; a day to notice
  reminder: { family: 'milestone', kind: 'post' },
  review: { family: 'milestone', kind: 'post' },
  milestone: { family: 'milestone', kind: 'post' },
  task: { family: 'milestone', kind: 'post' },
} as const satisfies Record<string, { family: ItemFamily; kind: LegacyKind }>

export type ItemType = keyof typeof ITEM_TYPES

export const ITEM_STATUSES = ['planned', 'inProgress', 'done', 'skipped'] as const
export type ItemStatus = (typeof ITEM_STATUSES)[number]

export const PRIORITIES = ['low', 'normal', 'high'] as const

export function isItemType(value: unknown): value is ItemType {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(ITEM_TYPES, value)
}

export function isItemStatus(value: unknown): value is ItemStatus {
  return typeof value === 'string' && (ITEM_STATUSES as readonly string[]).includes(value)
}

export const familyOf = (type: ItemType): ItemFamily => ITEM_TYPES[type].family

/** Legacy `kind` → the closest type, for events saved before types existed. */
export function typeFromLegacyKind(kind?: string | null): ItemType {
  switch (kind) {
    case 'video':
      return 'reel'
    case 'conversation':
      return 'creator'
    case 'ads':
      return 'ads'
    case 'pitch':
      return 'pitch'
    case 'release':
      return 'release'
    default:
      return 'post'
  }
}

export function categoryOfType(type: ItemType): LegacyCategory {
  if (type === 'release') return 'Release'
  const family = familyOf(type)
  if (family === 'outreach' && type !== 'creator' && type !== 'collab') return 'Pitch'
  if (family === 'paid' || type === 'creator' || type === 'collab' || family === 'event') return 'Promo'
  return 'Content'
}
