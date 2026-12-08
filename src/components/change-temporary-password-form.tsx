"use client";

import { useActionState } from "react";
import {
  changeTemporaryPassword,
  type ActionState,
} from "@/app/actions";

const initialState: ActionState = { error: null, message: null };

export default function ChangeTemporaryPasswordForm() {
  const [state, action, pending] = useActionState(
    changeTemporaryPassword,
    initialState,
  );

  return (
    <form action={action} className="form-stack">
      <label>
        Nueva contraseña
        <input
          autoComplete="new-password"
          maxLength={72}
          minLength={10}
          name="password"
          required
          type="password"
        />
      </label>
      <label>
        Repite la nueva contraseña
        <input
          autoComplete="new-password"
          maxLength={72}
          minLength={10}
          name="password_confirmation"
          required
          type="password"
        />
      </label>
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <button className="primary-button" disabled={pending} type="submit">
        {pending ? "Guardando..." : "Guardar contraseña"}
      </button>
    </form>
  );
}
