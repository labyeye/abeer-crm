const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const {
  verifyWebhook,
  handleWebhook,
  sendMessage,
  getLogs,
  getLog,
  getStats,
} = require('../controller/whatsappController');

// ── Meta webhook endpoints (no auth — Meta calls these directly) ───────────
router.get('/webhook', verifyWebhook);
router.post('/webhook', handleWebhook);

// ── Authenticated CRM endpoints ───────────────────────────────────────────
router.post(
  '/send',
  protect,
  authorize('chairman', 'admin'),
  sendMessage
);

router.get(
  '/logs',
  protect,
  authorize('chairman', 'admin'),
  getLogs
);

router.get(
  '/stats',
  protect,
  authorize('chairman', 'admin'),
  getStats
);

router.get(
  '/logs/:id',
  protect,
  authorize('chairman', 'admin'),
  getLog
);

module.exports = router;
