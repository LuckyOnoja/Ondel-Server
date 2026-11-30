import crypto from 'crypto';
import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import axios from 'axios';
import { prisma } from '../config/prisma.js';
import { redisCache } from '../config/redis.js';
import { sendOtpEmail, sendVaultStepUpEmail } from '../config/mailer.js';
import { env } from '../config/env.js';
import { AuthRequest } from '../middleware/authMiddleware.js';

const googleClient = new OAuth2Client();

const VAULT_OTP_TTL_SECONDS = 600; // 10 minutes
const VAULT_VERIFIED_TTL_SECONDS = 1800; // 30 minutes

function generateOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

function safeEqualCode(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateToken(
  userId: string,
  email: string,
  authProvider: string,
  isAdmin: boolean = false,
  isCurator: boolean = false,
  role: string = 'MEMBER'
): string {
  return jwt.sign(
    { userId, email, authProvider, isAdmin, isCurator, role },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as any }
  );
}

/**
 * Step 1: Request OTP
 * Stores email & OTP temporarily in Redis with 10-min expiration
 */
export async function sendOtp(req: Request, res: Response): Promise<void> {
  try {
    const { email } = req.body;

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ success: false, message: 'Valid email address is required' });
      return;
    }

    const normalizedEmail = email.toLowerCase().trim();
    const otp = generateOtp();

    // Redis key for OTP (10 minutes = 600 seconds)
    const redisKey = `otp:${normalizedEmail}`;
    const otpPayload = JSON.stringify({
      otp,
      createdAt: Date.now(),
      attempts: 0,
    });

    await redisCache.set(redisKey, otpPayload, 600);

    await sendOtpEmail(normalizedEmail, otp);

    res.status(200).json({
      success: true,
      message: 'Verification code sent to your email',
      email: normalizedEmail,
    });
  } catch (error: any) {
    console.error('[sendOtp error]:', error);
    res.status(500).json({ success: false, message: 'Internal server error processing OTP request' });
  }
}

/**
 * Step 2: Verify OTP
 * Checks submitted OTP against Redis.
 * ONLY upon successful verification is the user persisted into PostgreSQL DB!
 */
export async function verifyOtp(req: Request, res: Response): Promise<void> {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      res.status(400).json({ success: false, message: 'Email and verification code (OTP) are required' });
      return;
    }

    const normalizedEmail = email.toLowerCase().trim();
    const redisKey = `otp:${normalizedEmail}`;

    // Retrieve pending OTP from Redis
    const cachedData = await redisCache.get(redisKey);

    if (!cachedData) {
      res.status(400).json({
        success: false,
        message: 'Verification code has expired or was not requested. Please request a new code.',
      });
      return;
    }

    const parsed = JSON.parse(cachedData);

    if (parsed.otp !== otp.toString().trim()) {
      // Track failed attempts in Redis
      parsed.attempts = (parsed.attempts || 0) + 1;
      if (parsed.attempts >= 5) {
        await redisCache.del(redisKey);
        res.status(400).json({ success: false, message: 'Too many invalid attempts. Code invalidated.' });
        return;
      }
      await redisCache.set(redisKey, JSON.stringify(parsed), 600);
      res.status(400).json({ success: false, message: 'Invalid verification code' });
      return;
    }

    // OTP Verified! Delete temporary code from Redis
    await redisCache.del(redisKey);

    let user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          authProvider: 'EMAIL',
          isVerified: true,
        },
      });
    } else if (!user.isVerified) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { isVerified: true },
      });
    }

    // Issue JWT Token
    const token = generateToken(user.id, user.email, user.authProvider, user.isAdmin, user.isCurator, user.role);

    res.status(200).json({
      success: true,
      message: 'Authentication successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        authProvider: user.authProvider,
        isVerified: user.isVerified,
        isAdmin: user.isAdmin,
        isCurator: user.isCurator,
        role: user.role,
      },
    });
  } catch (error: any) {
    console.error('[verifyOtp error]:', error);
    res.status(500).json({ success: false, message: 'Internal server error verifying OTP' });
  }
}

