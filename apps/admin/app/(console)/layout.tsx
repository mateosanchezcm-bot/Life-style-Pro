import Link from 'next/link';
import { signOutAction } from '@/lib/actions';
import { requireAdmin } from '@/lib/admin';

export const dynamic = 'force-dynamic';

const navigation = [
  { href: '/dashboard', label: 'Resumen', icon: '⌂' },
  { href: '/users', label: 'Usuarios', icon: '◉' },
  { href: '/modules', label: 'Módulos', icon: '◈' },
  { href: '/plans', label: 'Planes', icon: '◇' },
  { href: '/audit', label: 'Actividad', icon: '↗' },
];

export default async function ConsoleLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const { user, role } = await requireAdmin();
  return (
    <div className="console-shell">
      <aside className="sidebar">
        <Link href="/dashboard" className="brand-lockup">
          <span className="brand-mark">L</span>
          <span>
            LIFE STYLE <b>PRO</b>
          </span>
        </Link>
        <div className="sidebar-label">PLATAFORMA</div>
        <nav aria-label="Navegación principal" className="side-nav">
          {navigation.map((item) => (
            <Link href={item.href} key={item.href}>
              <span className="nav-icon">{item.icon}</span>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="owner-chip">
            <span className="online-dot" />
            <span>
              <b>{role === 'owner' ? 'Propietario' : 'Administrador'}</b>
              <small>{user.email}</small>
            </span>
          </div>
          <form action={signOutAction}>
            <button className="signout" type="submit">
              Cerrar sesión <span>↗</span>
            </button>
          </form>
        </div>
      </aside>
      <main className="console-main">{children}</main>
    </div>
  );
}
