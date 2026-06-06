import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MatrixProvider } from "@/contexts/MatrixProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Matrix Chat Sample",
  description: "Next.js + matrix-js-sdk + Synapse + Keycloak sample chat app",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <MatrixProvider>{children}</MatrixProvider>
      </body>
    </html>
  );
}
