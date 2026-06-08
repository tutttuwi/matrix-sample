import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MatrixProvider } from "@/contexts/MatrixProvider";
import { ThemeProvider } from "@/contexts/ThemeProvider";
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

// React 19 では next/script のインライン beforeInteractive がクライアント描画でエラーになるため、
// 初回 HTML 生成時のみ head に埋め込む（ThemeProvider がハイドレーション後も同期する）。
const themeInitScript = `(function(){try{var s=localStorage.getItem("matrix-sample-theme");var t=s==="dark"||s==="light"?s:(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light");document.documentElement.setAttribute("data-theme",t)}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          <MatrixProvider>{children}</MatrixProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
