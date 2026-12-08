import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Café Servicio | Gestión de reparaciones",
  description: "Seguimiento de reparaciones de cafeteras y equipos.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
