import "./globals.css";
import "./console.css";
import "./controller.css";

export const metadata = {
  title: "Admin Yosi Studio Controller",
  description: "Yosi Photo Studio — sales, cash, stock and transfer control room",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#e8edf2",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
