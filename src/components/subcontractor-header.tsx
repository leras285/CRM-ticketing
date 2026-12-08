import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default function SubcontractorHeader({
  userName,
}: {
  userName: string;
}) {
  return (
    <header className="topbar admin-topbar">
      <Link className="brand" href="/tickets">
        <span className="brand-mark">CS</span>
        <span>Café Servicio</span>
      </Link>
      <nav aria-label="Empresa" className="admin-navigation">
        <Link className="admin-nav-link" href="/tickets">
          Tickets
        </Link>
        <Link className="admin-nav-link" href="/subcontractor/team">
          Técnicos
        </Link>
      </nav>
      <div className="topbar-user">
        <span className="user-role">Empresa colaboradora</span>
        <span className="user-name">{userName}</span>
        <form
          action={async () => {
            "use server";
            const client = await createClient();
            const { error } = await client.auth.signOut();
            if (error) throw new Error(error.message);
            redirect("/login");
          }}
        >
          <button className="text-button" type="submit">
            Salir
          </button>
        </form>
      </div>
    </header>
  );
}
