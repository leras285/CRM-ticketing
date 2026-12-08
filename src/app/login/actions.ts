"use server";

import { redirect } from "next/navigation";
import {
  createSupabaseAdminClient,
  isSupabaseAdminConfigured,
} from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  isValidUsername,
  normalizeUsername,
} from "@/lib/usernames";

export type LoginState = { error: string | null };

export async function signIn(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const identifier = String(formData.get("username") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!identifier || !password) {
    return { error: "Escribe tu usuario y contraseña." };
  }

  let email = identifier.toLowerCase();
  if (!identifier.includes("@")) {
    const username = normalizeUsername(identifier);
    if (!isValidUsername(username) || !isSupabaseAdminConfigured()) {
      return {
        error: "No se pudo iniciar sesión. Revisa tus datos.",
      };
    }

    const adminClient = createSupabaseAdminClient();
    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("id")
      .eq("username", username)
      .eq("is_active", true)
      .maybeSingle();
    if (profileError) throw new Error(profileError.message);
    if (!profile) {
      return { error: "No se pudo iniciar sesión. Revisa tus datos." };
    }

    const { data: userResult, error: userError } =
      await adminClient.auth.admin.getUserById(profile.id);
    if (userError) throw new Error(userError.message);
    if (!userResult.user?.email) {
      return { error: "No se pudo iniciar sesión. Revisa tus datos." };
    }
    email = userResult.user.email;
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) return { error: "No se pudo iniciar sesión. Revisa tus datos." };
  if (!data.user) {
    return { error: "No se pudo iniciar sesión. Revisa tus datos." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("must_change_password, is_active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);
  if (!profile?.is_active) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) throw new Error(signOutError.message);
    return { error: "No se pudo iniciar sesión. Revisa tus datos." };
  }
  if (profile?.must_change_password) redirect("/change-password");

  redirect("/");
}
