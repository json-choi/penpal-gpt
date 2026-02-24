import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';

import user from './routes/user';
import personality from './routes/personality';
import match from './routes/match';
import chat from './routes/chat';

const app = new Hono();

app.use('*', logger());
app.use('*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
}));

app.get('/', (c) => {
  return c.json({
    name: 'Penpal GPT API',
    version: '1.0.0',
    endpoints: {
      user: {
        'POST /api/user': 'Create/update user profile',
        'GET /api/user/:id': 'Get user profile',
        'PATCH /api/user/:id': 'Update user profile',
        'POST /api/user/:id/introduction': 'Generate introduction',
      },
      personality: {
        'GET /api/personality/questions': 'Get personality test questions',
        'POST /api/personality/submit': 'Submit personality test',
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
        'GET /api/messages/:matchId/topics': 'Get conversation topics',
      },
    },
  });
});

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
