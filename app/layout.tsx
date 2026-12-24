import type { Metadata } from "next";
import "./globals.css";
import SoundControls from "./sound-controls";

export const metadata: Metadata = {
  title: "Death Note",
  description: "If the Death Note belonged to you, would you use it? An interactive 3D story with two endings and an adaptive score.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}<SoundControls /></body>
    </html>
  );
}
