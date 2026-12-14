"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveItemType = resolveItemType;
exports.buildCalendarFields = buildCalendarFields;
const calendar_types_js_1 = require("./calendar-types.js");
const clip = (value, max) => String(value ?? '').trim().slice(0, max);
function cleanPeople(value) {
    if (!Array.isArray(value))
        return [];
    return value
        .map((p) => ({
        name: clip(p?.name, 80),
        ...(clip(p?.role, 60) ? { role: clip(p.role, 60) } : {}),
        ...(clip(p?.handle, 80) ? { handle: clip(p.handle, 80) } : {}),
    }))
        .filter((p) => p.name)
        .slice(0, 20);
}
function cleanChecklist(value) {
    if (!Array.isArray(value))
        return [];
    return value
        .map((c, i) => ({
        id: clip(c?.id, 40) || `c${i + 1}`,
        text: clip(c?.text, 200),
        done: Boolean(c?.done),
    }))
        .filter((c) => c.text)
        .slice(0, 50);
}
function cleanDetails(value) {
    if (!value || typeof value !== 'object')
        return {};
    const v = value;
    const out = {};
    if (clip(v.target, 120))
        out.target = clip(v.target, 120);
    if (clip(v.budget, 60))
        out.budget = clip(v.budget, 60);
    if (clip(v.url, 400))
        out.url = clip(v.url, 400);
    if (clip(v.notes, 2000))
        out.notes = clip(v.notes, 2000);
    return out;
}
function resolveItemType(input, existing) {
    if ((0, calendar_types_js_1.isItemType)(input.itemType))
        return input.itemType;
    if (input.isRelease)
        return 'release';
    if (input.kind !== undefined && !existing)
        return (0, calendar_types_js_1.typeFromLegacyKind)(input.kind);
    if (existing && (0, calendar_types_js_1.isItemType)(existing.itemType))
        return existing.itemType;
    if (input.kind !== undefined)
        return (0, calendar_types_js_1.typeFromLegacyKind)(input.kind);
    return (0, calendar_types_js_1.typeFromLegacyKind)(existing?.kind);
}
function buildCalendarFields(input, existing, parseDay) {
    const data = {};
    // ── Type, and the coarser fields derived from it ──
    const typeGiven = input.itemType !== undefined || input.kind !== undefined || input.isRelease !== undefined;
    const type = resolveItemType(input, existing);
    if (typeGiven || !existing) {
        data.itemType = type;
        data.kind = calendar_types_js_1.ITEM_TYPES[type].kind;
        // A caller that names a legacy category but no type keeps its category.
        data.category = (0, calendar_types_js_1.isItemType)(input.itemType) || !input.category ? (0, calendar_types_js_1.categoryOfType)(type) : input.category;
        if (type === 'release')
            data.isRelease = true;
    }
    const family = (0, calendar_types_js_1.familyOf)(type);
    // ── Progress ──
    const progressGiven = input.status !== undefined || input.completed !== undefined || input.postedAt !== undefined;
    if (progressGiven || !existing) {
        let status;
        if ((0, calendar_types_js_1.isItemStatus)(input.status))
            status = input.status;
        else if (input.completed !== undefined) {
            status = input.completed ? 'done' : existing?.status === 'inProgress' ? 'inProgress' : 'planned';
        }
        else if (input.postedAt)
            status = 'done';
        else if (existing && (0, calendar_types_js_1.isItemStatus)(existing.status))
            status = existing.status;
        else
            status = existing?.completed ? 'done' : 'planned';
        data.status = status;
        data.completed = status === 'done';
        if (input.postedAt !== undefined) {
            data.postedAt = input.postedAt ? new Date(input.postedAt) : null;
        }
        else if (family === 'publish') {
            if (status === 'done' && !existing?.postedAt)
                data.postedAt = new Date();
            if (status !== 'done' && existing?.postedAt)
                data.postedAt = null;
        }
        else if (existing?.postedAt) {
            data.postedAt = null;
        }
    }
    // ── Everything else, only when sent ──
    if (input.endDate !== undefined)
        data.endDate = input.endDate ? parseDay(input.endDate) : null;
    if (input.durationMin !== undefined) {
        const n = Math.round(Number(input.durationMin));
        data.durationMin = Number.isFinite(n) && n > 0 ? Math.min(n, 24 * 60) : null;
    }
    if (input.location !== undefined)
        data.location = clip(input.location, 160) || null;
    if (input.people !== undefined)
        data.people = cleanPeople(input.people);
    if (input.checklist !== undefined)
        data.checklist = cleanChecklist(input.checklist);
    if (input.priority !== undefined) {
        data.priority = calendar_types_js_1.PRIORITIES.includes(String(input.priority)) ? input.priority : null;
    }
    if (input.assignee !== undefined)
        data.assignee = clip(input.assignee, 120) || null;
    if (input.details !== undefined)
        data.details = cleanDetails(input.details);
    return data;
}
