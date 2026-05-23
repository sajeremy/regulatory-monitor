import "~/styles/globals.css";

import { type Metadata } from "next";
import { Geist } from "next/font/google";

import { TRPCReactProvider } from "~/trpc/react";
import { Nav } from "./_components/nav";

export const metadata: Metadata = {
  title: "Regulatory Change Monitor",
  description:
    "Real-time intelligence on CFPB, SEC, FDIC, NYDFS, and CA DFPI — AI summaries, MPP-gated reports.",
  icons: [{ rel: "icon", url: "/favicon.ico" }],
};

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable} bg-slate-950`}>
      <body className="min-h-screen bg-slate-950 text-white antialiased">
        <TRPCReactProvider>
          <Nav />
          {children}
        </TRPCReactProvider>
      </body>
    </html>
  );
}
