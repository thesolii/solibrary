import type { Metadata } from "next";
import "./globals.css";
import "./immersive.css";

export const metadata: Metadata = {
  title: "Solibrary — Step inside a world of books",
  description: "An entire bookstore inside a 3D library. Scroll through the aisles, look along the shelves, and discover your next story in Solibrary.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
