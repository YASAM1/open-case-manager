import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db, schema } from "@/db";

// Better Auth: email + password sign-in for staff (F019). Secret and URL come from .env
// (BETTER_AUTH_SECRET, BETTER_AUTH_URL). Accounts are created by the seed / admins, never by public sign-up.
export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "sqlite",
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
  emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
  session: { expiresIn: 60 * 60 * 12, updateAge: 60 * 60 }, // 12-hour sessions, refreshed hourly
  user: {
    additionalFields: {
      role: { type: "string", input: false },
      title: { type: "string", input: false },
      initials: { type: "string", input: false },
      avatarColor: { type: "string", input: false },
    },
  },
  telemetry: { enabled: false },
  plugins: [nextCookies()],
});
