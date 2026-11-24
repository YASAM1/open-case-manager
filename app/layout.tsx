import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Source_Serif_4 } from "next/font/google";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getCurrentUser } from "@/lib/current-user";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter" });
const jetbrains = JetBrains_Mono({ subsets: ["latin", "latin-ext"], variable: "--font-jetbrains" });
const sourceSerif = Source_Serif_4({ subsets: ["latin", "latin-ext"], variable: "--font-source-serif" });

export const metadata: Metadata = {
  title: "Open Case Manager · Masai & Masai LLP",
  description: "Open-source case management for a small law firm (learning project).",
};

// F096: the signed-in person's theme is set on <html> during the server render, so there is no light flash.
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const me = await getCurrentUser();
  const theme = me ? db.select({ theme: schema.user.theme }).from(schema.user).where(eq(schema.user.id, me.id)).get()?.theme ?? "light" : "light";
  return (
    <html lang="en" data-theme={theme} className={`${inter.variable} ${jetbrains.variable} ${sourceSerif.variable}`}>
      <body>{children}</body>
    </html>
  );
}
