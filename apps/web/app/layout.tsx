import "@fontsource-variable/inter";
import "@fontsource-variable/manrope";
import "./globals.css";
export const metadata = {
  title: "KhelSetu • Athletics",
  description: "Record jumps and follow up with your athletics coach.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
