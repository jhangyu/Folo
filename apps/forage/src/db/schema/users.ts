import { boolean, index, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core"

export const usersTable = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email"),
    name: text("name"),
    handle: text("handle").unique(),
    image: text("image"),
    bio: text("bio"),
    website: text("website"),
    emailVerified: boolean("email_verified").default(false).notNull(),
    twoFactorEnabled: boolean("two_factor_enabled").default(false),
    isAnonymous: boolean("is_anonymous").default(false),
    suspended: boolean("suspended").default(false),
    inactive: boolean("inactive").default(false),
    deleted: boolean("deleted").default(false),
    role: text("role"),
    roleEndAt: timestamp("role_end_at"),
    stripeCustomerId: text("stripe_customer_id"),
    lastLoginMethod: text("last_login_method"),
    appleAppAccountToken: text("apple_app_account_token"),
    socialLinks: jsonb("social_links").$type<{
      twitter?: string
      github?: string
      instagram?: string
      facebook?: string
      youtube?: string
      discord?: string
    }>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("users_email_idx").on(t.email)],
)

// better-auth: session table
export const sessionsTable = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: timestamp("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId), index("sessions_token_idx").on(t.token)],
)

// better-auth: OAuth / linked accounts table
export const accountsTable = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => usersTable.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [
    index("accounts_user_id_idx").on(t.userId),
    index("accounts_provider_account_idx").on(t.providerId, t.accountId),
  ],
)

// better-auth: email / magic-link / password-reset verification tokens
export const verificationsTable = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
)

// better-auth: TOTP two-factor authentication
export const twoFactorTable = pgTable("two_factor", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" })
    .unique(),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
})

export type UserSchema = typeof usersTable.$inferSelect
export type UserInsert = typeof usersTable.$inferInsert
export type SessionSchema = typeof sessionsTable.$inferSelect
export type AccountSchema = typeof accountsTable.$inferSelect