/**
 * Google Auth / OAuth Callback
 * Bypasses OTP flow — directly persists user to PostgreSQL DB automatically.
 */
export async function googleAuth(req: Request, res: Response): Promise<void> {
  try {
    const { credential, email, name, avatarUrl, googleId } = req.body;

    let userEmail = email;
    let userName = name;
    let userAvatar = avatarUrl;
    let gId = googleId;

    // Verify Google ID token or Access Token if credential is provided
    if (credential) {
      try {
        const ticket = await googleClient.verifyIdToken({
          idToken: credential,
          audience: env.GOOGLE_CLIENT_ID || undefined,
        });
        const payload = ticket.getPayload();
        if (payload) {
          userEmail = payload.email;
          userName = payload.name;
          userAvatar = payload.picture;
          gId = payload.sub;
        }
      } catch (tokenErr) {
        // Fallback: Check if credential is an access token
        try {
          const userInfoRes = await axios.get('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${credential}` },
          });
          if (userInfoRes.data?.email) {
            userEmail = userInfoRes.data.email;
            userName = userInfoRes.data.name;
            userAvatar = userInfoRes.data.picture;
            gId = userInfoRes.data.sub;
          }
        } catch (accessErr) {
          console.warn('⚠️ [Google Token Verification Failed]:', tokenErr);
        }
      }
    }

    if (!userEmail) {
      res.status(400).json({ success: false, message: 'Email is required for Google Sign-In' });
      return;
    }

    const normalizedEmail = userEmail.toLowerCase().trim();

    // Directly save / upsert into PostgreSQL DB
    let user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          name: userName || normalizedEmail.split('@')[0],
          avatarUrl: userAvatar,
          authProvider: 'GOOGLE',
          googleId: gId,
          isVerified: true,
        },
      });
    } else {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          isVerified: true,
          googleId: gId || user.googleId,
          avatarUrl: userAvatar || user.avatarUrl,
          name: userName || user.name,
        },
      });
    }

    // Issue JWT Token
    const token = generateToken(user.id, user.email, user.authProvider, user.isAdmin, user.isCurator, user.role);

    res.status(200).json({
      success: true,
      message: 'Google Authentication successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        authProvider: user.authProvider,
        isVerified: user.isVerified,
        isAdmin: user.isAdmin,
        isCurator: user.isCurator,
        role: user.role,
      },
    });
  } catch (error: any) {
    console.error('[googleAuth error]:', error);
    res.status(500).json({ success: false, message: 'Internal server error processing Google Auth' });
  }
}

/*
 * Get current authenticated user details
*/
export async function getCurrentUser(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!req.user?.userId) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        authProvider: true,
        isVerified: true,
        isAdmin: true,
        isCurator: true,
        role: true,
        createdAt: true,
        curatorProfile: {
          select: {
            id: true,
            curatorName: true,
            handle: true,
          },
        },
      },
    });

    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    res.status(200).json({ success: true, user });
  } catch (error: any) {
    console.error('[getCurrentUser error]:', error);
    res.status(500).json({ success: false, message: 'Server error fetching user profile' });
  }
}

/**
 * Vault Step-Up Status
 * Checks whether the signed-in user already confirmed their identity within the last 30 minutes.
 */
export async function getVaultStepUpStatus(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user) {
      res.status(404).json({ success: false, message: 'User not found' });
      return;
    }

    const raw = await redisCache.get(`vault_verified:${user.id}`);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { verifiedAt?: number; expiresAt?: number };
        if (parsed.expiresAt && parsed.expiresAt > Date.now()) {
          res.status(200).json({
            success: true,
            verified: true,
            verifiedAt: parsed.verifiedAt ?? null,
            expiresAt: parsed.expiresAt,
            email: user.email,
          });
          return;
        }
      } catch {
        /* ignore malformed cache entry */
      }
    }

    res.status(200).json({
      success: true,
      verified: false,
      verifiedAt: null,
      expiresAt: null,
      email: user.email,
    });
  } catch (error: any) {
    console.error('[getVaultStepUpStatus error]:', error);
    res.status(500).json({ success: false, message: 'Failed to check Vault verification status' });
  }
}

