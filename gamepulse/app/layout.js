import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

import Sidebar from "@/components/Sidebar";

export const metadata = {
  title: "GamePulse | Mobile Game & App Store Intelligence",
  description: "Real-time Google Play & App Store market intelligence, breakout radar, ASO keyword spy, and revenue analytics.",
  referrer: "no-referrer",
  openGraph: {
    title: "GamePulse | Mobile Game & App Store Intelligence",
    description: "Real-time mobile game rankings, breakout radar, ASO keyword spy, and store analytics.",
    type: "website",
  },
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable}`}
      data-theme="dark"
    >
      <body>
        <div className="app-shell">
          <Sidebar />
          <main className="main-content">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
