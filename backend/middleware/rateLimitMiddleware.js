const { rateLimit } = require('express-rate-limit');

const isTestEnv = () => process.env.NODE_ENV === 'test';

const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTestEnv,
  message: {
    message: 'Too many AI recommendation requests. Please try again later.',
  },
});

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: isTestEnv,
  message: {
    message: 'Too many authentication attempts. Please try again later.',
  },
});

module.exports = { aiRateLimiter, authRateLimiter };
