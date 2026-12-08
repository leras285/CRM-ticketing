"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  createAccount,
  createCustomer,
  createSubcontractor,
  createTechnicianRecord,
  deactivateAccount,
  deleteSubcontractor,
  resetAccountPassword,
  type AccountCreateState,
  type ActionState,
  type PasswordResetState,
} from "@/app/actions";
import {
  suggestUsernameFromCompanyName,
  suggestUsernameFromFullName,
} from "@/lib/usernames";

const initialState: ActionState = { message: null, error: null };
const initialAccountState: AccountCreateState = {
  message: null,
  error: null,
  username: null,
  temporaryPassword: null,
};

const initialPasswordResetState: PasswordResetState = {
  error: null,
  message: null,
  username: null,
  temporaryPassword: null,
};

export function ResetAccountPasswordButton({
  userId,
  username,
  fullName,
}: {
  userId: string;
  username: string;
  fullName: string;
}) {
  const [state, action, pending] = useActionState(
    resetAccountPassword,
    initialPasswordResetState,
  );

  return (
    <div className="account-password-reset">
      <form
        action={action}
        onSubmit={(event) => {
          if (
            !window.confirm(
              `¿Quieres generar una contraseña temporal para ${fullName} (${username})?`,
            )
          ) {
            event.preventDefault();
          }
        }}
      >
        <input name="user_id" type="hidden" value={userId} />
        <button className="secondary-button" disabled={pending} type="submit">
          {pending ? "Generando..." : "Resetear contraseña"}
        </button>
      </form>
      {state.error && (
        <span className="form-error" role="alert">
          {state.error}
        </span>
      )}
      {state.temporaryPassword && state.username && (
        <div className="temporary-credentials" role="status">
          <strong>Contraseña temporal generada</strong>
          <span>
            Usuario: <code>{state.username}</code>
          </span>
          <span>
            Contraseña: <code>{state.temporaryPassword}</code>
          </span>
          <p>Entrégala en privado. Deberá cambiarla al iniciar sesión.</p>
        </div>
      )}
    </div>
  );
}

export function DeactivateAccountButton({
  userId,
  username,
  fullName,
}: {
  userId: string;
  username: string;
  fullName: string;
}) {
  const [state, action, pending] = useActionState(
    deactivateAccount,
    initialState,
  );

  return (
    <div className="account-password-reset">
      <form
        action={action}
        onSubmit={(event) => {
          if (
            !window.confirm(
              `¿Dar de baja la cuenta de ${fullName} (${username})? Ya no podrá acceder; sus tickets e historial se conservarán.`,
            )
          ) {
            event.preventDefault();
          }
        }}
      >
        <input name="user_id" type="hidden" value={userId} />
        <button className="danger-button" disabled={pending} type="submit">
          {pending ? "Dando de baja..." : "Eliminar acceso"}
        </button>
      </form>
      {state.error && (
        <span className="form-error" role="alert">
          {state.error}
        </span>
      )}
      {state.message && (
        <span className="form-success" role="status">
          {state.message}
        </span>
      )}
    </div>
  );
}

