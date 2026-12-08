"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { hashPassword, passwordMatchesHash } from "@/lib/password-history";
import {
  isValidUsername,
  normalizeUsername,
  usernameToAuthEmail,
} from "@/lib/usernames";

export type ActionState = { message: string | null; error: string | null };

export type TicketCreateState = ActionState & { ticketId: string | null };
export type AccountCreateState = ActionState & {
  username: string | null;
  temporaryPassword: string | null;
};
export type PasswordResetState = AccountCreateState;

async function getAdminClient() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, must_change_password, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);

  return profile?.role === "admin" &&
    !profile.must_change_password &&
    profile.is_active
    ? supabase
    : null;
}

export async function createSubcontractor(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const supabase = await getAdminClient();
  if (!supabase) {
    return { error: "Solo un administrador puede registrar empresas.", message: null };
  }

  const name = String(formData.get("name") ?? "").trim();
  const legalName = String(formData.get("legal_name") ?? "").trim();
  const taxId = String(formData.get("tax_id") ?? "").trim();
  const contactName = String(formData.get("contact_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  if (
    !name ||
    name.length > 160 ||
    !legalName ||
    legalName.length > 160 ||
    !taxId ||
    taxId.length > 20 ||
    contactName.length > 160 ||
    phone.length > 40 ||
    email.length > 254 ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  ) {
    return {
      error: "Revisa los datos de la empresa y los límites de longitud.",
      message: null,
    };
  }

  const { error } = await supabase.from("subcontractors").insert({
    name,
    legal_name: legalName,
    tax_id: taxId,
    contact_name: contactName || null,
    phone: phone || null,
    email: email || null,
  });
  if (error?.code === "23505") {
    return {
      error: "Ya existe una empresa con ese nombre comercial.",
      message: null,
    };
  }
  if (error) return { error: error.message, message: null };

  revalidatePath("/admin/subcontractors");
  revalidatePath("/admin/users");
  revalidatePath("/tickets");
  return { message: "Empresa registrada.", error: null };
}

export async function deleteSubcontractor(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const supabase = await getAdminClient();
  if (!supabase) {
    return {
      error: "Solo un administrador puede eliminar empresas.",
      message: null,
    };
  }

  const subcontractorId = String(formData.get("subcontractor_id") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(subcontractorId)) {
    return { error: "La empresa indicada no es válida.", message: null };
  }

  const { data: deletedSubcontractor, error } = await createSupabaseAdminClient()
    .from("subcontractors")
    .delete()
    .eq("id", subcontractorId)
    .select("id")
    .maybeSingle();

  if (error?.code === "23503") {
    return {
      error:
        "No se puede eliminar: la empresa tiene usuarios o tickets asociados. Reasígnalos antes de eliminarla.",
      message: null,
    };
  }
  if (error) return { error: error.message, message: null };
  if (!deletedSubcontractor) {
    return { error: "No se encontró la empresa que quieres eliminar.", message: null };
  }

  revalidatePath("/admin/subcontractors");
  revalidatePath("/admin/users");
  revalidatePath("/subcontractor/team");
  revalidatePath("/tickets");
  return { message: "Empresa eliminada.", error: null };
}

export async function createCustomer(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const supabase = await getAdminClient();
  if (!supabase) {
    return { error: "Solo un administrador puede dar de alta clientes.", message: null };
  }

  const name = String(formData.get("name") ?? "").trim();
  const contactName = String(formData.get("contact_name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  if (
    !name ||
    name.length > 160 ||
    contactName.length > 160 ||
    phone.length > 40 ||
    email.length > 254 ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  ) {
    return {
      error: "Revisa los datos del cliente y los límites de longitud.",
      message: null,
    };
  }

  const { error } = await supabase.from("customers").insert({
    name,
    contact_name: contactName || null,
    phone: phone || null,
    email: email || null,
  });
  if (error) return { error: error.message, message: null };

  revalidatePath("/admin/customers");
  revalidatePath("/tickets");
  return { message: "Cliente registrado.", error: null };
}

export async function createTechnicianRecord(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "Tu sesión ha caducado. Inicia sesión de nuevo.", message: null };
  }

  const { data: creator, error: creatorError } = await supabase
    .from("profiles")
    .select("role, subcontractor_id, must_change_password, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (creatorError) throw new Error(creatorError.message);
  if (
    !creator ||
    !creator.is_active ||
    creator.must_change_password ||
    (creator.role !== "admin" && creator.role !== "subcontractor")
  ) {
    return { error: "No tienes permiso para registrar técnicos.", message: null };
  }

  const fullName = String(formData.get("full_name") ?? "").trim();
  const requestedSubcontractorId = String(
    formData.get("subcontractor_id") ?? "",
  );
  const subcontractorId =
    creator.role === "admin"
      ? requestedSubcontractorId
      : creator.subcontractor_id;
  if (
    !fullName ||
    fullName.length > 160 ||
    !subcontractorId ||
    (creator.role === "admin" &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        subcontractorId,
      ))
  ) {
    return {
      error: "Indica el nombre completo y una empresa válida.",
      message: null,
    };
  }

  const adminClient = createSupabaseAdminClient();
  const { data: subcontractor, error: subcontractorError } = await adminClient
    .from("subcontractors")
    .select("id")
    .eq("id", subcontractorId)
    .maybeSingle();
  if (subcontractorError) throw new Error(subcontractorError.message);
  if (!subcontractor) {
    return { error: "La empresa seleccionada no existe.", message: null };
  }

  const { error } = await adminClient.from("technicians").insert({
    full_name: fullName,
    subcontractor_id: subcontractorId,
  });
  if (error?.code === "23505") {
    return {
      error: "Ya existe un usuario o técnico registrado con ese nombre.",
      message: null,
    };
  }
  if (error) return { error: error.message, message: null };

  revalidatePath("/admin/technicians");
  revalidatePath("/admin/users");
  revalidatePath("/subcontractor/team");
  return { message: "Técnico registrado.", error: null };
}

