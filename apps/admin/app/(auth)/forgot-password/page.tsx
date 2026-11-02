import { resetPasswordAction } from '@/lib/password-actions';

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ sent?: string }>;
}) {
  const { sent } = await searchParams;
  return (
    <main className="auth-screen">
      <section className="auth-card">
        <div className="brand-lockup">
          <span className="brand-mark">L</span>
          <span>
            LIFE STYLE <b>PRO</b>
          </span>
        </div>
        <p className="eyebrow">RECUPERAR ACCESO</p>
        <h1>Restablece tu contraseña</h1>
        <p className="muted">Te enviaremos un enlace si el correo está registrado.</p>
        {sent ? (
          <p className="success" role="status">
            Solicitud enviada. Revisa tu correo.
          </p>
        ) : null}
        <form action={resetPasswordAction} className="form-stack">
          <label>
            Correo electrónico
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <button className="button button-primary" type="submit">
            Enviar enlace
          </button>
        </form>
      </section>
    </main>
  );
}
