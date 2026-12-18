import "./globals.css"
import "./dialogs.css"
export const metadata = {
  title: "Huddle Poker",
  description: "Play Texas Hold’em, Omaha and Five Card Draw together with play chips.",
  icons: { icon: "/favicon.svg" },
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