export async function createAccount(
  _previousState: AccountCreateState,
  formData: FormData,
): Promise<AccountCreateState> {
  const emptyState: AccountCreateState = {
    error: null,
    message: null,
    username: null,
    temporaryPassword: null,
  };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ...emptyState,
      error: "Tu sesión ha caducado. Inicia sesión de nuevo.",
    };
  }

  const { data: creator, error: creatorError } = await supabase
    .from("profiles")
    .select("role, subcontractor_id, must_change_password, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (creatorError) throw new Error(creatorError.message);
  if (
    !creator ||
    !creator.is_active ||
    creator.must_change_password ||
    (creator.role !== "admin" && creator.role !== "subcontractor")
  ) {
    return {
      ...emptyState,
      error: "No tienes permiso para crear esta cuenta.",
    };
  }

  const username = normalizeUsername(
    String(formData.get("username") ?? ""),
  );
  const requestedRole = String(formData.get("role") ?? "");
  const validRoles = ["admin", "subcontractor", "technician"];
  if (
    !validRoles.includes(requestedRole)
  ) {
    return {
      ...emptyState,
      error: "El perfil seleccionado no es válido.",
    };
  }

  if (
    creator.role === "subcontractor" &&
    requestedRole !== "technician"
  ) {
    return {
      ...emptyState,
      error: "Tu perfil solo puede crear cuentas de técnico.",
    };
  }

  const role = creator.role === "subcontractor" ? "technician" : requestedRole;
  if (creator.role === "subcontractor" && !creator.subcontractor_id) {
    return {
      ...emptyState,
      error: "Tu cuenta no tiene una empresa asignada.",
    };
  }

  const adminClient = createSupabaseAdminClient();
  let fullName = String(formData.get("full_name") ?? "").trim();
  let subcontractorId: string | null = null;
  let technicianRecordId: string | null = null;

  if (role === "technician") {
    technicianRecordId = String(
      formData.get("technician_record_id") ?? "",
    );
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        technicianRecordId,
      )
    ) {
      return {
        ...emptyState,
        error: "Selecciona un técnico disponible.",
      };
    }

    const { data: technician, error: technicianError } = await adminClient
      .from("technicians")
      .select("id, full_name, subcontractor_id, profile_id")
      .eq("id", technicianRecordId)
      .maybeSingle();
    if (technicianError) throw new Error(technicianError.message);
    if (!technician || technician.profile_id) {
      return {
        ...emptyState,
        error: "El técnico ya tiene una cuenta o ya no está disponible.",
      };
    }
    if (
      creator.role === "subcontractor" &&
      technician.subcontractor_id !== creator.subcontractor_id
    ) {
      return {
        ...emptyState,
        error: "Solo puedes crear cuentas para técnicos de tu empresa.",
      };
    }
    if (creator.role === "admin") {
      const selectedSubcontractorId = String(
        formData.get("subcontractor_id") ?? "",
      );
      if (selectedSubcontractorId !== technician.subcontractor_id) {
        return {
          ...emptyState,
          error: "Selecciona un técnico de la empresa indicada.",
        };
      }
    }
    fullName = technician.full_name;
    subcontractorId = technician.subcontractor_id;
  } else if (role === "subcontractor") {
    if (creator.role !== "admin") {
      return {
        ...emptyState,
        error: "Solo un administrador puede crear cuentas de empresa.",
      };
    }
    subcontractorId = String(formData.get("subcontractor_id") ?? "");
    if (!subcontractorId) {
      return {
        ...emptyState,
        error: "Selecciona la empresa asociada a la cuenta.",
      };
    }
    const { data: subcontractor, error: subcontractorError } = await adminClient
      .from("subcontractors")
      .select("id")
      .eq("id", subcontractorId)
      .maybeSingle();
    if (subcontractorError) throw new Error(subcontractorError.message);
    if (!subcontractor) {
      return {
        ...emptyState,
        error: "La empresa seleccionada no existe.",
      };
    }
  } else if (creator.role !== "admin") {
    return {
      ...emptyState,
      error: "Solo un administrador puede crear cuentas de administrador.",
    };
  }

  if (
    !isValidUsername(username) ||
    !fullName ||
    fullName.length > 160
  ) {
    return {
      ...emptyState,
      error: "Revisa el nombre completo y el nombre de usuario.",
    };
  }

  const { data: existingUser, error: existingUserError } = await adminClient
    .from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (existingUserError) throw new Error(existingUserError.message);
  if (existingUser) {
    return {
      ...emptyState,
      error: "Ese nombre de usuario ya está en uso.",
    };
  }

  const temporaryPassword = randomInt(0, 1_000_000)
    .toString()
    .padStart(6, "0");
  const { data: createdUser, error: createUserError } =
    await adminClient.auth.admin.createUser({
      email: usernameToAuthEmail(username),
      email_confirm: true,
      password: temporaryPassword,
      user_metadata: { username },
    });
  if (createUserError) {
    return {
      ...emptyState,
      error: `No se pudo crear la cuenta: ${createUserError.message}`,
    };
  }

  const { error: profileError } = await adminClient.from("profiles").insert({
    id: createdUser.user.id,
    username,
    full_name: fullName,
    role,
    subcontractor_id: subcontractorId,
    must_change_password: true,
  });

  if (profileError) {
    const { error: cleanupError } = await adminClient.auth.admin.deleteUser(createdUser.user.id);
    if (cleanupError) {
      throw new Error(
        `No se pudo crear el perfil (${profileError.message}) ni cancelar la cuenta (${cleanupError.message}).`,
      );
    }
    if (profileError.code === "23505") {
      return {
        ...emptyState,
        error:
          profileError.message.includes("profiles_full_name_normalized_key") ||
          profileError.message.includes("Ya existe una cuenta con ese nombre completo")
          ? "Ya existe una cuenta con ese nombre completo, independientemente del perfil."
          : "Ese nombre de usuario ya está en uso.",
      };
    }
    return {
      ...emptyState,
      error: `No se pudo crear el perfil y se canceló la cuenta. ${profileError.message}`,
    };
  }

  if (technicianRecordId) {
    const { data: linkedTechnician, error: linkError } = await adminClient
      .from("technicians")
      .update({ profile_id: createdUser.user.id })
      .eq("id", technicianRecordId)
      .is("profile_id", null)
      .select("id")
      .maybeSingle();
    if (linkError || !linkedTechnician) {
      const { error: cleanupError } = await adminClient.auth.admin.deleteUser(
        createdUser.user.id,
      );
      if (cleanupError) {
        throw new Error(
          `No se pudo vincular el técnico (${linkError?.message ?? "registro ocupado"}) ni cancelar la cuenta (${cleanupError.message}).`,
        );
      }
      if (linkError) throw new Error(linkError.message);
      return {
        ...emptyState,
        error: "Este técnico ya tiene una cuenta asociada.",
      };
    }
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin/technicians");
  revalidatePath("/subcontractor/team");
  revalidatePath("/tickets");
  return {
    ...emptyState,
    message: "Cuenta creada. Entrega al usuario sus credenciales temporales.",
    username,
    temporaryPassword,
  };
}

