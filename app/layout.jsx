import "./globals.css";
import "./console.css";

export const metadata = {
  title: "Yosi Photo Studio - Admin",
  description: "Sales, cash and PayProof control room",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#eef1f5",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
