"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const navigation = [
  { href: "/tickets", label: "Tickets" },
  { href: "/admin/subcontractors", label: "Empresas" },
  { href: "/admin/technicians", label: "Técnicos" },
  { href: "/admin/users", label: "Usuarios" },
  { href: "/admin/customers", label: "Clientes" },
];

export default function AdminNavigation() {
  const pathname = usePathname();

  return (
    <nav aria-label="Administración" className="admin-navigation">
      {pathname !== "/admin" && (
        <Link className="admin-nav-link admin-nav-home" href="/admin">
          ← Volver al menú
        </Link>
      )}
      {navigation.map((item) => (
        <Link
          aria-current={pathname === item.href ? "page" : undefined}
          className="admin-nav-link"
          href={item.href}
          key={item.href}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