export async function resetAccountPassword(
  _previousState: PasswordResetState,
  formData: FormData,
): Promise<PasswordResetState> {
  const emptyState: PasswordResetState = {
    error: null,
    message: null,
    username: null,
    temporaryPassword: null,
  };
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ...emptyState, error: "Tu sesión ha caducado. Inicia sesión de nuevo." };
  }

  const { data: requester, error: requesterError } = await supabase
    .from("profiles")
    .select("role, subcontractor_id, must_change_password, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (requesterError) throw new Error(requesterError.message);
  if (
    !requester ||
    !requester.is_active ||
    requester.must_change_password ||
    (requester.role !== "admin" && requester.role !== "subcontractor")
  ) {
    return { ...emptyState, error: "No tienes permiso para resetear esta cuenta." };
  }

  const targetId = String(formData.get("user_id") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
    return { ...emptyState, error: "La cuenta indicada no es válida." };
  }

  const adminClient = createSupabaseAdminClient();
  const { data: target, error: targetError } = await adminClient
    .from("profiles")
    .select(
      "id, username, role, subcontractor_id, must_change_password, is_active",
    )
    .eq("id", targetId)
    .maybeSingle();
  if (targetError) throw new Error(targetError.message);
  if (!target || !target.is_active) {
    return { ...emptyState, error: "No se encontró la cuenta." };
  }

  const canReset =
    requester.role === "admin"
      ? target.role === "subcontractor" || target.role === "technician"
      : target.role === "technician" &&
        target.subcontractor_id === requester.subcontractor_id;
  if (!canReset) {
    return { ...emptyState, error: "No tienes permiso para resetear esta cuenta." };
  }

  const temporaryPassword = randomInt(0, 1_000_000)
    .toString()
    .padStart(6, "0");

  const { error: requireChangeError } = await adminClient
    .from("profiles")
    .update({ must_change_password: true })
    .eq("id", target.id);
  if (requireChangeError) throw new Error(requireChangeError.message);

  const { error: resetError } = await adminClient.auth.admin.updateUserById(
    target.id,
    { password: temporaryPassword },
  );
  if (resetError) {
    const { error: rollbackError } = await adminClient
      .from("profiles")
      .update({ must_change_password: target.must_change_password })
      .eq("id", target.id);
    if (rollbackError) {
      throw new Error(
        `No se pudo resetear la contraseña (${resetError.message}) ni restaurar el perfil (${rollbackError.message}).`,
      );
    }
    return {
      ...emptyState,
      error: `No se pudo resetear la contraseña: ${resetError.message}`,
    };
  }

  revalidatePath("/admin/users");
  revalidatePath("/subcontractor/team");
  revalidatePath("/tickets");
  return {
    ...emptyState,
    message: "Contraseña temporal generada. El usuario deberá cambiarla al acceder.",
    username: target.username,
    temporaryPassword,
  };
}

