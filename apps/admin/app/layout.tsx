import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";

export const metadata: Metadata = {
  title: "CHỌNAI Admin",
  description: "CHỌNAI Admin Web",
};

// tokens/typography.json: fontFamily = 'Be Vietnam Pro' (APPROVED DESIGN
// DECISION, CHONAI_SOURCE_CONFLICT_DECISIONS.md) — self-hosted via
// next/font so the canonical typeface actually renders instead of
// silently falling back to system-ui.
const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam-pro",
  display: "swap",
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body>{children}</body>
    </html>
  );
}
