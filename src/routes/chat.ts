import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../db';
import { messages, matches, users } from '../db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { suggestConversationTopics } from '../lib/gpt';

const chat = new Hono();

const SendMessageSchema = z.object({
  matchId: z.string().uuid(),
  senderId: z.string().uuid(),
  content: z.string().min(1),
});

chat.get('/:matchId', async (c) => {
  const matchId = c.req.param('matchId');

  const [existingMatch] = await db.select().from(matches).where(eq(matches.id, matchId));

  if (!existingMatch) {
    return c.json({ error: 'Match not found' }, 404 });
  }

  if (existingMatch.status !== 'accepted') {
    return c.json({ error: 'Match not accepted yet' }, 400 });
  }

  const conversation = await db
    .select({
      id: messages.id,
      senderId: messages.senderId,
      content: messages.content,
      createdAt: messages.createdAt,
      sender: {
        id: users.id,
        name: users.name,
      },
    })
    .from(messages)
    .leftJoin(users, eq(messages.senderId, users.id))
    .where(eq(messages.matchId, matchId))
    .orderBy(desc(messages.createdAt));

  return c.json({ messages: conversation.reverse() });
});

chat.post('/', async (c) => {
  const body = await c.req.json();
  const validated = SendMessageSchema.parse(body);

  const [existingMatch] = await db.select().from(matches).where(eq(matches.id, validated.matchId));

  if (!existingMatch) {
    return c.json({ error: 'Match not found' }, 404 });
  }

  if (existingMatch.status !== 'accepted') {
    return c.json({ error: 'Match not accepted yet' }, 400 });
  }

  const isParticipant =
    existingMatch.user1Id === validated.senderId ||
    existingMatch.user2Id === validated.senderId;

  if (!isParticipant) {
    return c.json({ error: 'Not authorized to send messages in this match' }, 403 });
  }

  const [newMessage] = await db
    .insert(messages)
    .values({
      matchId: validated.matchId,
      senderId: validated.senderId,
      content: validated.content,
    })
    .returning();

  return c.json(newMessage, 201);
});

chat.get('/:matchId/topics', async (c) => {
  const matchId = c.req.param('matchId');

  const [existingMatch] = await db.select().from(matches).where(eq(matches.id, matchId));

  if (!existingMatch) {
    return c.json({ error: 'Match not found' }, 404 });
  }

  const [user1] = await db.select().from(users).where(eq(users.id, existingMatch.user1Id));
  const [user2] = await db.select().from(users).where(eq(users.id, existingMatch.user2Id));

  const topics = await suggestConversationTopics(
    user1.interests || [],
    user2.interests || [],
    user1.personalityType && user2.personalityType
      ? [user1.personalityType, user2.personalityType]
      : []
  );

  return c.json({ topics });
});

export default chat;
