import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../db';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';

const user = new Hono();

const UpdateUserSchema = z.object({
  name: z.string().min(1).optional(),
  language: z.string().optional(),
  country: z.string().optional(),
  bio: z.string().optional(),
  interests: z.array(z.string()).optional(),
});

user.get('/:id', async (c) => {
  const id = c.req.param('id');

  const [found] = await db.select().from(users).where(eq(users.id, id));

  if (!found) {
    return c.json({ error: 'User not found' }, 404);
  }

  return c.json({
    userId: found.id,
    nickname: found.nickname,
    name: found.name,
    language: found.language,
    country: found.country,
    bio: found.bio,
    interests: found.interests,
    personalityType: found.personalityType,
    personalityScores: found.personalityScores,
  });
});

user.patch('/:id', async (c) => {
  const id = c.req.param('id');
  const body = await c.req.json();
  const validated = UpdateUserSchema.parse(body);

  const [existing] = await db.select().from(users).where(eq(users.id, id));

  if (!existing) {
    return c.json({ error: 'User not found' }, 404);
  }

  const [updated] = await db
    .update(users)
    .set({
      ...validated,
      updatedAt: new Date(),
    })
    .where(eq(users.id, id))
    .returning();

  return c.json({
    userId: updated.id,
    nickname: updated.nickname,
    name: updated.name,
    language: updated.language,
    country: updated.country,
    bio: updated.bio,
    interests: updated.interests,
  });
});

// Get user by nickname
user.get('/nickname/:nickname', async (c) => {
  const nickname = c.req.param('nickname');

  const [found] = await db.select().from(users).where(eq(users.nickname, nickname));

  if (!found) {
    return c.json({ error: 'User not found' }, 404);
  }

  return c.json({
    userId: found.id,
    nickname: found.nickname,
    name: found.name,
    language: found.language,
    country: found.country,
    bio: found.bio,
    interests: found.interests,
    personalityType: found.personalityType,
  });
});

export default user;
