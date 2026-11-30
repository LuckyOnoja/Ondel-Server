"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const authController_js_1 = require("../controllers/authController.js");
const rateLimiter_js_1 = require("../middleware/rateLimiter.js");
const authMiddleware_js_1 = require("../middleware/authMiddleware.js");
const router = (0, express_1.Router)();
router.post('/send-otp', rateLimiter_js_1.otpRateLimiter, authController_js_1.sendOtp);
router.post('/verify-otp', rateLimiter_js_1.loginRateLimiter, authController_js_1.verifyOtp);
router.post('/google', rateLimiter_js_1.loginRateLimiter, authController_js_1.googleAuth);
router.get('/me', authMiddleware_js_1.requireAuth, authController_js_1.getCurrentUser);
// Vault Step-Up Verification (dedicated authenticated 6-digit email code + 30-min unlock)
router.get('/vault-stepup/status', authMiddleware_js_1.requireAuth, authController_js_1.getVaultStepUpStatus);
router.post('/vault-stepup/send', authMiddleware_js_1.requireAuth, rateLimiter_js_1.vaultStepUpSendLimiter, authController_js_1.sendVaultStepUpCode);
router.post('/vault-stepup/verify', authMiddleware_js_1.requireAuth, rateLimiter_js_1.vaultStepUpVerifyLimiter, authController_js_1.verifyVaultStepUpCode);
exports.default = router;
