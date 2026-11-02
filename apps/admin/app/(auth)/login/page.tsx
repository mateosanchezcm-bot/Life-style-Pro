import Link from 'next/link';
import { signInAction } from '@/lib/actions';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="brand-lockup">
          <span className="brand-mark">L</span>
          <span>
            LIFE STYLE <b>PRO</b>
          </span>
        </div>
        <p className="eyebrow">CONTROL DE PLATAFORMA</p>
        <h1>Bienvenido de nuevo</h1>
        <p className="muted">Accede con tu cuenta administrativa autorizada.</p>
        {error ? (
          <p className="alert" role="alert">
            {error}
          </p>
        ) : null}
        <form action={signInAction} className="form-stack">
          <label>
            Correo electrónico
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Contraseña
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          <button className="button button-primary" type="submit">
            Iniciar sesión
          </button>
        </form>
        <Link href="/forgot-password" className="text-link">
          ¿Olvidaste tu contraseña?
        </Link>
        <p className="auth-footnote">
          El acceso al panel depende del rol asignado en la plataforma.
        </p>
      </section>
    </main>
  );
}
