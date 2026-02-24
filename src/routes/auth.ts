import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../db';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';

const auth = new Hono();

const RegisterSchema = z.object({
  nickname: z.string().min(2).max(20).regex(/^[a-zA-Z0-9_]+$/, 'Nickname can only contain letters, numbers, and underscores'),
  name: z.string().min(1).max(50),
  language: z.string().min(2).max(5).default('en'),
  country: z.string().max(2).optional(),
});

const LoginSchema = z.object({
  nickname: z.string().min(2).max(20),
});

// Check nickname availability
auth.get('/check-nickname/:nickname', async (c) => {
  const nickname = c.req.param('nickname');

  if (!nickname || nickname.length < 2 || nickname.length > 20) {
    return c.json({ available: false, error: 'Nickname must be 2-20 characters' }, 400);
  }

  if (!/^[a-zA-Z0-9_]+$/.test(nickname)) {
    return c.json({ available: false, error: 'Nickname can only contain letters, numbers, and underscores' }, 400 });
  }

  const existing = await db
    .select()
    .from(users)
    .where(eq(users.nickname, nickname))
    .limit(1);

  return c.json({ available: existing.length === 0 });
});

// Register new user
auth.post('/register', async (c) => {
  const body = await c.req.json();
  const validated = RegisterSchema.safeParse(body);

  if (!validated.success) {
    return c.json({ error: 'Invalid input', details: validated.error.flatten() }, 400);
  }

  const { nickname, name, language, country } = validated.data;

  // Double-check nickname availability
  const existing = await db
    .select()
    .from(users)
    .where(eq(users.nickname, nickname))
    .limit(1);

  if (existing.length > 0) {
    return c.json({ error: 'Nickname already taken' }, 409);
  }

  const [user] = await db
    .insert(users)
    .values({
      nickname,
      name,
      language,
      country: country || null,
    })
    .returning();

  return c.json({
    userId: user.id,
    nickname: user.nickname,
    name: user.name,
    language: user.language,
  }, 201);
});

// Login with nickname
auth.post('/login', async (c) => {
  const body = await c.req.json();
  const validated = LoginSchema.safeParse(body);

  if (!validated.success) {
    return c.json({ error: 'Invalid input', details: validated.error.flatten() }, 400);
  }

  const { nickname } = validated.data;

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.nickname, nickname))
    .limit(1);

  if (!user) {
    return c.json({ error: 'User not found' }, 404);
  }

  return c.json({
    userId: user.id,
    nickname: user.nickname,
    name: user.name,
    language: user.language,
    personalityType: user.personalityType,
    interests: user.interests,
    country: user.country,
  });
});

// Get user by ID
auth.get('/user/:id', async (c) => {
  const id = c.req.param('id');

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, id))
    .limit(1);

  if (!user) {
    return c.json({ error: 'User not found' }, 404);
  }

  return c.json({
    userId: user.id,
    nickname: user.nickname,
    name: user.name,
    language: user.language,
    personalityType: user.personalityType,
    interests: user.interests,
    country: user.country,
    bio: user.bio,
  });
});

export default auth;
