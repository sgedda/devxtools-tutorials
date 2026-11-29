import type { Metadata } from 'next'
import Link from 'next/link'
import { MswBoot } from '@/components/MswBoot'
import { browserMswEnabled } from '@/lib/config'
import './globals.css'

export const metadata: Metadata = {
  title: 'Northwind Supply',
  description: 'Next.js App Router checkout tested with MSW and Playwright',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <MswBoot />
        <header className="topbar">
          <Link href="/" className="brand">
            <span className="brand-mark" aria-hidden="true">N</span>
            Northwind Supply
          </Link>
          <nav className="tabs" aria-label="Main">
            <Link href="/">Catalog</Link>
            <Link href="/checkout">Checkout</Link>
          </nav>
          <span className={`api-pill ${browserMswEnabled ? 'mocked' : 'live'}`} data-testid="api-mode">
            {browserMswEnabled ? 'Upstream API: MSW (Node + browser)' : 'Upstream API: live'}
          </span>
        </header>
        <main className="content">{children}</main>
      </body>
    </html>
  )
}
