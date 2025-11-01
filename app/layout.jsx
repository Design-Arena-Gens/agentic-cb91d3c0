export const metadata = {
  title: 'Lead Finder Agent',
  description: 'Find leads and contact emails from websites'
};

import './globals.css';

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
