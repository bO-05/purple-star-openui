import type { Metadata } from "next";
// Latin subsets only, and only weights the CSS uses. Serif 500 was imported
// but never used. The full imports emitted 91 font files (1.07 MB) and a
// 32 KB stylesheet of @font-face rules for subsets this English app never
// renders. Chinese characters fall back to system serif either way.
import "@fontsource/ibm-plex-serif/latin-400.css";
import "@fontsource/ibm-plex-serif/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-400.css";
import "@fontsource/ibm-plex-sans/latin-500.css";
import "@fontsource/ibm-plex-sans/latin-600.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Purple Star Astrology · Zi Wei Dou Shu as screens",
  description:
    "A Zi Wei Dou Shu chart answered as interface. Tap a palace, ask about love, check compatibility, read timing by decade and month. Built on OpenUI.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
