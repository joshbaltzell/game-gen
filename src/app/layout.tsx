import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Dela_Gothic_One, Jersey_15 } from "next/font/google";
import "./globals.css";

const display = Dela_Gothic_One({ variable: "--font-display", weight: "400", subsets: ["latin"] });
const body = Atkinson_Hyperlegible_Next({ variable: "--font-body", subsets: ["latin"] });
const pixel = Jersey_15({ variable: "--font-pixel", weight: "400", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "GameGenerator: fill in the blanks, play the game",
  description: "Type ten words and get a story, a cast, and a three-level platform game made from them.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffc629",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${pixel.variable}`}>
      <body>{children}</body>
    </html>
  );
}
