import Link from 'next/link';

export default function UnauthorizedPage() {
  return (
    <main className="auth-screen">
      <section className="auth-card">
        <p className="eyebrow">ACCESO RESTRINGIDO</p>
        <h1>Esta cuenta no tiene permisos de administración.</h1>
        <p className="muted">
          Si necesitas acceso, solicita una asignación al propietario de la plataforma.
        </p>
        <Link className="text-link" href="/login">
          Volver al inicio de sesión
        </Link>
      </section>
    </main>
  );
}
