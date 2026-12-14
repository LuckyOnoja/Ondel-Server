"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.projectService = exports.ProjectService = exports.GRADIENT_PRESETS = void 0;
const prisma_js_1 = require("../../config/prisma.js");
const slugify_js_1 = require("../../utils/slugify.js");
const audio_scrutinizer_service_js_1 = require("../songs/audio-scrutinizer.service.js");
const calendar_fields_js_1 = require("./calendar-fields.js");
const calendar_types_js_1 = require("./calendar-types.js");
const cloudinary_js_1 = require("../../config/cloudinary.js");
const cloudinary_service_js_1 = require("../../services/cloudinary.service.js");
exports.GRADIENT_PRESETS = [
    'linear-gradient(135deg, #8B5CF6 0%, #EC4899 50%, #3B82F6 100%)', // Neon Violet Glow
    'linear-gradient(135deg, #10B981 0%, #06B6D4 50%, #3B82F6 100%)', // Electric Cyan Mint
    'linear-gradient(135deg, #F59E0B 0%, #EF4444 50%, #8B5CF6 100%)', // Solar Ember Fire
    'linear-gradient(135deg, #EC4899 0%, #F43F5E 50%, #F97316 100%)', // Sunset Coral Flare
    'linear-gradient(135deg, #6366F1 0%, #8B5CF6 50%, #D946EF 100%)', // Galactic Indigo
    'linear-gradient(135deg, #00F2FE 0%, #4FACFE 100%)',
    'linear-gradient(135deg, #FA709A 0%, #FEE140 100%)',
    'linear-gradient(135deg, #43E97B 0%, #38F9D7 100%)',
    'linear-gradient(135deg, #FF0844 0%, #FFB199 100%)',
    'linear-gradient(135deg, #F83600 0%, #FE8C00 100%)',
    'linear-gradient(135deg, #B224EF 0%, #7579FF 100%)',
    'linear-gradient(135deg, #9796F0 0%, #FBC7D4 100%)',
    'linear-gradient(135deg, #00C6FF 0%, #0072FF 100%)',
    'linear-gradient(135deg, #F77062 0%, #FE5196 100%)',
    'linear-gradient(135deg, #A8E063 0%, #56AB2F 100%)',
    'linear-gradient(135deg, #E0C3FC 0%, #8EC5FC 100%)',
    'linear-gradient(135deg, #F093FB 0%, #F5576C 100%)',
    'linear-gradient(135deg, #5EE7DF 0%, #B490CA 100%)',
    'linear-gradient(135deg, #C33764 0%, #1D2671 100%)',
    'linear-gradient(135deg, #F12711 0%, #F5AF19 100%)',
];
function toIsoDate(value) {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
        return value.slice(0, 10);
    }
    const d = new Date(value);
    if (Number.isNaN(d.getTime()))
        return new Date().toISOString().split('T')[0];
    return d.toISOString().split('T')[0];
}
function parseIsoDay(iso) {
    const clean = iso.trim().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
        return new Date(`${clean}T12:00:00.000Z`);
    }
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? new Date() : d;
}
function kindToCategory(kind, isRelease) {
    if (isRelease || kind === 'release')
        return 'Release';
    if (kind === 'pitch')
        return 'Pitch';
    if (kind === 'ads' || kind === 'conversation')
        return 'Promo';
    return 'Content';
}
const PROJECT_INCLUDE = {
    songs: {
        include: { campaigns: true, artist: true },
    },
    vaultItems: true,
    calendarEvents: {
        orderBy: { date: 'asc' },
    },
    campaigns: true,
};
class ProjectService {
    mapCalendarEvent(ce) {
        return {
            id: ce.id,
            title: ce.title,
            date: ce.date ? toIsoDate(ce.date) : toIsoDate(new Date()),
            category: (ce.category || 'Content'),
            kind: ce.kind || undefined,
            itemType: (0, calendar_types_js_1.isItemType)(ce.itemType) ? ce.itemType : undefined,
            status: ce.status || (ce.completed ? 'done' : undefined),
            endDate: ce.endDate ? toIsoDate(ce.endDate) : undefined,
            durationMin: typeof ce.durationMin === 'number' ? ce.durationMin : undefined,
            location: ce.location || undefined,
            people: Array.isArray(ce.people) && ce.people.length ? ce.people : undefined,
            checklist: Array.isArray(ce.checklist) && ce.checklist.length ? ce.checklist : undefined,
            priority: ce.priority || undefined,
            assignee: ce.assignee || undefined,
            details: ce.details && typeof ce.details === 'object' && Object.keys(ce.details).length ? ce.details : undefined,
            linkedToId: ce.linkedToId || undefined,
            platforms: Array.isArray(ce.platforms) ? ce.platforms : [],
            caption: ce.caption || undefined,
            captions: ce.captions && typeof ce.captions === 'object' ? ce.captions : undefined,
            why: ce.why || undefined,
            time: ce.time || undefined,
            timeZone: ce.timeZone || undefined,
            remind: Boolean(ce.remind),
            isRelease: Boolean(ce.isRelease),
            fromOndie: Boolean(ce.fromOndie),
            postedAt: ce.postedAt ? new Date(ce.postedAt).toISOString() : undefined,
            attachments: Array.isArray(ce.attachments) ? ce.attachments : undefined,
            songTitle: ce.songTitle || undefined,
            songId: ce.songId || undefined,
            completed: Boolean(ce.completed),
        };
    }
    mapToProjectDto(p) {
        return {
            id: p.id,
            name: p.name,
            releaseType: (p.releaseType || 'SINGLE'),
            gradient: p.gradient || exports.GRADIENT_PRESETS[0],
            createdAt: p.createdAt ? toIsoDate(p.createdAt) : toIsoDate(new Date()),
            releaseTargetDate: p.releaseTargetDate ? toIsoDate(p.releaseTargetDate) : undefined,
            metadata: p.metadata && typeof p.metadata === 'object' ? p.metadata : {},
            songs: (p.songs || []).map((s, idx) => ({
                id: s.id,
                slug: s.slug || undefined,
                title: s.title,
                artistName: s.artist?.name || 'Artist',
                audioUrl: s.audioUrl || undefined,
                audioFileName: s.audioFileName || (s.metadata ? s.metadata.audioFileName : undefined),
                status: 'Strategy Ready',
                releaseDate: undefined, // songs have no release date of their own; the project's releaseTargetDate is the source of truth
                campaignsCount: s.campaigns ? s.campaigns.length : 0,
                gradient: s.gradient || exports.GRADIENT_PRESETS[idx % exports.GRADIENT_PRESETS.length],
                bpm: s.bpm || (s.metadata ? s.metadata.estimatedBpm : undefined) || undefined,
                genre: s.genre || undefined,
                subgenres: s.subgenres || [],
                similarArtists: s.similarArtists || [],
                calendarPlanGenerated: s.calendarPlanGenerated || false,
            })),
            vaultItems: (() => {
                const seen = new Set();
                const list = [];
                for (const v of p.vaultItems || []) {
                    const key = `${v.name}-${v.fileUrl || v.id}`;
                    if (seen.has(key))
                        continue;
                    seen.add(key);
                    list.push({
                        id: v.id,
                        slug: v.slug || undefined,
                        name: v.name,
                        type: v.type,
                        size: v.size,
                        uploadedAt: v.uploadedAt ? toIsoDate(v.uploadedAt) : toIsoDate(new Date()),
                        fileUrl: v.fileUrl || undefined,
                    });
                }
                return list;
            })(),
            calendarEvents: (p.calendarEvents || []).map((ce) => this.mapCalendarEvent(ce)),
            campaigns: (p.campaigns || []).map((c) => ({
                id: c.id,
                title: c.goal || 'Campaign',
                platform: 'TikTok',
                status: (c.status || 'Active'),
                reach: `${c.budgetCredits || 10} Credits`,
            })),
        };
    }
    async getUserProjects(userIdOrEmail) {
        const identifier = userIdOrEmail.toLowerCase().trim();
        let user = await prisma_js_1.prisma.user.findFirst({
            where: {
                OR: [{ id: identifier }, { email: identifier }],
            },
            include: { artists: true },
        });
        if (!user) {
            user = await prisma_js_1.prisma.user.findFirst({
                orderBy: { createdAt: 'desc' },
                include: { artists: true },
            });
        }
        if (!user)
            return [];
        const projects = await prisma_js_1.prisma.project.findMany({
            where: { userId: user.id },
            include: PROJECT_INCLUDE,
            orderBy: { createdAt: 'desc' },
        });
        return projects.map((p) => this.mapToProjectDto(p));
    }
    async getUniqueProjectGradient(userId) {
        const userProjects = await prisma_js_1.prisma.project.findMany({
            where: { userId },
            select: { gradient: true },
        });
        const usedGradients = new Set(userProjects.map((p) => p.gradient));
        const available = exports.GRADIENT_PRESETS.find((g) => !usedGradients.has(g));
        if (available)
            return available;
        return exports.GRADIENT_PRESETS[userProjects.length % exports.GRADIENT_PRESETS.length];
    }
    async getUniqueSongGradient(projectId) {
        const projectSongs = await prisma_js_1.prisma.song.findMany({
            where: { projectId },
            select: { gradient: true },
        });
        const usedGradients = new Set(projectSongs.map((s) => s.gradient).filter(Boolean));
        const available = exports.GRADIENT_PRESETS.find((g) => !usedGradients.has(g));
        if (available)
            return available;
        return exports.GRADIENT_PRESETS[projectSongs.length % exports.GRADIENT_PRESETS.length];
    }
    async syncReleaseDayEvent(projectId, projectName, releaseDateIso) {
        const releaseDate = parseIsoDay(releaseDateIso);
        const existing = await prisma_js_1.prisma.calendarEvent.findFirst({
            where: { projectId, isRelease: true },
        });
        if (existing) {
            await prisma_js_1.prisma.calendarEvent.update({
                where: { id: existing.id },
                data: {
                    title: `${projectName} — Release Day`,
                    date: releaseDate,
                    category: 'Release',
                    kind: 'release',
                    platforms: existing.platforms.length ? existing.platforms : ['all'],
                    isRelease: true,
                },
            });
        }
        else {
            await prisma_js_1.prisma.calendarEvent.create({
                data: {
                    projectId,
                    title: `${projectName} — Release Day`,
                    date: releaseDate,
                    category: 'Release',
                    kind: 'release',
                    platforms: ['all'],
                    isRelease: true,
                },
            });
        }
    }
    async createProject(userIdOrEmail, name, gradient, initialSongTitle, audioFileName, audioUrl, releaseType, releaseTargetDate) {
        const identifier = userIdOrEmail.toLowerCase().trim();
        let user = await prisma_js_1.prisma.user.findFirst({
            where: {
                OR: [{ id: identifier }, { email: identifier }],
            },
            include: { artists: true },
        });
        if (!user) {
            user = await prisma_js_1.prisma.user.create({
                data: {
                    email: identifier,
                    name: name ? name.split(' ')[0] : 'Artist',
                    isVerified: true,
                },
                include: { artists: true },
            });
        }
        let artist = user.artists[0];
        if (!artist) {
            artist = await prisma_js_1.prisma.artist.create({
                data: {
                    userId: user.id,
                    name: user.name || 'Artist',
                    genres: ['Afrobeats'],
                },
            });
        }
        const existingUserProjectsCount = await prisma_js_1.prisma.project.count({
            where: { userId: user.id },
        });
        const gradientSignature = gradient || (await this.getUniqueProjectGradient(user.id));
        const defaultName = existingUserProjectsCount === 0 ? 'Untitled Project' : `Untitled Project ${existingUserProjectsCount + 1}`;
        const projectName = name && name.trim() ? name.trim() : defaultName;
        const validReleaseType = ['SINGLE', 'EP', 'ALBUM'].includes((releaseType || '').toUpperCase())
            ? (releaseType || 'SINGLE').toUpperCase()
            : 'SINGLE';
        const newProject = await prisma_js_1.prisma.project.create({
            data: {
                userId: user.id,
                name: projectName,
                releaseType: validReleaseType,
                gradient: gradientSignature,
                status: 'ACTIVE',
                releaseTargetDate: releaseTargetDate ? parseIsoDay(releaseTargetDate) : null,
            },
            include: PROJECT_INCLUDE,
        });
        if (releaseTargetDate) {
            await this.syncReleaseDayEvent(newProject.id, projectName, releaseTargetDate);
        }
        if (initialSongTitle || audioFileName || audioUrl) {
            const songTitle = initialSongTitle ||
                (audioFileName ? audioFileName.replace(/\.[^/.]+$/, '') : projectName);
            const songGradient = await this.getUniqueSongGradient(newProject.id);
            let slug = (0, slugify_js_1.generateSongSlug)(songTitle);
            let existingSlug = await prisma_js_1.prisma.song.findUnique({ where: { slug } });
            while (existingSlug) {
                slug = (0, slugify_js_1.generateSongSlug)(songTitle);
                existingSlug = await prisma_js_1.prisma.song.findUnique({ where: { slug } });
            }
            await prisma_js_1.prisma.song.create({
                data: {
                    artistId: artist.id,
                    projectId: newProject.id,
                    title: songTitle,
                    slug,
                    genre: 'Afrobeats',
                    audioUrl: audioUrl || null,
                    gradient: songGradient,
                    metadata: audioFileName ? { audioFileName } : undefined,
                },
            });
            if (audioFileName) {
                await prisma_js_1.prisma.vaultItem.create({
                    data: {
                        projectId: newProject.id,
                        name: audioFileName,
                        type: 'master',
                        size: 'Audio File',
                        fileUrl: audioUrl || null,
                    },
                });
            }
        }
        const fullProject = await prisma_js_1.prisma.project.findUnique({
            where: { id: newProject.id },
            include: PROJECT_INCLUDE,
        });
        return this.mapToProjectDto(fullProject || newProject);
    }
    async updateProject(userIdOrEmail, projectId, updates) {
        const project = await prisma_js_1.prisma.project.findUnique({
            where: { id: projectId },
        });
        if (!project)
            throw new Error('Project not found in database');
        const data = {};
        if (typeof updates.name === 'string' && updates.name.trim()) {
            data.name = updates.name.trim();
        }
        if (typeof updates.releaseType === 'string' && ['SINGLE', 'EP', 'ALBUM'].includes(updates.releaseType.toUpperCase())) {
            data.releaseType = updates.releaseType.toUpperCase();
        }
        if (updates.releaseTargetDate !== undefined) {
            data.releaseTargetDate = updates.releaseTargetDate ? parseIsoDay(updates.releaseTargetDate) : null;
        }
        if (updates.metadata && typeof updates.metadata === 'object') {
            const existingMeta = project.metadata && typeof project.metadata === 'object' ? project.metadata : {};
            data.metadata = {
                ...existingMeta,
                ...updates.metadata,
            };
        }
        const updatedProject = await prisma_js_1.prisma.project.update({
            where: { id: projectId },
            data,
            include: PROJECT_INCLUDE,
        });
        if (updates.releaseTargetDate) {
            await this.syncReleaseDayEvent(projectId, updatedProject.name, updates.releaseTargetDate);
        }
        const refreshed = await prisma_js_1.prisma.project.findUnique({
            where: { id: projectId },
            include: PROJECT_INCLUDE,
        });
        return this.mapToProjectDto(refreshed || updatedProject);
    }
    async addSongToProject(userIdOrEmail, projectId, songData) {
        const project = await prisma_js_1.prisma.project.findUnique({
            where: { id: projectId },
            include: { user: { include: { artists: true } } },
        });
        if (!project)
            throw new Error('Project not found in database');
        let artist = project.user.artists[0];
        if (!artist) {
            artist = await prisma_js_1.prisma.artist.create({
                data: {
                    userId: project.userId,
                    name: songData.artistName || 'Artist',
                    genres: [songData.genre || 'Afrobeats'],
                },
            });
        }
        const songGradient = await this.getUniqueSongGradient(project.id);
        let slug = (0, slugify_js_1.generateSongSlug)(songData.title);
        let existingSlug = await prisma_js_1.prisma.song.findUnique({ where: { slug } });
        while (existingSlug) {
            slug = (0, slugify_js_1.generateSongSlug)(songData.title);
            existingSlug = await prisma_js_1.prisma.song.findUnique({ where: { slug } });
        }
        const createdSong = await prisma_js_1.prisma.song.create({
            data: {
                artistId: artist.id,
                projectId: project.id,
                title: songData.title,
                slug,
                genre: songData.genre || 'Afrobeats',
                audioUrl: songData.audioUrl || null,
                gradient: songGradient,
                metadata: songData.audioFileName ? { audioFileName: songData.audioFileName } : undefined,
            },
        });
        if (createdSong.audioUrl) {
            audio_scrutinizer_service_js_1.AudioScrutinizerService.scrutinizeSong(createdSong.id).catch((err) => {
                console.warn('[ProjectService] Background scrutinization failed:', err.message);
            });
        }
        return {
            id: createdSong.id,
            slug: createdSong.slug || slug,
            title: createdSong.title,
            artistName: artist.name,
            audioUrl: createdSong.audioUrl || undefined,
            audioFileName: songData.audioFileName,
            status: 'Strategy Ready',
            releaseDate: undefined, // songs have no release date of their own; the project's releaseTargetDate is the source of truth
            campaignsCount: 0,
            gradient: createdSong.gradient || songGradient,
        };
    }
    async ensureSongForMasterVaultItem(projectId, fileName, fileUrl) {
        const project = await prisma_js_1.prisma.project.findUnique({
            where: { id: projectId },
            include: { user: { include: { artists: true } }, songs: { include: { artist: true } } },
        });
        if (!project)
            return undefined;
        const cleanTitle = fileName
            .replace(/\.[^/.]+$/, '')
            .replace(/_+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim() || project.name;
        // Skip if a song with the same audioUrl or same title already exists in this project
        const duplicate = project.songs.find((s) => (fileUrl && s.audioUrl && s.audioUrl === fileUrl) ||
            s.title.trim().toLowerCase() === cleanTitle.toLowerCase());
        if (duplicate)
            return undefined;
        let artist = project.user.artists[0];
        if (!artist) {
            artist = await prisma_js_1.prisma.artist.create({
                data: {
                    userId: project.userId,
                    name: project.user.name || 'Artist',
                    genres: ['Afrobeats'],
                },
            });
        }
        const songGradient = await this.getUniqueSongGradient(project.id);
        let slug = (0, slugify_js_1.generateSongSlug)(cleanTitle);
        let existingSlug = await prisma_js_1.prisma.song.findUnique({ where: { slug } });
        while (existingSlug) {
            slug = (0, slugify_js_1.generateSongSlug)(cleanTitle);
            existingSlug = await prisma_js_1.prisma.song.findUnique({ where: { slug } });
        }
        const createdSong = await prisma_js_1.prisma.song.create({
            data: {
                artistId: artist.id,
                projectId: project.id,
                title: cleanTitle,
                slug,
                genre: 'Afrobeats',
                audioUrl: fileUrl || null,
                gradient: songGradient,
                metadata: { audioFileName: fileName },
            },
        });
        if (createdSong.audioUrl) {
            audio_scrutinizer_service_js_1.AudioScrutinizerService.scrutinizeSong(createdSong.id).catch((err) => {
                console.warn('[ProjectService] Background scrutinization failed:', err.message);
            });
        }
        return {
            id: createdSong.id,
            slug: createdSong.slug || slug,
            title: createdSong.title,
            artistName: artist.name,
            audioUrl: createdSong.audioUrl || undefined,
            audioFileName: fileName,
            status: 'Strategy Ready',
            releaseDate: undefined, // songs have no release date of their own; the project's releaseTargetDate is the source of truth
            campaignsCount: 0,
            gradient: createdSong.gradient || songGradient,
        };
    }
    async addVaultItemToProject(userIdOrEmail, projectId, itemData) {
        const project = await prisma_js_1.prisma.project.findUnique({
            where: { id: projectId },
        });
        if (!project)
            throw new Error('Project not found in database');
        const itemSlug = (0, slugify_js_1.generateSongSlug)(itemData.name);
        const createdItem = await prisma_js_1.prisma.vaultItem.create({
            data: {
                projectId: project.id,
                name: itemData.name,
                type: itemData.type || 'stem',
                size: itemData.size || 'Unknown size',
                fileUrl: itemData.fileUrl || null,
                slug: itemSlug,
            },
        });
        let syncedSong;
        if (createdItem.type === 'master') {
            syncedSong = await this.ensureSongForMasterVaultItem(project.id, createdItem.name, createdItem.fileUrl || undefined);
        }
        return {
            vaultItem: {
                id: createdItem.id,
                slug: createdItem.slug || undefined,
                name: createdItem.name,
                type: createdItem.type,
                size: createdItem.size,
                uploadedAt: toIsoDate(createdItem.uploadedAt),
                fileUrl: createdItem.fileUrl || undefined,
            },
            song: syncedSong,
        };
    }
    async uploadVaultFileToProject(userIdOrEmail, projectId, fileBuffer, fileName, type = 'master', size) {
        const project = await prisma_js_1.prisma.project.findUnique({
            where: { id: projectId },
        });
        if (!project)
            throw new Error('Project not found in database');
        let fileUrl = undefined;
        if (fileBuffer && fileName) {
            const uploaded = await cloudinary_service_js_1.CloudinaryService.uploadMediaBuffer(fileBuffer, fileName, undefined, {
                folder: 'ondel_vault',
            });
            fileUrl = uploaded.url;
        }
        const itemSlug = (0, slugify_js_1.generateSongSlug)(fileName || 'vault-asset');
        const createdItem = await prisma_js_1.prisma.vaultItem.create({
            data: {
                projectId: project.id,
                name: fileName || 'Uploaded File',
                type: type || 'master',
                size: size || 'Unknown size',
                fileUrl: fileUrl || null,
                slug: itemSlug,
            },
        });
        let syncedSong;
        if (createdItem.type === 'master') {
            syncedSong = await this.ensureSongForMasterVaultItem(project.id, createdItem.name, createdItem.fileUrl || undefined);
        }
        return {
            vaultItem: {
                id: createdItem.id,
                slug: createdItem.slug || undefined,
                name: createdItem.name,
                type: createdItem.type,
                size: createdItem.size,
                uploadedAt: toIsoDate(createdItem.uploadedAt),
                fileUrl: createdItem.fileUrl || undefined,
            },
            song: syncedSong,
        };
    }
    extractCloudinaryPublicId(url) {
        try {
            const uploadIndex = url.indexOf('/upload/');
            if (uploadIndex === -1)
                return null;
            let p = url.substring(uploadIndex + 8);
            if (p.startsWith('v') && p.includes('/')) {
                const slashIndex = p.indexOf('/');
                p = p.substring(slashIndex + 1);
            }
            const lastDotIndex = p.lastIndexOf('.');
            return lastDotIndex !== -1 ? p.substring(0, lastDotIndex) : p;
        }
        catch {
            return null;
        }
    }
    async renameVaultItemInProject(projectId, vaultItemId, newName) {
        const clean = newName.trim();
        if (!clean)
            throw new Error('Name cannot be empty');
        const item = await prisma_js_1.prisma.vaultItem.findFirst({
            where: { id: vaultItemId, projectId },
        });
        if (!item)
            throw new Error('Vault item not found in project');
        const updated = await prisma_js_1.prisma.vaultItem.update({
            where: { id: item.id },
            data: { name: clean },
        });
        let updatedSongDto;
        if (item.type === 'master' && item.fileUrl) {
            const cleanSongTitle = clean.replace(/\.[^/.]+$/, '').trim() || clean;
            const linked = await prisma_js_1.prisma.song.findFirst({
                where: { projectId, audioUrl: item.fileUrl },
                include: { artist: true },
            });
            if (linked) {
                const s = await prisma_js_1.prisma.song.update({
                    where: { id: linked.id },
                    data: { title: cleanSongTitle },
                    include: { artist: true },
                });
                updatedSongDto = {
                    id: s.id,
                    slug: s.slug || undefined,
                    title: s.title,
                    artistName: s.artist?.name || 'Artist',
                    audioUrl: s.audioUrl || undefined,
                    audioFileName: clean,
                    status: 'Strategy Ready',
                    releaseDate: undefined, // songs have no release date of their own; the project's releaseTargetDate is the source of truth
                    campaignsCount: 0,
                    gradient: s.gradient || undefined,
                    genre: s.genre,
                    subgenres: s.subgenres || [],
                    similarArtists: s.similarArtists || [],
                    bpm: s.bpm || undefined,
                };
            }
        }
        return {
            vaultItem: {
                id: updated.id,
                slug: updated.slug || undefined,
                name: updated.name,
                type: updated.type,
                size: updated.size,
                uploadedAt: toIsoDate(updated.uploadedAt),
                fileUrl: updated.fileUrl || undefined,
            },
            song: updatedSongDto,
        };
    }
    async renameSongInProject(projectId, songId, newTitle) {
        const clean = newTitle.trim();
        if (!clean)
            throw new Error('Song title cannot be empty');
        const existing = await prisma_js_1.prisma.song.findFirst({
            where: { id: songId, projectId },
            include: { artist: true },
        });
        if (!existing)
            throw new Error('Song not found in project');
        const updated = await prisma_js_1.prisma.song.update({
            where: { id: existing.id },
            data: { title: clean },
            include: { artist: true },
        });
        if (existing.audioUrl) {
            await prisma_js_1.prisma.vaultItem.updateMany({
                where: { projectId, fileUrl: existing.audioUrl },
                data: { name: clean },
            });
        }
        return {
            id: updated.id,
            slug: updated.slug || undefined,
            title: updated.title,
            artistName: updated.artist?.name || 'Artist',
            audioUrl: updated.audioUrl || undefined,
            audioFileName: updated.metadata?.audioFileName || updated.title,
            status: 'Strategy Ready',
            releaseDate: undefined, // songs have no release date of their own; the project's releaseTargetDate is the source of truth
            campaignsCount: 0,
            gradient: updated.gradient || undefined,
            genre: updated.genre,
            subgenres: updated.subgenres || [],
            similarArtists: updated.similarArtists || [],
            bpm: updated.bpm || undefined,
        };
    }
    async deleteVaultItemFromProject(userIdOrEmail, projectId, vaultItemId) {
        const vaultItem = await prisma_js_1.prisma.vaultItem.findUnique({
            where: { id: vaultItemId },
        });
        if (!vaultItem || vaultItem.projectId !== projectId) {
            throw new Error('Vault item not found in project');
        }
        if (vaultItem.fileUrl && vaultItem.fileUrl.includes('cloudinary.com')) {
            try {
                const publicId = this.extractCloudinaryPublicId(vaultItem.fileUrl);
                if (publicId && (0, cloudinary_js_1.isCloudinaryConfigured)()) {
                    await cloudinary_js_1.cloudinary.uploader.destroy(publicId, { resource_type: 'video' }).catch(() => null);
                    await cloudinary_js_1.cloudinary.uploader.destroy(publicId, { resource_type: 'image' }).catch(() => null);
                    await cloudinary_js_1.cloudinary.uploader.destroy(publicId, { resource_type: 'raw' }).catch(() => null);
                }
            }
            catch (cdnErr) {
                console.warn('⚠️ [Cloudinary] Soft warning purging vault item resource:', cdnErr);
            }
        }
        // Capture linked song titles & project owner before deleting so curator pitches cascade cleanly
        const projectOwner = await prisma_js_1.prisma.project.findUnique({
            where: { id: projectId },
            select: { userId: true },
        });
        const linkedSongs = vaultItem.type === 'master' && vaultItem.fileUrl
            ? await prisma_js_1.prisma.song.findMany({
                where: { projectId, audioUrl: vaultItem.fileUrl },
                select: { title: true },
            })
            : [];
        await prisma_js_1.prisma.vaultItem.delete({
            where: { id: vaultItemId },
        });
        // Keep project songs in sync if this master vault item was linked to a song with the same audioUrl
        if (vaultItem.type === 'master' && vaultItem.fileUrl) {
            await prisma_js_1.prisma.song.deleteMany({
                where: { projectId, audioUrl: vaultItem.fileUrl },
            });
        }
        // Cascade-remove any curator submissions tied to this deleted audio file or song title
        const strippedName = vaultItem.name.replace(/\.[^/.]+$/, '').trim();
        const matchTitles = Array.from(new Set([vaultItem.name.trim(), strippedName, ...linkedSongs.map((s) => s.title.trim())].filter(Boolean)));
        const orClauses = [];
        if (vaultItem.fileUrl) {
            orClauses.push({ audioUrl: vaultItem.fileUrl });
        }
        if (projectOwner?.userId && matchTitles.length) {
            for (const t of matchTitles) {
                orClauses.push({
                    artistUserId: projectOwner.userId,
                    songTitle: { equals: t, mode: 'insensitive' },
                });
            }
        }
        if (orClauses.length) {
            await prisma_js_1.prisma.curatorSubmission.deleteMany({
                where: { OR: orClauses },
            });
        }
        return true;
    }
    async getCalendarEventsForProject(projectId) {
        const events = await prisma_js_1.prisma.calendarEvent.findMany({
            where: { projectId },
            orderBy: { date: 'asc' },
        });
        return events.map((e) => this.mapCalendarEvent(e));
    }
    async addCalendarEventToProject(userIdOrEmail, projectId, eventData) {
        const project = await prisma_js_1.prisma.project.findUnique({
            where: { id: projectId },
        });
        if (!project)
            throw new Error('Project not found in database');
        if (eventData.linkedToId)
            await this.assertValidLink(project.id, null, eventData.linkedToId);
        const typed = (0, calendar_fields_js_1.buildCalendarFields)(eventData, null, parseIsoDay);
        const createdEvent = await prisma_js_1.prisma.calendarEvent.create({
            data: {
                projectId: project.id,
                songId: eventData.songId || null,
                title: eventData.title.trim(),
                date: parseIsoDay(eventData.date),
                category: eventData.category || kindToCategory(eventData.kind, eventData.isRelease),
                kind: eventData.kind || null,
                platforms: Array.isArray(eventData.platforms) ? eventData.platforms : [],
                caption: eventData.caption || null,
                captions: eventData.captions ? eventData.captions : undefined,
                why: eventData.why || null,
                time: eventData.time || null,
                timeZone: eventData.timeZone || null,
                remind: Boolean(eventData.remind),
                isRelease: Boolean(eventData.isRelease),
                fromOndie: Boolean(eventData.fromOndie),
                postedAt: eventData.postedAt ? new Date(eventData.postedAt) : null,
                attachments: eventData.attachments ? eventData.attachments : undefined,
                songTitle: eventData.songTitle || null,
                completed: Boolean(eventData.completed),
                linkedToId: eventData.linkedToId || null,
                // Type, status and the fields derived from them win over the raw values above.
                ...typed,
            },
        });
        return this.mapCalendarEvent(createdEvent);
    }
    /**
     * A link says "this item prepares for that one". It must point at another
     * item in the same project, and never loop back (a feeds b feeds a).
     */
    async assertValidLink(projectId, selfId, targetId) {
        if (selfId && targetId === selfId)
            throw new Error('An item cannot be linked to itself');
        let cursor = targetId;
        for (let depth = 0; cursor && depth < 25; depth++) {
            const row = await prisma_js_1.prisma.calendarEvent.findUnique({
                where: { id: cursor },
                select: { id: true, projectId: true, linkedToId: true },
            });
            if (!row || row.projectId !== projectId)
                throw new Error('Linked item not found in this project');
            if (selfId && row.linkedToId === selfId)
                throw new Error('That link would loop back on itself');
            cursor = row.linkedToId;
        }
    }
    async batchAddCalendarEvents(userIdOrEmail, projectId, events) {
        const project = await prisma_js_1.prisma.project.findUnique({
            where: { id: projectId },
            include: { calendarEvents: true },
        });
        if (!project)
            throw new Error('Project not found in database');
        const existingKeys = new Set(project.calendarEvents.map((e) => `${toIsoDate(e.date)}::${e.title.trim().toLowerCase()}`));
        const created = [];
        // `ref` names let items in one batch point at each other before they have ids.
        const idByRef = new Map();
        const pendingLinks = [];
        for (const ev of events) {
            if (!ev.title?.trim() || !ev.date)
                continue;
            const key = `${toIsoDate(ev.date)}::${ev.title.trim().toLowerCase()}`;
            if (existingKeys.has(key))
                continue;
            existingKeys.add(key);
            const typed = (0, calendar_fields_js_1.buildCalendarFields)({ ...ev, kind: ev.kind ?? (ev.itemType ? undefined : 'post') }, null, parseIsoDay);
            const row = await prisma_js_1.prisma.calendarEvent.create({
                data: {
                    projectId: project.id,
                    songId: ev.songId || null,
                    title: ev.title.trim(),
                    date: parseIsoDay(ev.date),
                    category: ev.category || kindToCategory(ev.kind, ev.isRelease),
                    kind: ev.kind || 'post',
                    platforms: Array.isArray(ev.platforms) ? ev.platforms : [],
                    caption: ev.caption || null,
                    captions: ev.captions ? ev.captions : undefined,
                    why: ev.why || null,
                    time: ev.time || null,
                    timeZone: ev.timeZone || null,
                    remind: Boolean(ev.remind),
                    isRelease: Boolean(ev.isRelease),
                    fromOndie: ev.fromOndie ?? true,
                    postedAt: ev.postedAt ? new Date(ev.postedAt) : null,
                    attachments: ev.attachments ? ev.attachments : undefined,
                    songTitle: ev.songTitle || project.name,
                    completed: Boolean(ev.completed),
                    ...typed,
                },
            });
            if (ev.ref)
                idByRef.set(ev.ref, row.id);
            if (ev.feedsRef)
                pendingLinks.push({ id: row.id, ref: ev.feedsRef });
            created.push(this.mapCalendarEvent(row));
        }
        // Second pass: now every item has an id, wire up "prepares for" links.
        for (const link of pendingLinks) {
            const targetId = idByRef.get(link.ref);
            if (!targetId || targetId === link.id)
                continue;
            const row = await prisma_js_1.prisma.calendarEvent.update({ where: { id: link.id }, data: { linkedToId: targetId } });
            const at = created.findIndex((c) => c.id === link.id);
            if (at >= 0)
                created[at] = this.mapCalendarEvent(row);
        }
        return created;
    }
    async updateCalendarEvent(userIdOrEmail, projectId, eventId, updates) {
        const existing = await prisma_js_1.prisma.calendarEvent.findUnique({
            where: { id: eventId },
        });
        if (!existing || existing.projectId !== projectId) {
            throw new Error('Calendar event not found in project');
        }
        const data = {};
        if (updates.title !== undefined)
            data.title = updates.title.trim();
        if (updates.date !== undefined)
            data.date = parseIsoDay(updates.date);
        if (updates.category !== undefined)
            data.category = updates.category;
        if (updates.kind !== undefined)
            data.kind = updates.kind;
        if (updates.platforms !== undefined)
            data.platforms = updates.platforms;
        if (updates.caption !== undefined)
            data.caption = updates.caption || null;
        if (updates.captions !== undefined)
            data.captions = updates.captions ?? null;
        if (updates.why !== undefined)
            data.why = updates.why || null;
        if (updates.time !== undefined)
            data.time = updates.time || null;
        if (updates.timeZone !== undefined)
            data.timeZone = updates.timeZone || null;
        if (updates.remind !== undefined)
            data.remind = Boolean(updates.remind);
        if (updates.isRelease !== undefined)
            data.isRelease = Boolean(updates.isRelease);
        if (updates.fromOndie !== undefined)
            data.fromOndie = Boolean(updates.fromOndie);
        if (updates.postedAt !== undefined)
            data.postedAt = updates.postedAt ? new Date(updates.postedAt) : null;
        if (updates.attachments !== undefined)
            data.attachments = updates.attachments ?? null;
        if (updates.completed !== undefined)
            data.completed = Boolean(updates.completed);
        if (updates.linkedToId !== undefined) {
            if (updates.linkedToId)
                await this.assertValidLink(projectId, eventId, updates.linkedToId);
            data.linkedToId = updates.linkedToId || null;
        }
        // Type, status and the fields derived from them win over the raw values above.
        Object.assign(data, (0, calendar_fields_js_1.buildCalendarFields)(updates, existing, parseIsoDay));
        const updated = await prisma_js_1.prisma.calendarEvent.update({
            where: { id: eventId },
            data,
        });
        return this.mapCalendarEvent(updated);
    }
    async deleteCalendarEvent(userIdOrEmail, projectId, eventId) {
        const existing = await prisma_js_1.prisma.calendarEvent.findUnique({
            where: { id: eventId },
        });
        if (!existing || existing.projectId !== projectId) {
            throw new Error('Calendar event not found in project');
        }
        // Anything that was preparing for this item no longer has a target.
        await prisma_js_1.prisma.calendarEvent.updateMany({ where: { linkedToId: eventId }, data: { linkedToId: null } });
        await prisma_js_1.prisma.calendarEvent.delete({
            where: { id: eventId },
        });
        return true;
    }
}
exports.ProjectService = ProjectService;
exports.projectService = new ProjectService();
