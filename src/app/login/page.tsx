"use client";

import { useActionState } from "react";
import { signIn, type LoginState } from "./actions";

const initialState: LoginState = { error: null };

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(signIn, initialState);

  return (
    <main className="setup-page">
      <section className="login-card">
        <div className="brand-mark">CS</div>
        <p className="eyebrow">CAFÉ SERVICIO</p>
        <h1>Bienvenido de nuevo</h1>
        <p className="muted">Accede para consultar tus tickets de servicio.</p>
        <form action={formAction} className="form-stack">
          <label>
            Usuario
            <input
              autoComplete="username"
              name="username"
              placeholder="prueba-probando"
              required
            />
          </label>
          <label>
            Contraseña
            <input
              autoComplete="current-password"
              name="password"
              required
              type="password"
            />
          </label>
          {state.error && <p className="form-error" role="alert">{state.error}</p>}
          <button className="primary-button" disabled={pending} type="submit">
            {pending ? "Entrando..." : "Iniciar sesión"}
          </button>
        </form>
      </section>
    </main>
  );
}
