"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type ActionState = { message: string | null; error: string | null };

export type TicketCreateState = ActionState & { ticketId: string | null };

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
