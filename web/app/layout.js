import { Cinzel } from "next/font/google";
import Script from "next/script";
import { AuthProvider } from "@/lib/auth-context";
import ClarityInit from "@/app/components/ClarityInit";
import "./globals.css";

const DEFAULT_GA_MEASUREMENT_ID = "G-NLCGLEK29F";
const GA_MEASUREMENT_ID = (
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID
  || process.env.NEXT_PUBLIC_ANALYTICS_KEY
  || (process.env.NODE_ENV === "production" ? DEFAULT_GA_MEASUREMENT_ID : "")
).trim();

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
        {GA_MEASUREMENT_ID ? (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${GA_MEASUREMENT_ID}');
              `}
            </Script>
          </>
        ) : null}
        <ClarityInit />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