export async function deactivateAccount(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      error: "Tu sesión ha caducado. Inicia sesión de nuevo.",
      message: null,
    };
  }

  const { data: requester, error: requesterError } = await supabase
    .from("profiles")
    .select("role, subcontractor_id, must_change_password, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (requesterError) throw new Error(requesterError.message);
  if (
    !requester ||
    !requester.is_active ||
    requester.must_change_password ||
    (requester.role !== "admin" && requester.role !== "subcontractor")
  ) {
    return { error: "No tienes permiso para dar de baja esta cuenta.", message: null };
  }

  const targetId = String(formData.get("user_id") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetId)) {
    return { error: "La cuenta indicada no es válida.", message: null };
  }
  if (targetId === user.id) {
    return { error: "No puedes dar de baja tu propia cuenta.", message: null };
  }

  const adminClient = createSupabaseAdminClient();
  const { data: target, error: targetError } = await adminClient
    .from("profiles")
    .select("id, username, role, subcontractor_id, is_active")
    .eq("id", targetId)
    .maybeSingle();
  if (targetError) throw new Error(targetError.message);
  if (!target || !target.is_active) {
    return { error: "No se encontró una cuenta activa para dar de baja.", message: null };
  }

  const canDeactivate =
    requester.role === "admin"
      ? target.role === "subcontractor" || target.role === "technician"
      : target.role === "technician" &&
        target.subcontractor_id === requester.subcontractor_id;
  if (!canDeactivate) {
    return { error: "No tienes permiso para dar de baja esta cuenta.", message: null };
  }

  const { data: deactivated, error: deactivateError } = await adminClient
    .from("profiles")
    .update({ is_active: false })
    .eq("id", target.id)
    .eq("is_active", true)
    .select("id")
    .maybeSingle();
  if (deactivateError) return { error: deactivateError.message, message: null };
  if (!deactivated) {
    return { error: "La cuenta ya no está activa.", message: null };
  }

  const { error: banError } = await adminClient.auth.admin.updateUserById(
    target.id,
    { ban_duration: "876000h" },
  );
  if (banError) {
    const { error: rollbackError } = await adminClient
      .from("profiles")
      .update({ is_active: true })
      .eq("id", target.id);
    if (rollbackError) {
      throw new Error(
        `No se pudo bloquear la cuenta (${banError.message}) ni restaurar el perfil (${rollbackError.message}).`,
      );
    }
    return { error: `No se pudo bloquear la cuenta: ${banError.message}`, message: null };
  }

  revalidatePath("/admin/users");
  revalidatePath("/admin/technicians");
  revalidatePath("/subcontractor/team");
  revalidatePath("/tickets");
  return {
    message: `Cuenta de ${target.username} dada de baja. Se conserva el historial, pero ya no puede acceder.`,
    error: null,
  };
}

