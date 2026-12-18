const express = require('express');
const { recommendDoctor } = require('../controllers/aicontroller');
const { aiRateLimiter } = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.post('/recommend-doctor', aiRateLimiter, recommendDoctor);

module.exports = router;