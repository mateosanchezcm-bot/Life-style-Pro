import { requireAdmin } from '@/lib/admin';

export default async function AuditPage() {
  const { supabase } = await requireAdmin();
  const { data: events, error } = await supabase
    .from('audit_logs')
    .select('id,actor_id,action,target_type,target_id,old_values,new_values,created_at')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error(`No se pudo cargar auditoría: ${error.message}`);

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">TRAZABILIDAD</p>
          <h1>Actividad administrativa</h1>
          <p className="muted">Cambios en roles, módulos, planes y permisos.</p>
        </div>
        <span className="count-chip">Últimos 50</span>
      </header>
      <section className="panel table-panel">
        <div className="table-toolbar">
          <div>
            <h2>Registro de eventos</h2>
            <p>Se genera en la base de datos, junto con el cambio.</p>
          </div>
        </div>
        {!events?.length ? (
          <div className="empty-state">
            <span>↗</span>
            <h3>Aún no hay actividad</h3>
            <p>Los cambios de control aparecerán aquí.</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Acción</th>
                  <th>Elemento</th>
                  <th>Identificador</th>
                  <th>Fecha y hora</th>
                  <th>Detalle</th>
                </tr>
              </thead>
              <tbody>
                {events.map((event) => (
                  <tr key={event.id}>
                    <td>
                      <span className="role-tag role-admin">{event.action}</span>
                    </td>
                    <td>{event.target_type}</td>
                    <td>
                      <code>{event.target_id ?? '—'}</code>
                    </td>
                    <td>
                      {new Intl.DateTimeFormat('es-PE', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(event.created_at))}
                    </td>
                    <td>
                      <details>
                        <summary>Ver cambio</summary>
                        <pre>
                          {JSON.stringify(
                            { antes: event.old_values, después: event.new_values },
                            null,
                            2,
                          )}
                        </pre>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
