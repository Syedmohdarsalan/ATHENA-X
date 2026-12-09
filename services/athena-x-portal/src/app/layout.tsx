import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono, Space_Grotesk } from 'next/font/google';
import { AppShell } from '@/components/shell/AppShell';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const display = Space_Grotesk({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

export const metadata: Metadata = {
  title: 'ATHENA-X · Autonomous Reliability OS',
  description: 'AI-native cloud reliability platform: live digital twin, Claude-powered agent swarm, predictive intelligence and policy-guarded self-healing.',
};

export const viewport: Viewport = { themeColor: '#05060a', colorScheme: 'dark' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${inter.variable} ${display.variable} ${mono.variable}`}>
      <body className="font-sans antialiased h-screen w-screen overflow-hidden">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
