import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Geist, Geist_Mono } from "next/font/google";
import { MatrixProvider } from "@/contexts/MatrixProvider";
import { SessionProvider } from "@/contexts/SessionProvider";
import { ThemeProvider } from "@/contexts/ThemeProvider";
import { parseTheme, THEME_COOKIE_KEY } from "@/lib/theme";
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
  title: "Matrix Sample App",
  description:
    "Next.js + Keycloak + matrix-js-sdk + Synapse sample application",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const initialTheme = parseTheme(
    cookieStore.get(THEME_COOKIE_KEY)?.value,
  );

  return (
    <html
      lang="ja"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      data-theme={initialTheme ?? undefined}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider initialTheme={initialTheme}>
          <SessionProvider>
            <MatrixProvider>{children}</MatrixProvider>
          </SessionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