export function DeleteSubcontractorButton({
  subcontractorId,
  subcontractorName,
}: {
  subcontractorId: string;
  subcontractorName: string;
}) {
  const [state, action, pending] = useActionState(
    deleteSubcontractor,
    initialState,
  );

  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (
          !window.confirm(
            `¿Seguro que quieres eliminar la empresa "${subcontractorName}"?`,
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <input name="subcontractor_id" type="hidden" value={subcontractorId} />
      <button
        aria-label={`Eliminar empresa ${subcontractorName}`}
        className="delete-subcontractor-button"
        disabled={pending}
        title="Eliminar empresa"
        type="submit"
      >
        {pending ? "…" : "×"}
      </button>
      {state.error && (
        <span className="delete-subcontractor-error" role="alert">
          {state.error}
        </span>
      )}
    </form>
  );
}

export function CreateSubcontractorForm() {
  const [state, action, pending] = useActionState(
    createSubcontractor,
    initialState,
  );

  return (
    <form action={action} className="admin-record-form">
      <label>
        Nombre de la empresa (nombre comercial)
        <input autoComplete="organization" maxLength={160} name="name" required />
      </label>
      <label>
        Nombre fiscal (razón social)
        <input maxLength={160} name="legal_name" required />
      </label>
      <label>
        CIF
        <input autoCapitalize="characters" maxLength={20} name="tax_id" required />
      </label>
      <label>
        Persona de contacto
        <input autoComplete="name" maxLength={160} name="contact_name" />
      </label>
      <label>
        Teléfono
        <input autoComplete="tel" maxLength={40} name="phone" type="tel" />
      </label>
      <label>
        Correo electrónico
        <input autoComplete="email" maxLength={254} name="email" type="email" />
      </label>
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
      <button className="primary-button" disabled={pending} type="submit">
        {pending ? "Guardando..." : "Registrar empresa"}
      </button>
    </form>
  );
}

export function CreateCustomerForm() {
  const [state, action, pending] = useActionState(createCustomer, initialState);

  return (
    <form action={action} className="admin-record-form">
      <label>
        Nombre del cliente
        <input maxLength={160} name="name" required />
      </label>
      <label>
        Persona de contacto
        <input maxLength={160} name="contact_name" />
      </label>
      <label>
        Teléfono
        <input autoComplete="tel" maxLength={40} name="phone" />
      </label>
      <label>
        Correo electrónico
        <input autoComplete="email" maxLength={254} name="email" type="email" />
      </label>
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
      <button className="primary-button" disabled={pending} type="submit">
        {pending ? "Guardando..." : "Dar de alta cliente"}
      </button>
    </form>
  );
}

export function CreateTechnicianForm({
  isAdmin,
  subcontractors,
  ownSubcontractorName,
}: {
  isAdmin: boolean;
  subcontractors: { id: string; name: string }[];
  ownSubcontractorName?: string;
}) {
  const [state, action, pending] = useActionState(
    createTechnicianRecord,
    initialState,
  );

  return (
    <form action={action} className="admin-record-form">
      <label>
        Nombre completo del técnico
        <input autoComplete="name" maxLength={160} name="full_name" required />
      </label>
      {isAdmin ? (
        <label>
          Empresa
          <select name="subcontractor_id" required defaultValue="">
            <option value="" disabled>
              Selecciona una empresa
            </option>
            {subcontractors.map((company) => (
              <option key={company.id} value={company.id}>
                {company.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="admin-field-hint">
          Se añadirá automáticamente a {ownSubcontractorName}.
        </p>
      )}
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
      <button
        className="primary-button"
        disabled={pending || (isAdmin && subcontractors.length === 0)}
        type="submit"
      >
        {pending ? "Guardando..." : "Registrar técnico"}
      </button>
    </form>
  );
}

type AccountRole = "admin" | "subcontractor" | "technician";

export function CreateAccountForm({
  isAdmin,
  subcontractors,
  technicians,
  ownSubcontractorId,
  ownSubcontractorName,
}: {
  isAdmin: boolean;
  subcontractors: { id: string; name: string }[];
  technicians: { id: string; full_name: string; subcontractor_id: string }[];
  ownSubcontractorId?: string;
  ownSubcontractorName?: string;
}) {
  const [state, action, pending] = useActionState(createAccount, initialAccountState);
  const [role, setRole] = useState<AccountRole>("technician");
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [subcontractorId, setSubcontractorId] = useState(
    ownSubcontractorId ?? "",
  );
  const [technicianRecordId, setTechnicianRecordId] = useState("");
  const needsSubcontractor = role !== "admin";
  const hasSubcontractor = isAdmin
    ? Boolean(subcontractorId)
    : Boolean(ownSubcontractorName);
  const availableTechnicians = technicians.filter(
    (technician) => technician.subcontractor_id === subcontractorId,
  );
  const hasAvailableTechnician =
    role !== "technician" ||
    availableTechnicians.some(
      (technician) => technician.id === technicianRecordId,
    );

  return (
    <form action={action} className="admin-record-form">
      {isAdmin ? (
        <label>
          Tipo de cuenta
          <select
            name="role"
            onChange={(event) => {
              const value = event.target.value;
              if (
                value === "admin" ||
                value === "subcontractor" ||
                value === "technician"
              ) {
                setRole(value);
                setFullName("");
                setUsername("");
                setTechnicianRecordId("");
                if (value === "subcontractor" && subcontractorId) {
                  const company = subcontractors.find(
                    (item) => item.id === subcontractorId,
                  );
                  if (company) {
                    setFullName(company.name);
                    setUsername(suggestUsernameFromCompanyName(company.name));
                  }
                }
              }
            }}
            value={role}
          >
            <option value="technician">Técnico</option>
            <option value="subcontractor">Empresa colaboradora</option>
            <option value="admin">Administrador</option>
          </select>
        </label>
      ) : (
        <input name="role" type="hidden" value="technician" />
      )}
      {needsSubcontractor &&
        (isAdmin ? (
          <label>
            Empresa asociada
            <select
              name="subcontractor_id"
              onChange={(event) => {
                const selectedId = event.target.value;
                setSubcontractorId(selectedId);
                setTechnicianRecordId("");
                setFullName("");
                setUsername("");
                const company = subcontractors.find(
                  (item) => item.id === selectedId,
                );
                if (company && role === "subcontractor") {
                  setFullName(company.name);
                  setUsername(suggestUsernameFromCompanyName(company.name));
                }
              }}
              required
              value={subcontractorId}
            >
              <option value="" disabled>
                Selecciona una empresa
              </option>
              {subcontractors.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
            <span className="admin-field-hint">
              {role === "subcontractor"
                ? "Esta cuenta quedará vinculada a la empresa y solo tendrá acceso a sus datos."
                : "El técnico quedará vinculado a esta empresa."}
            </span>
          </label>
        ) : (
          <p className="admin-empty-state">
            El técnico se asignará automáticamente a tu empresa (
            {ownSubcontractorName}). Solo puedes crear técnicos para tu propia
            empresa.
          </p>
        ))}
      {role === "technician" && (
        <label>
          Técnico disponible
          <select
            name="technician_record_id"
            onChange={(event) => {
              const selectedId = event.target.value;
              setTechnicianRecordId(selectedId);
              const technician = availableTechnicians.find(
                (item) => item.id === selectedId,
              );
              setFullName(technician?.full_name ?? "");
              setUsername(
                technician
                  ? suggestUsernameFromFullName(technician.full_name)
                  : "",
              );
            }}
            required
            value={technicianRecordId}
          >
            <option value="" disabled>
              {hasSubcontractor
                ? "Selecciona un técnico"
                : "Selecciona primero una empresa"}
            </option>
            {availableTechnicians.map((technician) => (
              <option key={technician.id} value={technician.id}>
                {technician.full_name}
              </option>
            ))}
          </select>
          {hasSubcontractor && availableTechnicians.length === 0 && (
            <span className="admin-field-hint">
              No hay técnicos disponibles.{" "}
              <Link
                href={isAdmin ? "/admin/technicians" : "/subcontractor/team"}
              >
                Registra primero al técnico
              </Link>
              .
            </span>
          )}
        </label>
      )}
      <label>
        Nombre completo
        <input
          autoComplete="name"
          maxLength={160}
          name="full_name"
          onChange={(event) => setFullName(event.target.value)}
          readOnly={role === "technician"}
          required
          value={fullName}
        />
      </label>
      <label>
        Nombre de usuario
        <input
          autoCapitalize="none"
          autoComplete="off"
          maxLength={64}
          minLength={3}
          name="username"
          placeholder="prueba-probando"
          onChange={(event) => setUsername(event.target.value)}
          required
          value={username}
        />
        <span className="admin-field-hint">
          La sugerencia se puede editar. De 3 a 64 caracteres; los espacios se
          convierten en guiones.
        </span>
      </label>
      {needsSubcontractor && !hasSubcontractor && (
        <p className="admin-empty-state">
          Registra primero una empresa para poder crear esta cuenta.
        </p>
      )}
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
      {state.username && state.temporaryPassword && (
        <div className="temporary-credentials" role="status">
          <strong>Credenciales temporales</strong>
          <span>
            Usuario: <code>{state.username}</code>
          </span>
          <span>
            Contraseña: <code>{state.temporaryPassword}</code>
          </span>
          <p>
            Entrégalas en privado. La contraseña solo se muestra ahora y deberá
            cambiarse en el primer acceso.
          </p>
        </div>
      )}
      <button
        className="primary-button"
        disabled={
          pending ||
          (needsSubcontractor && !hasSubcontractor) ||
          !hasAvailableTechnician
        }
        type="submit"
      >
        {pending ? "Creando cuenta..." : "Crear cuenta"}
      </button>
    </form>
  );
}
