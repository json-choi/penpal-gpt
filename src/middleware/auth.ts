import { Context, Next } from 'hono';

export async function apiKeyAuth(c: Context, next: Next) {
  const apiKey = c.req.header('X-API-Key');
  const validApiKey = process.env.API_KEY;

  if (!validApiKey) {
    console.error('API_KEY not configured in environment');
    return c.json({ error: 'Server configuration error' }, 500);
  }

  if (!apiKey || apiKey !== validApiKey) {
    return c.json({ error: 'Unauthorized - Invalid API Key' }, 401);
  }

  await next();
}

// Skip auth for specific paths
export function skipAuthForPaths(paths: string[]) {
  return async (c: Context, next: Next) => {
    const path = c.req.path;
    if (paths.some(p => path.startsWith(p))) {
      return next();
    }
    return apiKeyAuth(c, next);
  };
}
