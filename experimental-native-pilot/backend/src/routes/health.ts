import express from 'express';
import { logger } from '../utils/logger';
import { getPool } from '../config/database';

const router = express.Router();

router.get('/', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    services: {
      twilio: !!process.env.TWILIO_ACCOUNT_SID,
      slack: !!process.env.SLACK_BOT_TOKEN,
      claude: !!process.env.CLAUDE_API_KEY,
    },
  });
});

// Test database connection
router.get('/db-test', async (req, res) => {
  try {
    logger.info('Testing database connection from Lambda');
    const result = await getPool().query('SELECT NOW() as current_time, version()');
    res.json({
      status: 'db_connected',
      timestamp: new Date().toISOString(),
      dbTime: result.rows[0].current_time,
      dbVersion: result.rows[0].version,
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error('Database test connection failed', { 
      error: errorMessage,
      errorType: error instanceof Error ? error.constructor.name : typeof error,
    });
    res.status(500).json({
      status: 'db_error',
      error: errorMessage,
      timestamp: new Date().toISOString(),
    });
  }
});

export default router;
