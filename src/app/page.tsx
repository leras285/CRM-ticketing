import { redirect } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";

export default async function Home() {
  if (!isSupabaseConfigured()) {
    return (
      <main className="setup-page">
        <section className="setup-card">
          <div className="brand-mark">CS</div>
          <p className="eyebrow">CRM DE SERVICIO TÉCNICO</p>
          <h1>Tu equipo de campo, al día.</h1>
          <p className="muted">
            Añade las credenciales de tu proyecto Supabase en{" "}
            <code>.env.local</code> y ejecuta la configuración indicada en el
            README.
          </p>
        </section>
      </main>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, must_change_password, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) throw new Error(profileError.message);
  if (!profile) {
    return (
      <main className="setup-page">
        <section className="setup-card">
          <div className="brand-mark">CS</div>
          <p className="eyebrow">CUENTA PENDIENTE DE CONFIGURACIÓN</p>
          <h1>Tu usuario aún no tiene un perfil.</h1>
          <p className="muted">
            Pide al administrador que asigne tu rol desde Supabase.
          </p>
        </section>
      </main>
    );
  }

  if (!profile.is_active) redirect("/login");
  if (profile.must_change_password) redirect("/change-password");
  redirect(profile.role === "admin" ? "/admin" : "/tickets");
}
