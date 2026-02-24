import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../db';
import { users, matches } from '../db/schema';
import { eq, and, or, not } from 'drizzle-orm';
import { calculateCompatibility, generateMatchReasons, rankMatches } from '../lib/matching';

const match = new Hono();

const CreateMatchSchema = z.object({
  userId: z.string().uuid(),
  targetUserId: z.string().uuid(),
});

match.get('/recommendations/:userId', async (c) => {
  const userId = c.req.param('userId');

  const [currentUser] = await db.select().from(users).where(eq(users.id, userId));

  if (!currentUser) {
    return c.json({ error: 'User not found' }, 404);
  }

  const existingMatches = await db
    .select()
    .from(matches)
    .where(
      or(eq(matches.user1Id, userId), eq(matches.user2Id, userId))
    );

  const matchedUserIds = new Set(
    existingMatches.flatMap((m) => [m.user1Id, m.user2Id])
  );

  const candidates = await db.select().from(users);

  const availableCandidates = candidates.filter(
    (u) => u.id !== userId && !matchedUserIds.has(u.id)
  );

  const rankedMatches = rankMatches(currentUser, availableCandidates);

  const topMatches = rankedMatches.slice(0, 10);

  const enrichedMatches = await Promise.all(
    topMatches.map(async (m) => {
      const [user] = await db.select().from(users).where(eq(users.id, m.userId));
      return {
        user: {
          id: user.id,
          name: user.name,
          personalityType: user.personalityType,
          interests: user.interests,
          country: user.country,
          language: user.language,
        },
        score: m.score,
        reasons: m.reasons,
      };
    })
  );

  return c.json({ recommendations: enrichedMatches });
});

match.post('/', async (c) => {
  const body = await c.req.json();
  const validated = CreateMatchSchema.parse(body);

  if (validated.userId === validated.targetUserId) {
    return c.json({ error: 'Cannot match with yourself' }, 400 });
  }

  const [user1] = await db.select().from(users).where(eq(users.id, validated.userId));
  const [user2] = await db.select().from(users).where(eq(users.id, validated.targetUserId));

  if (!user1 || !user2) {
    return c.json({ error: 'One or both users not found' }, 404 });
  }

  const existing = await db
    .select()
    .from(matches)
    .where(
      or(
        and(
          eq(matches.user1Id, validated.userId),
          eq(matches.user2Id, validated.targetUserId)
        ),
        and(
          eq(matches.user1Id, validated.targetUserId),
          eq(matches.user2Id, validated.userId)
        )
      )
    );

  if (existing.length > 0) {
    return c.json({ error: 'Match already exists', match: existing[0] }, 400 });
  }

  const score = calculateCompatibility(user1, user2);

  const [newMatch] = await db
    .insert(matches)
    .values({
      user1Id: validated.userId,
      user2Id: validated.targetUserId,
      status: 'pending',
      compatibilityScore: Math.round(score),
    })
    .returning();

  return c.json(newMatch, 201);
});

match.post('/:matchId/accept', async (c) => {
  const matchId = c.req.param('matchId');
  const body = await c.req.json();
  const { userId } = z.object({ userId: z.string().uuid() }).parse(body);

  const [existing] = await db.select().from(matches).where(eq(matches.id, matchId));

  if (!existing) {
    return c.json({ error: 'Match not found' }, 404 });
  }

  if (existing.user1Id !== userId && existing.user2Id !== userId) {
    return c.json({ error: 'Not authorized to accept this match' }, 403 });
  }

  const [updated] = await db
    .update(matches)
    .set({
      status: 'accepted',
      matchedAt: new Date(),
    })
    .where(eq(matches.id, matchId))
    .returning();

  return c.json(updated);
});

match.post('/:matchId/reject', async (c) => {
  const matchId = c.req.param('matchId');
  const body = await c.req.json();
  const { userId } = z.object({ userId: z.string().uuid() }).parse(body);

  const [existing] = await db.select().from(matches).where(eq(matches.id, matchId));

  if (!existing) {
    return c.json({ error: 'Match not found' }, 404 });
  }

  if (existing.user1Id !== userId && existing.user2Id !== userId) {
    return c.json({ error: 'Not authorized to reject this match' }, 403 });
  }

  const [updated] = await db
    .update(matches)
    .set({ status: 'rejected' })
    .where(eq(matches.id, matchId))
    .returning();

  return c.json(updated);
});

match.get('/user/:userId', async (c) => {
  const userId = c.req.param('userId');

  const userMatches = await db
    .select()
    .from(matches)
    .where(
      or(eq(matches.user1Id, userId), eq(matches.user2Id, userId))
    );

  const enrichedMatches = await Promise.all(
    userMatches.map(async (m) => {
      const otherUserId = m.user1Id === userId ? m.user2Id : m.user1Id;
      const [otherUser] = await db.select().from(users).where(eq(users.id, otherUserId));

      return {
        ...m,
        matchedUser: {
          id: otherUser.id,
          name: otherUser.name,
          personalityType: otherUser.personalityType,
          interests: otherUser.interests,
          country: otherUser.country,
        },
      };
    })
  );

  return c.json({ matches: enrichedMatches });
});

export default match;
