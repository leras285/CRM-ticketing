"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { TICKET_STATUSES } from "@/lib/tickets";
import SignaturePad from "@/components/signature-pad";

export default function TicketUpdateForm({
  ticketId,
  ticketStatus,
}: {
  ticketId: string;
  ticketStatus: string;
}) {
  const [status, setStatus] = useState(ticketStatus);
  const [signature, setSignature] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const router = useRouter();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const form = event.currentTarget;
    const formData = new FormData(form);
    const note = String(formData.get("note") ?? "").trim();
    const workPerformed = String(formData.get("work_performed") ?? "").trim();
    const laborTime = String(formData.get("labor_time") ?? "").trim();
    const signerName = String(formData.get("signer_name") ?? "").trim();
    const hasOtherReportFields = [
      formData.get("parts_used"),
      formData.get("outcome"),
      formData.get("pending_reason"),
      signerName,
    ].some((value) => String(value ?? "").trim());
    const files = Array.from(formData.getAll("evidence")).filter(
      (file): file is File => file instanceof File && file.size > 0,
    );

    if (
      status === ticketStatus &&
      !note &&
      !workPerformed &&
      !laborTime &&
      !hasOtherReportFields &&
      files.length === 0 &&
      !signature
    ) {
      setError("Añade información a la actuación o cambia el estado antes de guardar.");
      return;
    }

    if (laborTime && !/^\d{1,3}:[0-5]\d$/.test(laborTime)) {
      setError("Indica el tiempo en formato HH:MM, por ejemplo 01:30.");
      return;
    }
    if (signature && !signerName) {
      setError("Escribe el nombre de la persona que firma.");
      return;
    }

    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    if (
      files.some(
        (file) => !allowedTypes.has(file.type) || file.size > 10_000_000,
      )
    ) {
      setError("Usa imágenes JPG, PNG o WebP de hasta 10 MB cada una.");
      return;
    }

    setPending(true);
    const supabase = createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setError("Tu sesión no está disponible. Vuelve a iniciar sesión.");
      setPending(false);
      return;
    }

    const [hours, minutes] = laborTime
      ? laborTime.split(":").map(Number)
      : [null, null];
    const { data: updateId, error: saveError } = await supabase.rpc(
      "record_ticket_update",
      {
        ticket_id_input: ticketId,
        status_input: status,
        note_input: note || null,
        labor_minutes_input:
          hours === null || minutes === null ? null : hours * 60 + minutes,
        work_performed_input: workPerformed || null,
        parts_input: String(formData.get("parts_used") ?? "").trim() || null,
        outcome_input: String(formData.get("outcome") ?? "") || null,
        pending_reason_input:
          String(formData.get("pending_reason") ?? "").trim() || null,
        signer_name_input: signerName || null,
      },
    );

    if (saveError || !updateId) {
      setError(saveError?.message ?? "No se pudo guardar la actuación.");
      setPending(false);
      return;
    }

    router.refresh();

    const uploads: { file: File; kind: "photo" | "signature" }[] = files.map(
      (file) => ({ file, kind: "photo" }),
    );
    if (signature) {
      const signatureBlob = await fetch(signature).then((response) =>
        response.blob(),
      );
      uploads.push({
        file: new File([signatureBlob], "firma-cliente.png", {
          type: "image/png",
        }),
        kind: "signature",
      });
    }

    for (const upload of uploads) {
      const safeName = upload.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const path = `${ticketId}/${user.id}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("ticket-evidence")
        .upload(path, upload.file, {
          contentType: upload.file.type,
          upsert: false,
        });

      if (uploadError) {
        setError(
          `La actuación se guardó, pero no se pudo subir ${upload.file.name}: ${uploadError.message}`,
        );
        setPending(false);
        return;
      }

      const { error: recordError } = await supabase
        .from("ticket_attachments")
        .insert({
          ticket_id: ticketId,
          ticket_update_id: updateId,
          author_id: user.id,
          storage_path: path,
          file_name: upload.file.name,
          kind: upload.kind,
        });

      if (recordError) {
        const { error: cleanupError } = await supabase.storage
          .from("ticket-evidence")
          .remove([path]);
        const cleanupMessage = cleanupError
          ? ` No se pudo limpiar el archivo subido: ${cleanupError.message}`
          : "";
        setError(
          `La actuación se guardó, pero no se pudo registrar ${upload.file.name}: ${recordError.message}.${cleanupMessage}`,
        );
        setPending(false);
        return;
      }
    }

    form.reset();
    setSignature("");
    setStatus(status);
    router.refresh();
    setMessage("Actuación guardada.");
    setPending(false);
  }

  return (
    <form className="update-form" onSubmit={handleSubmit}>
      <div className="section-title">
        <h3>Registrar actuación</h3>
      </div>
      <input name="ticket_id" type="hidden" value={ticketId} />
      <div className="form-grid">
        <label>
          Tiempo empleado (HH:MM)
          <input
            inputMode="numeric"
            name="labor_time"
            pattern="[0-9]{1,3}:[0-5][0-9]"
            placeholder="01:30"
          />
        </label>
        <label>
          Resultado
          <select defaultValue="" name="outcome">
            <option value="">Selecciona un resultado</option>
            <option value="Reparación realizada">Reparación realizada</option>
            <option value="Solución temporal">Solución temporal</option>
            <option value="No se pudo reparar">No se pudo reparar</option>
            <option value="Pendiente de piezas">Pendiente de piezas</option>
            <option value="Requiere seguimiento">Requiere seguimiento</option>
          </select>
        </label>
        <label className="form-span-two">
          Trabajo realizado
          <textarea maxLength={4000} name="work_performed" rows={3} />
        </label>
        <label className="form-span-two">
          Piezas utilizadas (pieza y cantidad)
          <textarea
            maxLength={2000}
            name="parts_used"
            placeholder="Ej.: junta de grupo, 1 unidad"
            rows={2}
          />
        </label>
        <label className="form-span-two">
          Si queda pendiente, motivo
          <textarea maxLength={1000} name="pending_reason" rows={2} />
        </label>
        <label className="form-span-two">
          Notas adicionales
          <textarea
            maxLength={2000}
            name="note"
            placeholder="Información adicional para el equipo..."
            rows={3}
          />
        </label>
      </div>

      <label className="file-picker" htmlFor={`evidence-${ticketId}`}>
        <Camera size={17} aria-hidden="true" />
        Añadir fotos
        <input
          accept="image/jpeg,image/png,image/webp"
          id={`evidence-${ticketId}`}
          multiple
          name="evidence"
          type="file"
        />
        <span>JPG, PNG o WebP · máx. 10 MB por foto</span>
      </label>

      <label>
        Nombre de quien firma
        <input maxLength={160} name="signer_name" />
      </label>
      <SignaturePad onChange={setSignature} value={signature} />

      <label>
        Estado
        <select
          name="status"
          onChange={(event) => setStatus(event.target.value)}
          value={status}
        >
          {TICKET_STATUSES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="form-success" role="status">
          {message}
        </p>
      )}
      <button className="primary-button" disabled={pending} type="submit">
        {pending ? "Guardando actuación..." : "Guardar actuación"}
      </button>
    </form>
  );
}
