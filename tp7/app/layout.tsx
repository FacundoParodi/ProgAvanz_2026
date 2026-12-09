import type { Metadata } from 'next';
import './globals.css';

// Metadatos HTML de la aplicación (título de pestaña y descripción)
export const metadata: Metadata = {
  title: 'Monitor de Red en Tiempo Real — TP7',
  description:
    'Panel de monitoreo en tiempo real para 5 nodos de red mediante un simulador de eventos tipo Kafka en memoria.',
};

// Layout raíz (Server Component) que fija idioma español y tema oscuro global
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <body className="min-h-screen bg-slate-950 font-sans text-slate-100 antialiased selection:bg-emerald-500/20 selection:text-emerald-200">
        {children}
      </body>
    </html>
  );
}
