import { redirect } from "next/navigation";
import AdminHeader from "@/components/admin-header";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("full_name, role, must_change_password, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!profile?.is_active) redirect("/login");
  if (profile?.must_change_password) redirect("/change-password");
  if (profile?.role !== "admin") redirect("/tickets");

  return (
    <main className="dashboard-page">
      <AdminHeader userName={profile.full_name ?? user.email ?? "Usuario"} />
      {children}
    </main>
  );
}
