import { relations } from "drizzle-orm"

import { actionsTable } from "./actions"
import { collectionsTable } from "./collections"
import { entriesTable } from "./entries"
import { feedsTable } from "./feeds"
import { inboxesTable } from "./inboxes"
import { listsTable } from "./lists"
import { readStatusTable } from "./reads"
import { settingsTable } from "./settings"
import { subscriptionsTable } from "./subscriptions"
import { accountsTable, sessionsTable, twoFactorTable, usersTable } from "./users"

export const usersRelations = relations(usersTable, ({ one, many }) => ({
  sessions: many(sessionsTable),
  accounts: many(accountsTable),
  twoFactor: one(twoFactorTable, { fields: [usersTable.id], references: [twoFactorTable.userId] }),
  subscriptions: many(subscriptionsTable),
  settings: one(settingsTable, { fields: [usersTable.id], references: [settingsTable.userId] }),
  inboxes: many(inboxesTable),
  actions: many(actionsTable),
  collections: many(collectionsTable),
  readStatus: many(readStatusTable),
  ownedFeeds: many(feedsTable),
  ownedLists: many(listsTable),
}))

export const sessionsRelations = relations(sessionsTable, ({ one }) => ({
  user: one(usersTable, { fields: [sessionsTable.userId], references: [usersTable.id] }),
}))

export const accountsRelations = relations(accountsTable, ({ one }) => ({
  user: one(usersTable, { fields: [accountsTable.userId], references: [usersTable.id] }),
}))

export const twoFactorRelations = relations(twoFactorTable, ({ one }) => ({
  user: one(usersTable, { fields: [twoFactorTable.userId], references: [usersTable.id] }),
}))

export const feedsRelations = relations(feedsTable, ({ one, many }) => ({
  owner: one(usersTable, { fields: [feedsTable.ownerUserId], references: [usersTable.id] }),
  entries: many(entriesTable),
  subscriptions: many(subscriptionsTable),
}))

export const entriesRelations = relations(entriesTable, ({ one, many }) => ({
  feed: one(feedsTable, { fields: [entriesTable.feedId], references: [feedsTable.id] }),
  readStatus: many(readStatusTable),
  collections: many(collectionsTable),
}))

export const subscriptionsRelations = relations(subscriptionsTable, ({ one }) => ({
  user: one(usersTable, { fields: [subscriptionsTable.userId], references: [usersTable.id] }),
  feed: one(feedsTable, { fields: [subscriptionsTable.feedId], references: [feedsTable.id] }),
  list: one(listsTable, { fields: [subscriptionsTable.listId], references: [listsTable.id] }),
  inbox: one(inboxesTable, { fields: [subscriptionsTable.inboxId], references: [inboxesTable.id] }),
}))

export const readStatusRelations = relations(readStatusTable, ({ one }) => ({
  user: one(usersTable, { fields: [readStatusTable.userId], references: [usersTable.id] }),
  entry: one(entriesTable, { fields: [readStatusTable.entryId], references: [entriesTable.id] }),
}))

export const collectionsRelations = relations(collectionsTable, ({ one }) => ({
  user: one(usersTable, { fields: [collectionsTable.userId], references: [usersTable.id] }),
  entry: one(entriesTable, { fields: [collectionsTable.entryId], references: [entriesTable.id] }),
}))

export const settingsRelations = relations(settingsTable, ({ one }) => ({
  user: one(usersTable, { fields: [settingsTable.userId], references: [usersTable.id] }),
}))

export const inboxesRelations = relations(inboxesTable, ({ one, many }) => ({
  user: one(usersTable, { fields: [inboxesTable.userId], references: [usersTable.id] }),
  subscriptions: many(subscriptionsTable),
}))

export const actionsRelations = relations(actionsTable, ({ one }) => ({
  user: one(usersTable, { fields: [actionsTable.userId], references: [usersTable.id] }),
}))

export const listsRelations = relations(listsTable, ({ one, many }) => ({
  owner: one(usersTable, { fields: [listsTable.ownerUserId], references: [usersTable.id] }),
  subscriptions: many(subscriptionsTable),
}))
