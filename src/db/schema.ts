import { pgTable, text, timestamp, uuid, jsonb, integer, boolean } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';


export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  nickname: text('nickname').notNull().unique(),
  email: text('email').unique(),
  name: text('name').notNull(),
  personalityType: text('personality_type'),
  personalityScores: jsonb('personality_scores').$type<Record<string, number>>(),
  interests: jsonb('interests').$type<string[]>().default([]),
  language: text('language').notNull().default('en'),
  country: text('country'),
  bio: text('bio'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});


export const matches = pgTable('matches', {
  id: uuid('id').primaryKey().defaultRandom(),
  user1Id: uuid('user1_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  user2Id: uuid('user2_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  status: text('status', { enum: ['pending', 'accepted', 'rejected', 'blocked'] })
    .notNull()
    .default('pending'),
  compatibilityScore: integer('compatibility_score'),
  matchedAt: timestamp('matched_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});


export const messages = pgTable('messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  matchId: uuid('match_id')
    .notNull()
    .references(() => matches.id, { onDelete: 'cascade' }),
  senderId: uuid('sender_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  content: text('content').notNull(),
  isRead: boolean('is_read').notNull().default(false),
  readAt: timestamp('read_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});


export const usersRelations = relations(users, ({ many }) => ({
  matchesAsUser1: many(matches, { relationName: 'user1' }),
  matchesAsUser2: many(matches, { relationName: 'user2' }),
  messages: many(messages),
}));

export const matchesRelations = relations(matches, ({ one, many }) => ({
  user1: one(users, {
    relationName: 'user1',
    fields: [matches.user1Id],
    references: [users.id],
  }),
  user2: one(users, {
    relationName: 'user2',
    fields: [matches.user2Id],
    references: [users.id],
  }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  match: one(matches, {
    fields: [messages.matchId],
    references: [matches.id],
  }),
  sender: one(users, {
    fields: [messages.senderId],
    references: [users.id],
  }),
}));


export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Match = typeof matches.$inferSelect;
export type NewMatch = typeof matches.$inferInsert;
export type Message = typeof messages.$inferSelect;
export type NewMessage = typeof messages.$inferInsert;
