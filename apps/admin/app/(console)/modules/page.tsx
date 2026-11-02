import { updateFeatureFlagAction, updateModuleAction } from '@/lib/actions';
import { requireAdmin } from '@/lib/admin';

export default async function ModulesPage() {
  const { supabase, role } = await requireAdmin();
  const [{ data: modules, error: modulesError }, { data: flags, error: flagsError }] =
    await Promise.all([
      supabase.from('modules').select('*').order('sort_order'),
      supabase.from('feature_flags').select('*').order('key'),
    ]);
  if (modulesError || flagsError) throw new Error('No se pudo cargar la configuración de módulos.');

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">PRODUCTO</p>
          <h1>Módulos y funciones</h1>
          <p className="muted">Controla qué áreas están disponibles para los usuarios.</p>
        </div>
        {role === 'owner' ? <span className="role-badge">CONTROL OWNER</span> : null}
      </header>
      <section className="module-grid">
        {(modules ?? []).map((module) => (
          <article className="panel module-card" key={module.key}>
            <div className="module-card-top">
              <span className="module-glyph">
                {module.key === 'finance'
                  ? '↗'
                  : module.key === 'fitness'
                    ? '⌁'
                    : module.key === 'nutrition'
                      ? '◌'
                      : '✳'}
              </span>
              <span className={`switch-state ${module.is_enabled ? 'state-on' : ''}`}>
                {module.is_enabled ? 'Activo' : 'Próximamente'}
              </span>
            </div>
            <h2>{module.name}</h2>
            <p className="muted">{module.description}</p>
            <div className="module-card-bottom">
              <code>{module.key}</code>
              {role === 'owner' ? (
                <form action={updateModuleAction}>
                  <input type="hidden" name="key" value={module.key} />
                  <button
                    name="isEnabled"
                    value={String(!module.is_enabled)}
                    className={`button ${module.is_enabled ? 'button-light' : 'button-primary'}`}
                    type="submit"
                  >
                    {module.is_enabled ? 'Desactivar' : 'Activar'}
                  </button>
                </form>
              ) : (
                <span className="muted">Solo lectura</span>
              )}
            </div>
          </article>
        ))}
      </section>
      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h2>Feature flags</h2>
            <p>Interruptores específicos por capacidad.</p>
          </div>
        </div>
        {(flags ?? []).length === 0 ? (
          <div className="empty-state">
            <h3>Sin flags configurados</h3>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Función</th>
                  <th>Módulo</th>
                  <th>Estado</th>
                  {role === 'owner' ? <th>Control</th> : null}
                </tr>
              </thead>
              <tbody>
                {(flags ?? []).map((flag) => (
                  <tr key={flag.key}>
                    <td>
                      <div className="flag-cell">
                        <b>{flag.key}</b>
                        <small>{flag.description}</small>
                      </div>
                    </td>
                    <td>{flag.module_key ?? 'Plataforma'}</td>
                    <td>
                      <span className={`role-tag ${flag.is_enabled ? 'role-owner' : 'role-user'}`}>
                        {flag.is_enabled ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    {role === 'owner' ? (
                      <td>
                        <form action={updateFeatureFlagAction} className="inline-form">
                          <input type="hidden" name="key" value={flag.key} />
                          <button
                            name="isEnabled"
                            value={String(!flag.is_enabled)}
                            className="small-button"
                            type="submit"
                          >
                            {flag.is_enabled ? 'Desactivar' : 'Activar'}
                          </button>
                        </form>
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
        El acceso efectivo también depende del plan y el entitlement del usuario. Activar un módulo
        no crea datos ni funcionalidades que aún no estén implementados.
      </p>
    </>
  );
}
