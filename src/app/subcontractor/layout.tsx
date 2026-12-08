import { redirect } from "next/navigation";
import SubcontractorHeader from "@/components/subcontractor-header";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SubcontractorLayout({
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
    .select("full_name, role, subcontractor_id, must_change_password, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!profile) redirect("/");
  if (!profile.is_active) redirect("/login");
  if (profile.must_change_password) redirect("/change-password");
  if (profile.role !== "subcontractor" || !profile.subcontractor_id) {
    redirect("/tickets");
  }

  const { data: subcontractor, error: subcontractorError } = await supabase
    .from("subcontractors")
    .select("name")
    .eq("id", profile.subcontractor_id)
    .maybeSingle();
  if (subcontractorError) throw new Error(subcontractorError.message);
  if (!subcontractor) throw new Error("La empresa de esta cuenta no existe.");

  return (
    <main className="dashboard-page">
      <SubcontractorHeader
        userName={profile.full_name ?? user.email ?? subcontractor.name}
      />
      {children}
    </main>
  );
}
