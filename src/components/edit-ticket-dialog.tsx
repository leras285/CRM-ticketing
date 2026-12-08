"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { updateTicketDetails, type ActionState } from "@/app/actions";

const emptyActionState: ActionState = { message: null, error: null };

export default function EditTicketDialog({
  ticket,
  customers,
}: {
  ticket: {
    id: string;
    customer_id: string;
    title: string;
    description: string;
    address: string;
    machine_brand: string | null;
    machine_model: string | null;
    machine_serial: string | null;
  };
  customers: { id: string; name: string }[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [state, formAction, pending] = useActionState(
    updateTicketDetails,
    emptyActionState,
  );
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  return (
    <>
      <button
        aria-haspopup="dialog"
        className="edit-ticket-button"
        onClick={() => setIsOpen(true)}
        type="button"
      >
        Editar
      </button>
      <dialog
        aria-labelledby="edit-ticket-title"
        className="activity-dialog edit-ticket-dialog"
        onClose={() => setIsOpen(false)}
        onClick={(event) => {
          if (event.target === dialogRef.current) setIsOpen(false);
        }}
        ref={dialogRef}
      >
        <div className="activity-dialog-header">
          <h3 id="edit-ticket-title">Editar datos del ticket</h3>
          <button
            aria-label="Cerrar edición"
            className="activity-dialog-close"
            onClick={() => setIsOpen(false)}
            type="button"
          >
            Cerrar
          </button>
        </div>
        <div className="activity-dialog-body">
          <form action={formAction} className="ticket-create-form edit-ticket-form">
            <input name="ticket_id" type="hidden" value={ticket.id} />
            <div className="form-grid">
              <label className="form-span-two">
                Cliente
                <select
                  defaultValue={ticket.customer_id}
                  name="customer_id"
                  required
                >
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="form-span-two">
                Asunto del ticket
                <input
                  defaultValue={ticket.title}
                  maxLength={180}
                  name="title"
                  required
                />
              </label>
              <label className="form-span-two">
                Avería comunicada
                <textarea
                  defaultValue={ticket.description}
                  maxLength={4000}
                  name="description"
                  required
                  rows={3}
                />
              </label>
              <label className="form-span-two">
                Dirección del servicio
                <input
                  defaultValue={ticket.address}
                  maxLength={300}
                  name="address"
                  required
                />
              </label>
              <label>
                Marca del equipo
                <input
                  defaultValue={ticket.machine_brand ?? ""}
                  maxLength={100}
                  name="machine_brand"
                />
              </label>
              <label>
                Modelo
                <input
                  defaultValue={ticket.machine_model ?? ""}
                  maxLength={100}
                  name="machine_model"
                />
              </label>
              <label className="form-span-two">
                Número de serie
                <input
                  defaultValue={ticket.machine_serial ?? ""}
                  maxLength={120}
                  name="machine_serial"
                />
              </label>
            </div>
            {state.error && (
              <p className="form-error" role="alert">
                {state.error}
              </p>
            )}
            {state.message && (
              <p className="form-success" role="status">
                {state.message}
              </p>
            )}
            <div className="form-actions">
              <button
                className="secondary-button"
                onClick={() => setIsOpen(false)}
                type="button"
              >
                Cancelar
              </button>
              <button className="primary-button" disabled={pending} type="submit">
                {pending ? "Guardando..." : "Guardar cambios"}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </>
  );
}
