import type { AdminUserRow } from '@lsp/api-contracts';
import { updateUserRoleAction } from '@/lib/actions';
import { requireAdmin } from '@/lib/admin';

export default async function UsersPage() {
  const { supabase, role } = await requireAdmin();
  const [
    { data: profiles, error: profileError },
    { data: roleRows, error: roleError },
    { data: subscriptions, error: subscriptionError },
  ] = await Promise.all([
    supabase
      .from('profiles')
      .select('id,email,display_name,created_at')
      .order('created_at', { ascending: false }),
    supabase.from('user_roles').select('user_id,role'),
    supabase.from('user_subscriptions').select('user_id,status,plans(name)'),
  ]);
  if (profileError || roleError || subscriptionError)
    throw new Error('No se pudo cargar el directorio de usuarios.');

  const users: AdminUserRow[] = (profiles ?? []).map((profile) => {
    const userRoles = (roleRows ?? [])
      .filter((entry) => entry.user_id === profile.id)
      .map((entry) => entry.role);
    const roleName = userRoles.includes('owner')
      ? 'owner'
      : userRoles.includes('admin')
        ? 'admin'
        : 'user';
    const subscription = (subscriptions ?? []).find((entry) => entry.user_id === profile.id);
    const plan = Array.isArray(subscription?.plans) ? subscription.plans[0] : subscription?.plans;
    return {
      id: profile.id,
      email: profile.email,
      displayName: profile.display_name,
      role: roleName,
      planName: plan?.name ?? 'Sin plan',
      createdAt: profile.created_at,
    };
  });

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">PERSONAS</p>
          <h1>Usuarios</h1>
          <p className="muted">Cuentas y permisos actuales de la plataforma.</p>
        </div>
        <span className="count-chip">{users.length} cuentas</span>
      </header>
      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h2>Directorio</h2>
            <p>Los roles se validan en el servidor y en PostgreSQL.</p>
          </div>
          <span className="table-search-hint">Datos reales de Auth</span>
        </div>
        {users.length === 0 ? (
          <div className="empty-state">
            <span>◉</span>
            <h3>Aún no hay usuarios</h3>
            <p>Las cuentas aparecerán aquí al registrarse en la app.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Rol</th>
                  <th>Plan</th>
                  <th>Registro</th>
                  {role === 'owner' ? <th>Permisos</th> : null}
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="person-cell">
                        <span className="avatar">
                          {(user.displayName || user.email).slice(0, 1).toUpperCase()}
                        </span>
                        <span>
                          <b>{user.displayName}</b>
                          <small>{user.email}</small>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className={`role-tag role-${user.role}`}>
                        {user.role === 'owner'
                          ? 'Propietario'
                          : user.role === 'admin'
                            ? 'Administrador'
                            : 'Usuario'}
                      </span>
                    </td>
                    <td>
                      <span className="plan-tag">{user.planName}</span>
                    </td>
                    <td>
                      {new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium' }).format(
                        new Date(user.createdAt),
                      )}
                    </td>
                    {role === 'owner' ? (
                      <td>
                        {user.role === 'owner' ? (
                          <span className="muted">Protegido</span>
                        ) : (
                          <form action={updateUserRoleAction} className="inline-form">
                            <input type="hidden" name="userId" value={user.id} />
                            <select
                              name="role"
                              defaultValue={user.role === 'admin' ? 'admin' : 'user'}
                              aria-label={`Rol de ${user.email}`}
                            >
                              <option value="user">Usuario</option>
                              <option value="admin">Administrador</option>
                            </select>
                            <button className="small-button" type="submit">
                              Guardar
                            </button>
                          </form>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="page-footnote">
        Los permisos de facturación no se asignan desde esta pantalla. Las suscripciones de pago
        requieren verificación del proveedor.
      </p>
    </>
  );
}
