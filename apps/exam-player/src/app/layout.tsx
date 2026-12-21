import type { Metadata, Viewport } from 'next';
import { ThemeProvider, Toaster } from '@oes/ui';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Exam Player', template: '%s · Exam Player' },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
