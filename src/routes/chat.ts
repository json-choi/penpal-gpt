import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../db';
import { messages, matches, users } from '../db/schema';
import { eq, and, desc, or, not, inArray } from 'drizzle-orm';

const chat = new Hono();

const SendMessageSchema = z.object({
  matchId: z.string().uuid(),
  senderId: z.string().uuid(),
  content: z.string().min(1),
});

// Get conversation for a match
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
      isRead: messages.isRead,
      readAt: messages.readAt,
      createdAt: messages.createdAt,
      sender: {
        id: users.id,
        name: users.name,
        nickname: users.nickname,
      },
    })
    .from(messages)
    .leftJoin(users, eq(messages.senderId, users.id))
    .where(eq(messages.matchId, matchId))
    .orderBy(desc(messages.createdAt));

  return c.json({ messages: conversation.reverse() });
});

// Send a message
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

// Get unread messages for a user
chat.get('/unread/:userId', async (c) => {
  const userId = c.req.param('userId');

  // Get all accepted matches for this user
  const userMatches = await db
    .select()
    .from(matches)
    .where(
      or(
        eq(matches.user1Id, userId),
        eq(matches.user2Id, userId)
      )
    );

  const acceptedMatchIds = userMatches
    .filter(m => m.status === 'accepted')
    .map(m => m.id);

  if (acceptedMatchIds.length === 0) {
    return c.json({ unreadMessages: [], total: 0 });
  }

  // Get unread messages not sent by this user
  const unreadMessages = await db
    .select({
      id: messages.id,
      matchId: messages.matchId,
      senderId: messages.senderId,
      content: messages.content,
      createdAt: messages.createdAt,
      sender: {
        id: users.id,
        name: users.name,
        nickname: users.nickname,
        personalityType: users.personalityType,
        interests: users.interests,
      },
    })
    .from(messages)
    .leftJoin(users, eq(messages.senderId, users.id))
    .where(
      and(
        inArray(messages.matchId, acceptedMatchIds),
        not(eq(messages.senderId, userId)),
        eq(messages.isRead, false)
      )
    )
    .orderBy(desc(messages.createdAt));

  // Group by match
  const groupedByMatch = unreadMessages.reduce((acc, msg) => {
    const matchId = msg.matchId;
    if (!acc[matchId]) {
      const match = userMatches.find(m => m.id === matchId);
      const otherUserId = match?.user1Id === userId ? match?.user2Id : match?.user1Id;
      acc[matchId] = {
        matchId,
        otherUserId,
        messages: [],
      };
    }
    acc[matchId].messages.push(msg);
    return acc;
  }, {} as Record<string, { matchId: string; otherUserId: string; messages: any[] }>);

  return c.json({
    unreadMessages: Object.values(groupedByMatch),
    total: unreadMessages.length,
  });
});

// Mark message as read
chat.patch('/:messageId/read', async (c) => {
  const messageId = c.req.param('messageId');
  const body = await c.req.json();
  const { userId } = z.object({ userId: z.string().uuid() }).parse(body);

  const [message] = await db
    .select()
    .from(messages)
    .where(eq(messages.id, messageId));

  if (!message) {
    return c.json({ error: 'Message not found' }, 404 });
  }

  // Verify user is recipient (not sender)
  if (message.senderId === userId) {
    return c.json({ error: 'Cannot mark your own message as read' }, 400 });
  }

  // Verify user is participant in the match
  const [match] = await db
    .select()
    .from(matches)
    .where(eq(matches.id, message.matchId));

  if (!match || (match.user1Id !== userId && match.user2Id !== userId)) {
    return c.json({ error: 'Not authorized' }, 403 });
  }

  const [updated] = await db
    .update(messages)
    .set({
      isRead: true,
      readAt: new Date(),
    })
    .where(eq(messages.id, messageId))
    .returning();

  return c.json(updated);
});

// Mark all messages in a match as read
chat.post('/:matchId/read-all', async (c) => {
  const matchId = c.req.param('matchId');
  const body = await c.req.json();
  const { userId } = z.object({ userId: z.string().uuid() }).parse(body);

  const [match] = await db
    .select()
    .from(matches)
    .where(eq(matches.id, matchId));

  if (!match) {
    return c.json({ error: 'Match not found' }, 404 });
  }

  if (match.user1Id !== userId && match.user2Id !== userId) {
    return c.json({ error: 'Not authorized' }, 403 });
  }

  // Mark all unread messages not sent by user as read
  const updated = await db
    .update(messages)
    .set({
      isRead: true,
      readAt: new Date(),
    })
    .where(
      and(
        eq(messages.matchId, matchId),
        not(eq(messages.senderId, userId)),
        eq(messages.isRead, false)
      )
    )
    .returning();

  return c.json({ markedAsRead: updated.length });
});

// Get context for reply suggestions (for GPTs)
chat.get('/:matchId/context', async (c) => {
  const matchId = c.req.param('matchId');

  const [match] = await db
    .select()
    .from(matches)
    .where(eq(matches.id, matchId));

  if (!match) {
    return c.json({ error: 'Match not found' }, 404 });
  }

  // Get both users' info
  const [user1] = await db
    .select()
    .from(users)
    .where(eq(users.id, match.user1Id));

  const [user2] = await db
    .select()
    .from(users)
    .where(eq(users.id, match.user2Id));

  // Get recent conversation (last 10 messages)
  const recentMessages = await db
    .select({
      id: messages.id,
      senderId: messages.senderId,
      content: messages.content,
      isRead: messages.isRead,
      createdAt: messages.createdAt,
      senderNickname: users.nickname,
    })
    .from(messages)
    .leftJoin(users, eq(messages.senderId, users.id))
    .where(eq(messages.matchId, matchId))
    .orderBy(desc(messages.createdAt))
    .limit(10);

  return c.json({
    match: {
      id: match.id,
      status: match.status,
      compatibilityScore: match.compatibilityScore,
      matchedAt: match.matchedAt,
    },
    user1: {
      id: user1.id,
      nickname: user1.nickname,
      name: user1.name,
      personalityType: user1.personalityType,
      interests: user1.interests,
      country: user1.country,
      bio: user1.bio,
    },
    user2: {
      id: user2.id,
      nickname: user2.nickname,
      name: user2.name,
      personalityType: user2.personalityType,
      interests: user2.interests,
      country: user2.country,
      bio: user2.bio,
    },
    recentMessages: recentMessages.reverse(),
    totalMessages: recentMessages.length,
  });
});

export default chat;
