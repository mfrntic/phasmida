import { Cinzel } from "next/font/google";
import { AuthProvider } from "@/lib/auth-context";
import ClarityInit from "@/app/components/ClarityInit";
import "./globals.css";

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
});

export const metadata = {
  title: "Phasmida - Smart Terrarium Monitoring",
  description: "Public platform for Phasmida Smart Cloud, Bio Shop, and developer ecosystem.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={cinzel.variable}>
      <body>
        <ClarityInit />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
