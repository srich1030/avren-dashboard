import "./globals.css";

export const metadata = {
  title: "Avren dashboard",
  description: "Team AI usage overview"
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
