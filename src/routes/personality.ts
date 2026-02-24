import { Hono } from 'hono';
import { z } from 'zod';
import { db } from '../db';
import { users } from '../db/schema';
import { eq } from 'drizzle-orm';
import { analyzePersonality } from '../lib/gpt';

const personality = new Hono();

const PersonalityTestSchema = z.object({
  userId: z.string().uuid(),
  responses: z.array(
    z.object({
      question: z.string(),
      answer: z.string(),
    })
  ),
});

const PERSONALITY_QUESTIONS = [
  {
    id: 1,
    question: 'How do you prefer to spend your free time?',
    options: [
      'Parties and social gatherings',
      'One-on-one conversations with close friends',
      'Creative hobbies alone',
      'Outdoor adventures',
    ],
  },
  {
    id: 2,
    question: 'When making decisions, you typically rely on:',
    options: [
      'Logic and facts',
      'Gut feeling and intuition',
      'Advice from others',
      'A balance of all the above',
    ],
  },
  {
    id: 3,
    question: 'In a group project, you usually:',
    options: [
      'Take the lead',
      'Support others with ideas',
      'Focus on execution',
      'Keep the team morale high',
    ],
  },
  {
    id: 4,
    question: 'When facing a problem, you prefer to:',
    options: [
      'Think through it thoroughly before acting',
      'Jump in and learn as you go',
      'Seek advice from others',
      'Trust your instincts',
    ],
  },
  {
    id: 5,
    question: 'Your ideal penpal would be someone who:',
    options: [
      'Shares your exact interests',
      'Has completely different perspectives',
      'Is from a different culture',
      'Has similar values but different experiences',
    ],
  },
];

personality.get('/questions', (c) => {
  return c.json({ questions: PERSONALITY_QUESTIONS });
});

personality.post('/submit', async (c) => {
  const body = await c.req.json();
  const validated = PersonalityTestSchema.parse(body);

  const [existingUser] = await db.select().from(users).where(eq(users.id, validated.userId));

  if (!existingUser) {
    return c.json({ error: 'User not found' }, 404);
  }

  const analysis = await analyzePersonality(validated.responses);

  const [updated] = await db
    .update(users)
    .set({
      personalityType: analysis.type,
      personalityScores: analysis.traits,
      interests: analysis.interests,
      updatedAt: new Date(),
    })
    .where(eq(users.id, validated.userId))
    .returning();

  return c.json({
    user: updated,
    analysis,
  });
});

personality.get('/:userId', async (c) => {
  const userId = c.req.param('userId');

  const [found] = await db.select().from(users).where(eq(users.id, userId));

  if (!found) {
    return c.json({ error: 'User not found' }, 404);
  }

  return c.json({
    personalityType: found.personalityType,
    personalityScores: found.personalityScores,
    interests: found.interests,
  });
});

export default personality;
