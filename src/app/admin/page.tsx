import Link from "next/link";

const sections = [
  {
    href: "/tickets",
    number: "01",
    title: "Tickets",
    description:
      "Consulta, crea y gestiona las solicitudes de servicio técnico.",
  },
  {
    href: "/admin/subcontractors",
    number: "02",
    title: "Empresas",
    description:
      "Registra empresas colaboradoras y asígnalas a los tickets.",
  },
  {
    href: "/admin/technicians",
    number: "03",
    title: "Técnicos",
    description:
      "Registra el equipo disponible de cada empresa y crea sus cuentas.",
  },
  {
    href: "/admin/users",
    number: "04",
    title: "Usuarios",
    description:
      "Crea cuentas de administrador, empresa colaboradora o técnico con acceso temporal.",
  },
  {
    href: "/admin/customers",
    number: "05",
    title: "Clientes",
    description:
      "Mantén los datos de contacto listos para crear tickets más rápido.",
  },
];

export default function AdminHome() {
  return (
    <section className="dashboard-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">CENTRO DE OPERACIONES</p>
          <h1>Administración</h1>
          <p className="muted">Elige una sección para continuar.</p>
        </div>
      </div>
      <div className="admin-section-grid">
        {sections.map((section) => (
          <Link
            className="admin-section-card"
            href={section.href}
            key={section.href}
          >
            <span className="admin-section-number">{section.number}</span>
            <h2>{section.title}</h2>
            <p>{section.description}</p>
            <span className="admin-section-open">Abrir sección →</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
