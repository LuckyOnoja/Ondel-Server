"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const axios_1 = __importDefault(require("axios"));
const router = (0, express_1.Router)();
// Lightweight in-memory WAV cache so repeated lines play instantly
const ttsCache = new Map();
const MAX_CACHE = 40;
function pcm16ToWav(pcm, sampleRate = 24000, channels = 1) {
    const header = Buffer.alloc(44);
    const byteRate = sampleRate * channels * 2;
    const blockAlign = channels * 2;
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + pcm.length, 4);
    header.write('WAVE', 8);
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20); // PCM
    header.writeUInt16LE(channels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(byteRate, 28);
    header.writeUInt16LE(blockAlign, 32);
    header.writeUInt16LE(16, 34); // bits per sample
    header.write('data', 36);
    header.writeUInt32LE(pcm.length, 40);
    return Buffer.concat([header, pcm]);
}
router.post('/tts', async (req, res) => {
    try {
        const text = String(req.body?.text ?? '').trim().slice(0, 420);
        const role = req.body?.role === 'producer' ? 'producer' : 'artist';
        const style = String(req.body?.style ?? '').trim().slice(0, 180);
        if (!text) {
            res.status(400).json({ success: false, message: 'text is required' });
            return;
        }
        const apiKey = process.env.GEMINI_API_KEY;
        if (!apiKey) {
            res.status(503).json({ success: false, message: 'GEMINI_API_KEY not configured' });
            return;
        }
        const cacheKey = `${role}|${style}|${text}`;
        const cached = ttsCache.get(cacheKey);
        if (cached) {
            res.setHeader('Content-Type', 'audio/wav');
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.send(cached);
            return;
        }
        const voiceName = role === 'producer' ? 'Fenrir' : 'Puck';
        const persona = role === 'producer'
            ? 'Speak like a charismatic, hyped-up young music producer in a studio who just heard a smash hit. Natural, warm, authentic.'
            : 'Speak like a real 19-year-old aspiring music artist talking naturally in your bedroom. Casual, authentic teenage human voice, real inflection, never robotic.';
        const direction = style ? `${persona} Delivery note: ${style}` : persona;
        const promptText = `${direction}\n\nSay this naturally:\n${text}`;
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(apiKey)}`;
        const response = await axios_1.default.post(url, {
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                    voiceConfig: {
                        prebuiltVoiceConfig: {
                            voiceName,
                        },
                    },
                },
            },
        }, { timeout: 15000 });
        const inline = response.data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (!inline?.data) {
            res.status(502).json({ success: false, message: 'No audio returned from Gemini TTS' });
            return;
        }
        const rawBuf = Buffer.from(inline.data, 'base64');
        const mime = inline.mimeType || 'audio/L16;rate=24000';
        let wavBuf;
        if (mime.includes('wav')) {
            wavBuf = rawBuf;
        }
        else {
            const rateMatch = /rate=(\d+)/.exec(mime);
            const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
            wavBuf = pcm16ToWav(rawBuf, sampleRate, 1);
        }
        if (ttsCache.size >= MAX_CACHE) {
            const firstKey = ttsCache.keys().next().value;
            if (firstKey)
                ttsCache.delete(firstKey);
        }
        ttsCache.set(cacheKey, wavBuf);
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.send(wavBuf);
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : 'TTS failed';
        console.error('[game/tts]', msg);
        res.status(502).json({ success: false, message: msg });
    }
});
exports.default = router;
