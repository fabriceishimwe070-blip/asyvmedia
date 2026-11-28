import type { Metadata } from 'next';
import './globals.css';
import { getSessionUser } from '@/lib/auth';
import { serialize } from '@/lib/serialize';
import { AppProvider } from '@/client/AppContext';
import { themeBootScript } from '@/client/theme';
import type { AppUser } from '@/client/types';

export const metadata: Metadata = {
  title: 'ASYVMEDIA — Village Cinema, Vertical Shorts & Monetization',
  description:
    'YouTube-style media platform with Instagram-inspired visual styling, vertical shorts, widescreen cinema features, photography exhibitions, live streaming, and monetization.',
};

function safeJson(value: unknown): string {
  return JSON.stringify(value ?? null).replace(/</g, '\\u003c');
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const sessionUser = await getSessionUser().catch(() => null);
  // Prisma returns Decimal instances (watch_hours_total); only plain values may
  // cross the server/client boundary.
  const user = sessionUser ? (serialize(sessionUser) as AppUser) : null;
  const theme = user
    ? { server_mode: user.theme_mode || '', server_accent: user.theme_accent || '', mode: '', accent: '' }
    : { server_mode: '', server_accent: '', mode: '', accent: '' };
  const boot = `
    window.ASYV_THEME = ${safeJson(theme)};
    window.ASYV_LOGGED_IN = ${user ? 'true' : 'false'};
    window.ASYV_ROLE = ${safeJson(user?.role ?? 'guest')};
    ${themeBootScript}
  `;

  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: boot }} />
        <AppProvider initialUser={user}>{children}</AppProvider>
      </body>
    </html>
  );
}
