import {
  PRIORITIES,
  categoryOfType,
  familyOf,
  isItemStatus,
  isItemType,
  typeFromLegacyKind,
  ITEM_TYPES,
  type ItemStatus,
  type ItemType,
} from './calendar-types.js'
import type { ProjectCalendarEventDto } from './project.types.js'

/**
 * Turns whatever the client (or Ondie) sent for a calendar item into the
 * columns to write. One place decides how type, legacy `kind`, `category`,
 * `status`, `completed` and `postedAt` relate, so they can't drift apart:
 *
 *   - the TYPE is the truth; `kind` and `category` are derived from it;
 *   - STATUS is the truth about progress; `completed` mirrors "done";
 *   - `postedAt` is only ever set for items that are actually published.
 *
 * It works for both create (no `existing`) and partial updates: a key the
 * caller didn't send is left out of the result, so it isn't overwritten.
 */

type Existing = {
  itemType?: string | null
  kind?: string | null
  status?: string | null
  completed?: boolean | null
  postedAt?: Date | null
  isRelease?: boolean | null
} | null

const clip = (value: unknown, max: number) => String(value ?? '').trim().slice(0, max)

function cleanPeople(value: unknown) {
  if (!Array.isArray(value)) return []
  return value
    .map((p: any) => ({
      name: clip(p?.name, 80),
      ...(clip(p?.role, 60) ? { role: clip(p.role, 60) } : {}),
      ...(clip(p?.handle, 80) ? { handle: clip(p.handle, 80) } : {}),
    }))
    .filter((p) => p.name)
    .slice(0, 20)
}

function cleanChecklist(value: unknown) {
  if (!Array.isArray(value)) return []
  return value
    .map((c: any, i: number) => ({
      id: clip(c?.id, 40) || `c${i + 1}`,
      text: clip(c?.text, 200),
      done: Boolean(c?.done),
    }))
    .filter((c) => c.text)
    .slice(0, 50)
}

function cleanDetails(value: unknown) {
  if (!value || typeof value !== 'object') return {}
  const v = value as Record<string, unknown>
  const out: Record<string, string> = {}
  if (clip(v.target, 120)) out.target = clip(v.target, 120)
  if (clip(v.budget, 60)) out.budget = clip(v.budget, 60)
  if (clip(v.url, 400)) out.url = clip(v.url, 400)
  if (clip(v.notes, 2000)) out.notes = clip(v.notes, 2000)
  return out
}

export function resolveItemType(
  input: Partial<ProjectCalendarEventDto>,
  existing: Existing,
): ItemType {
  if (isItemType(input.itemType)) return input.itemType
  if (input.isRelease) return 'release'
  if (input.kind !== undefined && !existing) return typeFromLegacyKind(input.kind)
  if (existing && isItemType(existing.itemType)) return existing.itemType
  if (input.kind !== undefined) return typeFromLegacyKind(input.kind)
  return typeFromLegacyKind(existing?.kind)
}

export function buildCalendarFields(
  input: Partial<ProjectCalendarEventDto>,
  existing: Existing,
  parseDay: (iso: string) => Date,
): Record<string, any> {
  const data: Record<string, any> = {}

  // ── Type, and the coarser fields derived from it ──
  const typeGiven = input.itemType !== undefined || input.kind !== undefined || input.isRelease !== undefined
  const type = resolveItemType(input, existing)
  if (typeGiven || !existing) {
    data.itemType = type
    data.kind = ITEM_TYPES[type].kind
    // A caller that names a legacy category but no type keeps its category.
    data.category = isItemType(input.itemType) || !input.category ? categoryOfType(type) : input.category
    if (type === 'release') data.isRelease = true
  }
  const family = familyOf(type)

  // ── Progress ──
  const progressGiven = input.status !== undefined || input.completed !== undefined || input.postedAt !== undefined
  if (progressGiven || !existing) {
    let status: ItemStatus
    if (isItemStatus(input.status)) status = input.status
    else if (input.completed !== undefined) {
      status = input.completed ? 'done' : existing?.status === 'inProgress' ? 'inProgress' : 'planned'
    } else if (input.postedAt) status = 'done'
    else if (existing && isItemStatus(existing.status)) status = existing.status
    else status = existing?.completed ? 'done' : 'planned'

    data.status = status
    data.completed = status === 'done'

    if (input.postedAt !== undefined) {
      data.postedAt = input.postedAt ? new Date(input.postedAt) : null
    } else if (family === 'publish') {
      if (status === 'done' && !existing?.postedAt) data.postedAt = new Date()
      if (status !== 'done' && existing?.postedAt) data.postedAt = null
    } else if (existing?.postedAt) {
      data.postedAt = null
    }
  }

  // ── Everything else, only when sent ──
  if (input.endDate !== undefined) data.endDate = input.endDate ? parseDay(input.endDate) : null
  if (input.durationMin !== undefined) {
    const n = Math.round(Number(input.durationMin))
    data.durationMin = Number.isFinite(n) && n > 0 ? Math.min(n, 24 * 60) : null
  }
  if (input.location !== undefined) data.location = clip(input.location, 160) || null
  if (input.people !== undefined) data.people = cleanPeople(input.people)
  if (input.checklist !== undefined) data.checklist = cleanChecklist(input.checklist)
  if (input.priority !== undefined) {
    data.priority = (PRIORITIES as readonly string[]).includes(String(input.priority)) ? input.priority : null
  }
  if (input.assignee !== undefined) data.assignee = clip(input.assignee, 120) || null
  if (input.details !== undefined) data.details = cleanDetails(input.details)

  return data
}
