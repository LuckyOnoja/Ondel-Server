import './config/env.js';
import path from 'path';
import express from 'express';
import cors from 'cors';
import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import waitlistRoutes from './routes/waitlistRoutes.js';
import leadRoutes from './modules/leads/lead.routes.js';
import discoveryRoutes from './modules/discovery/discovery.routes.js';
import creditRoutes from './modules/credits/credit.routes.js';
import matchingRoutes from './modules/matching/matching.routes.js';
import campaignRoutes from './modules/campaigns/campaign.routes.js';
import songRoutes from './modules/songs/song.routes.js';
import webhookRoutes from './modules/webhooks/webhook.routes.js';
import projectRoutes from './modules/projects/project.routes.js';
import curatorRoutes from './modules/curator/curator.routes.js';
import publicRoutes from './routes/publicRoutes.js';
import gameRoutes from './routes/gameRoutes.js';

export const app = express();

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

const allowedOrigins = new Set<string>(
  [...DEFAULT_CLIENT_ORIGINS, ...CLIENT_ORIGIN_ENV_VARS]
    .filter((v): v is string => Boolean(v))
    .flatMap((v) => v.split(','))
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
);

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // Allow non-browser / same-origin / server-to-server requests with no Origin header
    if (!origin) return callback(null, true);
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
app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

// Allow Google OAuth popups to check window.closed without COOP warnings
app.use((_req, res, next) => {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
});

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Serve static uploads (audio demos)
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'online',
    timestamp: new Date().toISOString(),
    service: 'Ondel Backend API',
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/waitlist', waitlistRoutes);
app.use('/api/v1/leads', leadRoutes);
app.use('/api/leads', leadRoutes);
app.use('/api/v1/discovery', discoveryRoutes);
app.use('/api/v1/credits', creditRoutes);
app.use('/api/v1/matching', matchingRoutes);
app.use('/api/v1/campaigns', campaignRoutes);
app.use('/api/v1/songs', songRoutes);
app.use('/api/v1/projects', projectRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/v1/curator', curatorRoutes);
app.use('/api/curator', curatorRoutes);
app.use('/api/v1/webhooks', webhookRoutes);
app.use('/api/webhooks', webhookRoutes);
app.use('/api/v1/public', publicRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/game', gameRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Endpoint not found' });
});
