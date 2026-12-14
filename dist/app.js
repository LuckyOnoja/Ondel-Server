"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.app = void 0;
require("./config/env.js");
const path_1 = __importDefault(require("path"));
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const authRoutes_js_1 = __importDefault(require("./routes/authRoutes.js"));
const userRoutes_js_1 = __importDefault(require("./routes/userRoutes.js"));
const waitlistRoutes_js_1 = __importDefault(require("./routes/waitlistRoutes.js"));
const lead_routes_js_1 = __importDefault(require("./modules/leads/lead.routes.js"));
const discovery_routes_js_1 = __importDefault(require("./modules/discovery/discovery.routes.js"));
const credit_routes_js_1 = __importDefault(require("./modules/credits/credit.routes.js"));
const matching_routes_js_1 = __importDefault(require("./modules/matching/matching.routes.js"));
const campaign_routes_js_1 = __importDefault(require("./modules/campaigns/campaign.routes.js"));
const song_routes_js_1 = __importDefault(require("./modules/songs/song.routes.js"));
const webhook_routes_js_1 = __importDefault(require("./modules/webhooks/webhook.routes.js"));
const project_routes_js_1 = __importDefault(require("./modules/projects/project.routes.js"));
const curator_routes_js_1 = __importDefault(require("./modules/curator/curator.routes.js"));
const publicRoutes_js_1 = __importDefault(require("./routes/publicRoutes.js"));
const gameRoutes_js_1 = __importDefault(require("./routes/gameRoutes.js"));
exports.app = (0, express_1.default)();
// Allowed client origins loaded from environment variables
const CLIENT_ORIGIN_ENV_VARS = [
    process.env.FRONTEND_URL,
    process.env.DASHBOARD_URL,
    process.env.WEBSITE_URL,
    process.env.ADMIN_URL,
    process.env.CURATOR_URL,
    process.env.WAITLIST_URL,
    process.env.CORS_ORIGINS,
];
const DEFAULT_CLIENT_ORIGINS = [
    'https://tryondel.com',
    'https://www.tryondel.com',
    'https://app.tryondel.com',
    'https://admin.tryondel.com',
    'https://curators.tryondel.com',
    'https://waitlist.tryondel.com',
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:5175',
    'http://localhost:5176',
    'http://localhost:5177',
];
const allowedOrigins = new Set([...DEFAULT_CLIENT_ORIGINS, ...CLIENT_ORIGIN_ENV_VARS]
    .filter((v) => Boolean(v))
    .flatMap((v) => v.split(','))
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean));
const corsOptions = {
    origin: (origin, callback) => {
        // Allow non-browser / same-origin / server-to-server requests with no Origin header
        if (!origin)
            return callback(null, true);
        const normalized = origin.trim().replace(/\/+$/, '');
        if (allowedOrigins.has(normalized)) {
            return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Auth-Key'],
};
// Global Middlewares
exports.app.use((0, cors_1.default)(corsOptions));
exports.app.options(/.*/, (0, cors_1.default)(corsOptions));
// Allow Google OAuth popups to check window.closed without COOP warnings
exports.app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
});
exports.app.use(express_1.default.json({ limit: '50mb' }));
exports.app.use(express_1.default.urlencoded({ extended: true, limit: '50mb' }));
// Serve static uploads (audio demos)
exports.app.use('/uploads', express_1.default.static(path_1.default.join(process.cwd(), 'uploads')));
// Health check endpoint
exports.app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'online',
        timestamp: new Date().toISOString(),
        service: 'Ondel Backend API',
    });
});
// API Routes
exports.app.use('/api/auth', authRoutes_js_1.default);
exports.app.use('/api/users', userRoutes_js_1.default);
exports.app.use('/api/waitlist', waitlistRoutes_js_1.default);
exports.app.use('/api/v1/leads', lead_routes_js_1.default);
exports.app.use('/api/leads', lead_routes_js_1.default);
exports.app.use('/api/v1/discovery', discovery_routes_js_1.default);
exports.app.use('/api/v1/credits', credit_routes_js_1.default);
exports.app.use('/api/v1/matching', matching_routes_js_1.default);
exports.app.use('/api/v1/campaigns', campaign_routes_js_1.default);
exports.app.use('/api/v1/songs', song_routes_js_1.default);
exports.app.use('/api/v1/projects', project_routes_js_1.default);
exports.app.use('/api/projects', project_routes_js_1.default);
exports.app.use('/api/v1/curator', curator_routes_js_1.default);
exports.app.use('/api/curator', curator_routes_js_1.default);
exports.app.use('/api/v1/webhooks', webhook_routes_js_1.default);
exports.app.use('/api/webhooks', webhook_routes_js_1.default);
exports.app.use('/api/v1/public', publicRoutes_js_1.default);
exports.app.use('/api/public', publicRoutes_js_1.default);
exports.app.use('/api/game', gameRoutes_js_1.default);
// 404 Handler
exports.app.use((req, res) => {
    res.status(404).json({ success: false, message: 'Endpoint not found' });
});
