import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Vanguard 5-Factor Quant Terminal | Dumroo.ai',
  description: 'Institutional 5-Factor Trading Decision System with Gemini PR Intelligence',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="antialiased font-sans">{children}</body>
    </html>
  );
}
