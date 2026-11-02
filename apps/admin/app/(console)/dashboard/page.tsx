import Link from 'next/link';
import { requireAdmin } from '@/lib/admin';

export default async function DashboardPage() {
  const { supabase, user, role } = await requireAdmin();
  const [users, modules, plans, audit] = await Promise.all([
    supabase.from('profiles').select('*', { count: 'exact', head: true }),
    supabase.from('modules').select('*', { count: 'exact', head: true }),
    supabase.from('plans').select('*', { count: 'exact', head: true }),
    supabase.from('audit_logs').select('*', { count: 'exact', head: true }),
  ]);
  for (const result of [users, modules, plans, audit]) {
    if (result.error) throw new Error(`No se pudo cargar el resumen: ${result.error.message}`);
  }
  const cards = [
    {
      label: 'Usuarios registrados',
      count: users.count ?? 0,
      detail: 'Cuentas creadas en Auth',
      href: '/users',
      icon: '◉',
    },
    {
      label: 'Módulos configurados',
      count: modules.count ?? 0,
      detail: 'Catálogo de plataforma',
      href: '/modules',
      icon: '◈',
    },
    {
      label: 'Planes',
      count: plans.count ?? 0,
      detail: 'Definiciones disponibles',
      href: '/plans',
      icon: '◇',
    },
    {
      label: 'Eventos auditados',
      count: audit.count ?? 0,
      detail: 'Cambios administrativos',
      href: '/audit',
      icon: '↗',
    },
  ];

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">CENTRO DE CONTROL</p>
          <h1>Buen día</h1>
          <p className="muted">
            Hola, {user.user_metadata?.display_name ?? user.email?.split('@')[0]}. Aquí tienes el
            estado real de la plataforma.
          </p>
        </div>
        <span className="role-badge">{role === 'owner' ? 'OWNER' : 'ADMIN'}</span>
      </header>
      <section className="metrics-grid" aria-label="Indicadores de plataforma">
        {cards.map((card) => (
          <Link href={card.href} className="metric-card" key={card.label}>
            <div className="metric-top">
              <span className="metric-icon">{card.icon}</span>
              <span className="metric-arrow">↗</span>
            </div>
            <span className="metric-label">{card.label}</span>
            <strong className="metric-value">{card.count}</strong>
            <span className="metric-detail">{card.detail}</span>
          </Link>
        ))}
      </section>
      <section className="dashboard-grid">
        <article className="panel welcome-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">PRIMERA FASE</p>
              <h2>Control claro, desde el inicio</h2>
            </div>
            <span className="panel-orbit">✳</span>
          </div>
          <p className="muted">
            Gestiona accesos, módulos y planes desde una consola protegida. Cada cambio de
            plataforma queda registrado.
          </p>
          <div className="welcome-actions">
            <Link className="button button-primary" href="/users">
              Revisar usuarios <span>→</span>
            </Link>
            <Link className="text-link" href="/modules">
              Configurar módulos
            </Link>
          </div>
        </article>
        <article className="panel status-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">SERVICIOS</p>
              <h2>Estado del sistema</h2>
            </div>
            <span className="status-pill">
              <i /> Supabase
            </span>
          </div>
          <div className="service-row">
            <span className="service-dot" />
            <span>
              <b>Autenticación</b>
              <small>Identidad y sesión activas</small>
            </span>
            <span className="service-state">Conectado</span>
          </div>
          <div className="service-row">
            <span className="service-dot" />
            <span>
              <b>Base de datos</b>
              <small>PostgreSQL con RLS</small>
            </span>
            <span className="service-state">Protegida</span>
          </div>
          <div className="service-row">
            <span className="service-dot idle" />
            <span>
              <b>Suscripciones</b>
              <small>Proveedor de pago pendiente</small>
            </span>
            <span className="service-state muted">En preparación</span>
          </div>
        </article>
      </section>
      <section className="panel launch-note">
        <span className="note-icon">✦</span>
        <div>
          <b>Planes listos para configurar</b>
          <p>
            Free y Pro ya están en el catálogo. Las funciones Pro requieren una verificación de pago
            antes de activarse.
          </p>
        </div>
        <Link href="/plans" className="text-link">
          Ver planes <span>→</span>
        </Link>
      </section>
    </>
  );
}
