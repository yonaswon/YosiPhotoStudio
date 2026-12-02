import "./globals.css";

export const metadata = {
  title: "Yosi Photo Studio - Admin",
  description: "Sales, cash and PayProof control room",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