export async function changeTemporaryPassword(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      error: "Tu sesión ha caducado. Inicia sesión de nuevo.",
      message: null,
    };
  }

  const password = String(formData.get("password") ?? "");
  const confirmation = String(formData.get("password_confirmation") ?? "");
  if (password.length < 10 || password.length > 72) {
    return {
      error: "La nueva contraseña debe tener entre 10 y 72 caracteres.",
      message: null,
    };
  }
  if (password !== confirmation) {
    return { error: "Las contraseñas no coinciden.", message: null };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("must_change_password, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);
  if (!profile?.is_active || !profile.must_change_password) {
    return {
      error: "Esta cuenta no puede cambiar la contraseña en este momento.",
      message: null,
    };
  }

  const adminClient = createSupabaseAdminClient();
  const { data: history, error: historyError } = await adminClient
    .from("profile_password_history")
    .select("password_hash")
    .eq("profile_id", user.id)
    .eq("password_type", "user_selected")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(3);
  if (historyError) throw new Error(historyError.message);
  for (const entry of history ?? []) {
    if (await passwordMatchesHash(password, entry.password_hash)) {
      return {
        error: "No puedes reutilizar ninguna de tus tres últimas contraseñas.",
        message: null,
      };
    }
  }

  const { error: passwordError } = await supabase.auth.updateUser({ password });
  if (passwordError) {
    return { error: passwordError.message, message: null };
  }

  const { error: passwordHistoryError } = await adminClient
    .from("profile_password_history")
    .insert({
      profile_id: user.id,
      password_hash: await hashPassword(password),
      password_type: "user_selected",
    });
  if (passwordHistoryError) throw new Error(passwordHistoryError.message);

  const { data: oldHistory, error: oldHistoryError } = await adminClient
    .from("profile_password_history")
    .select("id")
    .eq("profile_id", user.id)
    .eq("password_type", "user_selected")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(3, 1000);
  if (oldHistoryError) throw new Error(oldHistoryError.message);
  if (oldHistory?.length) {
    const { error: deleteHistoryError } = await adminClient
      .from("profile_password_history")
      .delete()
      .in(
        "id",
        oldHistory.map((entry) => entry.id),
      );
    if (deleteHistoryError) throw new Error(deleteHistoryError.message);
  }

  const { data: updatedProfile, error: updateError } = await adminClient
    .from("profiles")
    .update({ must_change_password: false })
    .eq("id", user.id)
    .select("id")
    .maybeSingle();
  if (updateError) throw new Error(updateError.message);
  if (!updatedProfile) {
    throw new Error("No se pudo completar el cambio obligatorio de contraseña.");
  }

  revalidatePath("/");
  revalidatePath("/tickets");
  redirect("/");
}

export async function createTicket(
  _previousState: TicketCreateState,
  formData: FormData,
): Promise<TicketCreateState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "Tu sesión ha caducado. Inicia sesión de nuevo.", message: null, ticketId: null };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);
  if (profile?.role !== "admin") {
    return { error: "Solo un administrador puede crear tickets.", message: null, ticketId: null };
  }

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const customerId = String(formData.get("customer_id") ?? "");
  const newCustomerName = String(formData.get("new_customer_name") ?? "").trim();
  if (!title || !description || !address || (!customerId && !newCustomerName)) {
    return {
      error: "Completa el título, la avería, la dirección y el cliente.",
      message: null,
      ticketId: null,
    };
  }

  const { data: ticketId, error } = await supabase.rpc("create_ticket", {
    customer_id_input: customerId || null,
    new_customer_name_input: newCustomerName || null,
    new_customer_contact_input: String(formData.get("new_customer_contact") ?? "").trim() || null,
    new_customer_phone_input: String(formData.get("new_customer_phone") ?? "").trim() || null,
    new_customer_email_input: String(formData.get("new_customer_email") ?? "").trim() || null,
    title_input: title,
    description_input: description,
    address_input: address,
    machine_brand_input: String(formData.get("machine_brand") ?? "").trim() || null,
    machine_model_input: String(formData.get("machine_model") ?? "").trim() || null,
    machine_serial_input: String(formData.get("machine_serial") ?? "").trim() || null,
    subcontractor_id_input: String(formData.get("subcontractor_id") ?? "") || null,
  });

  if (error) {
    return { error: error.message, message: null, ticketId: null };
  }

  revalidatePath("/");
  return {
    message: "Ticket creado.",
    error: null,
    ticketId,
  };
}

