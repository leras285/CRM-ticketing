import Link from "next/link";
import { redirect } from "next/navigation";
import AdminNavigation from "@/components/admin-navigation";
import { createClient } from "@/lib/supabase/server";

export default function AdminHeader({ userName }: { userName: string }) {
  return (
    <header className="topbar admin-topbar">
      <Link className="brand" href="/admin">
        <span className="brand-mark">CS</span>
        <span>Café Servicio</span>
      </Link>
      <AdminNavigation />
      <div className="topbar-user">
        <span className="user-role">Administrador</span>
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
