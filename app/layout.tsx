import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Source_Serif_4 } from "next/font/google";
import Sidebar from "@/components/Sidebar";
import { getCurrentUser, sidebarLabel } from "@/lib/current-user";
import { getSidebarCounts } from "@/lib/sidebar-counts";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter" });
const jetbrains = JetBrains_Mono({ subsets: ["latin", "latin-ext"], variable: "--font-jetbrains" });
const sourceSerif = Source_Serif_4({ subsets: ["latin", "latin-ext"], variable: "--font-source-serif" });

// The sidebar reads live counts and the current user from the database on every request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Open Case Manager · Masai & Masai LLP",
  description: "Open-source case management for a small law firm (learning project).",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const counts = await getSidebarCounts();
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable} ${sourceSerif.variable}`}>
      <body>
        <div className="flex h-screen min-w-[1100px] py-2 pr-2">
          <Sidebar user={{ initials: user.initials, label: sidebarLabel(user) }} counts={counts} />
          {children}
        </div>
      </body>
    </html>
  );
}
