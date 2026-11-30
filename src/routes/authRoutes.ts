import { Router } from 'express';
import {
  sendOtp,
  verifyOtp,
  googleAuth,
  getCurrentUser,
  getVaultStepUpStatus,
  sendVaultStepUpCode,
  verifyVaultStepUpCode,
} from '../controllers/authController.js';
import {
  otpRateLimiter,
  loginRateLimiter,
  vaultStepUpSendLimiter,
  vaultStepUpVerifyLimiter,
} from '../middleware/rateLimiter.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/send-otp', otpRateLimiter, sendOtp);
router.post('/verify-otp', loginRateLimiter, verifyOtp);
router.post('/google', loginRateLimiter, googleAuth);
router.get('/me', requireAuth, getCurrentUser);

// Vault Step-Up Verification (dedicated authenticated 6-digit email code + 30-min unlock)
router.get('/vault-stepup/status', requireAuth, getVaultStepUpStatus);
router.post('/vault-stepup/send', requireAuth, vaultStepUpSendLimiter, sendVaultStepUpCode);
router.post('/vault-stepup/verify', requireAuth, vaultStepUpVerifyLimiter, verifyVaultStepUpCode);

export default router;