/**
 * Vault Step-Up Send Code
 * Emails a dedicated 6-digit security code to the signed-in user's account email
 * before downloading or sharing a file from their Vault.
 */
export async function sendVaultStepUpCode(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });

    if (!user?.email) {
      res.status(404).json({ success: false, message: 'No email address found for your account' });
      return;
    }

    const action =
      typeof req.body?.action === 'string' && req.body.action.trim()
        ? req.body.action.trim().slice(0, 140)
        : undefined;

    const otp = generateOtp();
    const redisKey = `vault_otp:${user.id}`;
    const payload = JSON.stringify({
      otp,
      email: user.email.toLowerCase().trim(),
      createdAt: Date.now(),
      attempts: 0,
    });

    await redisCache.set(redisKey, payload, VAULT_OTP_TTL_SECONDS);

    const delivered = await sendVaultStepUpEmail(user.email, otp, action);
    if (!delivered) {
      await redisCache.del(redisKey);
      res.status(502).json({
        success: false,
        message: 'Couldn’t deliver the verification email right now. Please try again in a moment.',
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: 'Verification code sent to your email',
      email: user.email,
      expiresInSeconds: VAULT_OTP_TTL_SECONDS,
    });
  } catch (error: any) {
    console.error('[sendVaultStepUpCode error]:', error);
    res.status(500).json({ success: false, message: 'Failed to send Vault verification code' });
  }
}

/**
 * Vault Step-Up Verify Code
 * Confirms the 6-digit code and unlocks Vault downloads/links for 30 minutes
 * without touching or rotating the user's primary login session.
 */
export async function verifyVaultStepUpCode(req: AuthRequest, res: Response): Promise<void> {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }

    const rawCode = req.body?.code ?? req.body?.otp;
    const submitted = typeof rawCode === 'string' || typeof rawCode === 'number'
      ? String(rawCode).trim()
      : '';

    if (!/^\d{6}$/.test(submitted)) {
      res.status(400).json({ success: false, message: 'Enter all 6 digits from your email.' });
      return;
    }

    const redisKey = `vault_otp:${userId}`;
    const cached = await redisCache.get(redisKey);

    if (!cached) {
      res.status(400).json({
        success: false,
        message: 'That code has expired or wasn’t requested. Send a new code to try again.',
      });
      return;
    }

    const parsed = JSON.parse(cached) as { otp: string; createdAt?: number; attempts?: number };

    if (!safeEqualCode(parsed.otp, submitted)) {
      const nextAttempts = (parsed.attempts || 0) + 1;
      if (nextAttempts >= 5) {
        await redisCache.del(redisKey);
        res.status(400).json({
          success: false,
          message: 'Too many incorrect attempts. Please request a new code.',
        });
        return;
      }
      await redisCache.set(
        redisKey,
        JSON.stringify({ ...parsed, attempts: nextAttempts }),
        VAULT_OTP_TTL_SECONDS
      );
      res.status(400).json({
        success: false,
        message: 'That code didn’t match. Double-check it, or send a new one.',
      });
      return;
    }

    await redisCache.del(redisKey);

    const verifiedAt = Date.now();
    const expiresAt = verifiedAt + VAULT_VERIFIED_TTL_SECONDS * 1000;
    await redisCache.set(
      `vault_verified:${userId}`,
      JSON.stringify({ verifiedAt, expiresAt }),
      VAULT_VERIFIED_TTL_SECONDS
    );

    res.status(200).json({
      success: true,
      verified: true,
      verifiedAt,
      expiresAt,
      message: 'Vault access confirmed for 30 minutes',
    });
  } catch (error: any) {
    console.error('[verifyVaultStepUpCode error]:', error);
    res.status(500).json({ success: false, message: 'Failed to verify Vault code' });
  }
}
