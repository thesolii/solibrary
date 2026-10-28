import type { Metadata } from "next";
import { startupRecovery } from "@/lib/startup-recovery";
import "./globals.css";
import "./immersive.css";

export const metadata: Metadata = {
  title: "Solibrary — Step inside a world of books",
  description: "An entire bookstore inside a 3D library. Scroll through the aisles, look along the shelves, and discover your next story in Solibrary.",
  applicationName: "Solibrary",
  manifest: "/manifest.webmanifest?v=book-library",
  icons: {
    icon: { url: "/book-library-icon.png", sizes: "512x512", type: "image/png" },
    apple: { url: "/book-library-apple-icon.png", sizes: "180x180", type: "image/png" },
  },
  appleWebApp: {
    capable: true,
    title: "Solibrary",
    statusBarStyle: "default",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><head><script data-cfasync="false" dangerouslySetInnerHTML={{ __html: startupRecovery }} /></head><body>
    {children}
    <div id="startup-recovery" className="startup-recovery" hidden suppressHydrationWarning role="alert">
      <strong>The library’s scripts couldn’t finish loading.</strong>
      <p>Your connection may have interrupted a download. Reload to try again.</p>
      <a href="/">Reload library</a>
    </div>
  </body></html>;
}
