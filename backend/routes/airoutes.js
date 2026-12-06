const express = require('express');
const { recommendDoctor } = require('../controllers/aicontroller');

const router = express.Router();

router.post('/recommend-doctor', recommendDoctor);

module.exports = router;