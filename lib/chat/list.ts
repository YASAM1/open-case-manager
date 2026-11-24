import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";

// The signed-in user's chats, newest first (F084). Chats are private to their owner.
export function listChats(userId: string, limit = 50) {
  return db.select({ id: schema.chat.id, title: schema.chat.title, updatedAt: schema.chat.updatedAt })
    .from(schema.chat).where(eq(schema.chat.userId, userId)).orderBy(desc(schema.chat.updatedAt)).limit(limit).all();
}
