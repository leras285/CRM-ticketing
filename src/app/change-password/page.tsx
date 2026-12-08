import { redirect } from "next/navigation";
import ChangeTemporaryPasswordForm from "@/components/change-temporary-password-form";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("must_change_password, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!profile) redirect("/");
  if (!profile.is_active) redirect("/login");
  if (!profile.must_change_password) redirect("/");

  return (
    <main className="setup-page">
      <section className="login-card">
        <div className="brand-mark">CS</div>
        <p className="eyebrow">PRIMER ACCESO</p>
        <h1>Cambia tu contraseña</h1>
        <p className="muted">
          Antes de continuar, sustituye la contraseña temporal por una propia
          de al menos 10 caracteres. No puedes reutilizar ninguna de tus tres
          últimas contraseñas elegidas por ti; las temporales no cuentan.
        </p>
        <ChangeTemporaryPasswordForm />
      </section>
    </main>
  );
}
