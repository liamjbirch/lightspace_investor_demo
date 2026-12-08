import express from 'express';
import commandsRouter from './commands';
import eventsRouter from './events';
import actionsRouter from './actions';

const router = express.Router();

// Slack slash commands
router.use('/commands', commandsRouter);

// Slack events (bot messages, mentions)
router.use('/events', eventsRouter);

// Slack interactive actions (button clicks, etc.)
router.use('/actions', actionsRouter);

export default router;
