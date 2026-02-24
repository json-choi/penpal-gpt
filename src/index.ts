import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';

import user from './routes/user';
import personality from './routes/personality';
import match from './routes/match';
import chat from './routes/chat';
import auth from './routes/auth';
import { skipAuthForPaths } from './middleware/auth';

const app = new Hono();

app.use('*', logger());
app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
}));

// API Key authentication (skip for check-nickname endpoint)
app.use('/api/*', skipAuthForPaths(['/api/auth/check-nickname']));

app.get('/', (c) => {
  return c.json({
    name: 'Penpal GPT API',
    version: '2.1.0',
    description: 'Backend API for Penpal GPTs App',
    endpoints: {
      auth: {
        'GET /api/auth/check-nickname/:nickname': 'Check nickname availability (no auth)',
        'POST /api/auth/register': 'Register new user',
        'POST /api/auth/login': 'Login with nickname',
        'GET /api/auth/user/:id': 'Get user by ID',
      },
      user: {
        'GET /api/user/:id': 'Get user profile',
        'PATCH /api/user/:id': 'Update user profile',
        'GET /api/user/nickname/:nickname': 'Get user by nickname',
      },
      personality: {
        'GET /api/personality/questions': 'Get personality test questions',
        'POST /api/personality/save': 'Save personality analysis',
        'GET /api/personality/:userId': 'Get user personality',
      },
      match: {
        'GET /api/match/recommendations/:userId': 'Get match recommendations',
        'POST /api/match': 'Create a match request',
        'POST /api/match/:matchId/accept': 'Accept a match',
        'POST /api/match/:matchId/reject': 'Reject a match',
        'GET /api/match/user/:userId': 'Get user matches',
      },
      chat: {
        'GET /api/messages/:matchId': 'Get conversation',
        'POST /api/messages': 'Send message',
        'GET /api/messages/unread/:userId': 'Get unread messages',
        'PATCH /api/messages/:messageId/read': 'Mark message as read',
        'POST /api/messages/:matchId/read-all': 'Mark all messages as read',
        'GET /api/messages/:matchId/context': 'Get reply context (for GPTs)',
      },
    },
  });
});

app.route('/api/auth', auth);
app.route('/api/user', user);
app.route('/api/personality', personality);
app.route('/api/match', match);
app.route('/api/messages', chat);

app.notFound((c) => {
  return c.json({ error: 'Not found' }, 404);
});

app.onError((err, c) => {
  console.error('Error:', err);
  return c.json({ error: 'Internal server error', message: err.message }, 500);
});

export default app;

export type App = typeof app;
