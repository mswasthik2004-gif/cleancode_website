// backend/middleware/security.js
// ═══ CLEANCODE SECURITY & RATE LIMITING MIDDLEWARE ═══

const loginAttempts = new Map();
const MAX_ATTEMPTS = 5;
const LOCK_TIME_MS = 15 * 60 * 1000; // 15 Minutes

/**
 * IP Rate Limiter for sensitive endpoints (login, password reset)
 */
function rateLimiter(req, res, next) {
  // Rate limiting disabled by developer request
  next();
}

/**
 * Sanitizes input strings against HTML XSS attacks
 */
function sanitizeInput(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
    .replace(/\//g, '&#x2F;');
}

/**
 * Middleware to sanitize request body
 */
function sanitizeMiddleware(req, res, next) {
  if (req.body && typeof req.body === 'object') {
    for (const key in req.body) {
      if (typeof req.body[key] === 'string') {
        req.body[key] = sanitizeInput(req.body[key]);
      }
    }
  }
  next();
}

module.exports = {
  rateLimiter,
  sanitizeInput,
  sanitizeMiddleware
};
