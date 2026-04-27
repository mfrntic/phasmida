import "./globals.css";

export const metadata = {
  title: "Phasmida - Smart Terrarium Monitoring",
  description: "Public platform for Phasmida Smart Cloud, Bio Shop, and developer ecosystem.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
