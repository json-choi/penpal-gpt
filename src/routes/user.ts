import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../db';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';
import { generateIntroduction } from '../lib/gpt';

const user = new Hono();

const CreateUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  language: z.string().default('en'),
  country: z.string().optional(),
  bio: z.string().optional(),
  interests: z.array(z.string()).optional(),
});

const UpdateUserSchema = CreateUserSchema.partial();

user.post('/', async (c) => {
  const body = await c.req.json();
  const validated = CreateUserSchema.parse(body);

  const existing = await db.select().from(users).where(eq(users.email, validated.email));

  if (existing.length > 0) {
    const [updated] = await db
      .update(users)
      .set({
        ...validated,
        updatedAt: new Date(),
      })
      .where(eq(users.email, validated.email))
      .returning();
    return c.json(updated);
  }

  const [created] = await db.insert(users).values(validated).returning();
  return c.json(created, 201);
});

user.get('/:id', async (c) => {
  const id = c.req.param('id');

  const [found] = await db.select().from(users).where(eq(users.id, id));

  if (!found) {
    return c.json({ error: 'User not found' }, 404);
  }

  return c.json(found);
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

  return c.json(updated);
});

user.post('/:id/introduction', async (c) => {
  const id = c.req.param('id');

  const [found] = await db.select().from(users).where(eq(users.id, id));

  if (!found) {
    return c.json({ error: 'User not found' }, 404);
  }

  const introduction = await generateIntroduction(
    found.name,
    found.personalityType || 'Unknown',
    found.interests || [],
    found.bio || undefined
  );

  return c.json({ introduction });
});

export default user;
