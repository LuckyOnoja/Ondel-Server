import { Router } from 'express';
import { sendOtp, verifyOtp, googleAuth, getCurrentUser } from '../controllers/authController.js';
import { otpRateLimiter, loginRateLimiter } from '../middleware/rateLimiter.js';
import { requireAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.post('/send-otp', otpRateLimiter, sendOtp);
router.post('/verify-otp', loginRateLimiter, verifyOtp);
router.post('/google', loginRateLimiter, googleAuth);
router.get('/me', requireAuth, getCurrentUser);

export default router;
