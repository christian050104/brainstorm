import '@/app/globals.css';

export const metadata = {
  title: 'Momentum Ops — Issue, Action Improvement & Evaluasi Tracker',
  description:
    'Aplikasi React Terpadu untuk Tracking Operasional Collection: Issue Mapping, Prioritas Action, Checklist per PIC, Evaluasi Berkala & AI Reminder',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body className="bg-slate-50 text-slate-900 antialiased selection:bg-teal-100 selection:text-teal-900">
        {children}
      </body>
    </html>
  );
}
