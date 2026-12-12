import type { Metadata } from "next";
import { Anton, Bricolage_Grotesque, Space_Grotesk, Yusei_Magic } from "next/font/google";
import "./globals.css";

const anton = Anton({
  weight: "400",
  variable: "--font-anton",
  subsets: ["latin"],
});

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

const yuseiMagic = Yusei_Magic({
  weight: "400",
  variable: "--font-yusei-magic",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "大喜利",
  description: "最大100人で遊べる大喜利ゲーム",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      className={`${anton.variable} ${bricolage.variable} ${spaceGrotesk.variable} ${yuseiMagic.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans bg-background text-on-background">{children}</body>
    </html>
  );
}