export async function updateTicketDetails(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "Tu sesión ha caducado. Inicia sesión de nuevo.", message: null };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);
  if (profile?.role !== "admin") {
    return { error: "Solo un administrador puede editar tickets.", message: null };
  }

  const ticketId = String(formData.get("ticket_id") ?? "");
  const customerId = String(formData.get("customer_id") ?? "");
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const address = String(formData.get("address") ?? "").trim();
  const machineBrand = String(formData.get("machine_brand") ?? "").trim();
  const machineModel = String(formData.get("machine_model") ?? "").trim();
  const machineSerial = String(formData.get("machine_serial") ?? "").trim();

  if (!ticketId || !customerId || !title || !description || !address) {
    return {
      error: "Completa el cliente, el asunto, la avería y la dirección.",
      message: null,
    };
  }
  if (
    title.length > 180 ||
    description.length > 4000 ||
    address.length > 300 ||
    machineBrand.length > 100 ||
    machineModel.length > 100 ||
    machineSerial.length > 120
  ) {
    return {
      error: "Uno o más campos superan la longitud permitida.",
      message: null,
    };
  }

  const { error } = await supabase.rpc("update_ticket_details", {
    ticket_id_input: ticketId,
    customer_id_input: customerId,
    title_input: title,
    description_input: description,
    address_input: address,
    machine_brand_input: machineBrand || null,
    machine_model_input: machineModel || null,
    machine_serial_input: machineSerial || null,
  });
  if (error) return { error: error.message, message: null };

  revalidatePath("/");
  return { message: "Datos del ticket actualizados.", error: null };
}

export async function assignTicketTeam(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ticketId = String(formData.get("ticket_id") ?? "");
  const subcontractorId = String(formData.get("subcontractor_id") ?? "");
  const technicianId = String(formData.get("technician_id") ?? "");
  if (!ticketId) return { error: "No se ha indicado el ticket.", message: null };

  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_ticket_team", {
    ticket_id_input: ticketId,
    subcontractor_id_input: subcontractorId || null,
    technician_id_input: technicianId || null,
  });
  if (error) return { error: error.message, message: null };

  revalidatePath("/");
  return { message: "Técnico asignado.", error: null };
}

export async function saveSubcontractorNote(
  _previousState: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const ticketId = String(formData.get("ticket_id") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  if (!ticketId || !note) {
    return { error: "Escribe una nota antes de guardar.", message: null };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("save_subcontractor_note", {
    ticket_id_input: ticketId,
    note_input: note,
  });
  if (error) return { error: error.message, message: null };

  revalidatePath("/");
  return { message: "Nota guardada.", error: null };
}
