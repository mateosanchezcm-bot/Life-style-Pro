import { MODULE_KEYS } from '@lsp/shared';
import { updatePlanAction } from '@/lib/actions';
import { requireAdmin } from '@/lib/admin';

export default async function PlansPage() {
  const { supabase, role } = await requireAdmin();
  const [{ data: plans, error: plansError }, { data: entitlements, error: entitlementsError }] =
    await Promise.all([
      supabase.from('plans').select('*').order('created_at'),
      supabase.from('plan_entitlements').select('*'),
    ]);
  if (plansError || entitlementsError)
    throw new Error('No se pudo cargar la configuración de planes.');
  const moduleNames: Record<string, string> = {
    finance: 'Finanzas',
    fitness: 'Fitness',
    nutrition: 'Nutrición',
    habits: 'Hábitos',
  };

  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">ACCESO Y MONETIZACIÓN</p>
          <h1>Planes</h1>
          <p className="muted">Define qué módulos incluye cada plan.</p>
        </div>
        <span className="count-chip">{(plans ?? []).length} planes</span>
      </header>
      <section className="plan-grid">
        {(plans ?? []).map((plan) => {
          const planRows = (entitlements ?? []).filter((entry) => entry.plan_id === plan.id);
          return (
            <article className="panel plan-card" key={plan.id}>
              <div className="plan-head">
                <div>
                  <span className={`plan-tag ${plan.slug === 'pro' ? 'pro-tag' : ''}`}>
                    {plan.name}
                  </span>
                  <h2>
                    {plan.slug === 'free' ? 'Empieza a tu ritmo' : 'Más espacio para avanzar'}
                  </h2>
                </div>
                <span className={`switch-state ${plan.is_active ? 'state-on' : ''}`}>
                  {plan.is_active ? 'Disponible' : 'Pausado'}
                </span>
              </div>
              <p className="muted">{plan.description}</p>
              <div className="plan-price">
                {plan.price_minor === null
                  ? 'Precio pendiente'
                  : plan.price_minor === 0
                    ? 'Gratis'
                    : new Intl.NumberFormat('es-PE', {
                        style: 'currency',
                        currency: plan.currency,
                      }).format(plan.price_minor / 100)}
                <small>
                  {plan.requires_payment ? 'Verificación de compra obligatoria' : 'Sin cobro'}
                </small>
              </div>
              <form action={role === 'owner' ? updatePlanAction : undefined} className="plan-form">
                <input type="hidden" name="planId" value={plan.id} />
                <label className="field-label">
                  Nombre del plan
                  <input
                    name="name"
                    defaultValue={plan.name}
                    readOnly={role !== 'owner'}
                    maxLength={80}
                  />
                </label>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    name="isActive"
                    defaultChecked={plan.is_active}
                    disabled={role !== 'owner'}
                  />
                  <span>Plan disponible para nuevas asignaciones</span>
                </label>
                <div className="entitlements">
                  <span className="eyebrow">MÓDULOS INCLUIDOS</span>
                  {MODULE_KEYS.map((key) => {
                    const entry = planRows.find((row) => row.module_key === key);
                    return (
                      <label className="checkbox-row" key={key}>
                        <input
                          type="checkbox"
                          name={key}
                          defaultChecked={entry?.enabled ?? false}
                          disabled={role !== 'owner'}
                        />
                        <span>{moduleNames[key]}</span>
                      </label>
                    );
                  })}
                </div>
                <label className="field-label">
                  Solicitudes de coach por hora
                  <input
                    name="fitnessAiRequestsPerHour"
                    type="number"
                    min={0}
                    max={120}
                    step={1}
                    defaultValue={
                      planRows.find((row) => row.module_key === 'fitness')?.limits
                        ?.ai_requests_per_hour ?? 10
                    }
                    readOnly={role !== 'owner'}
                    aria-describedby={`ai-quota-${plan.id}`}
                  />
                  <small id={`ai-quota-${plan.id}`}>
                    0 desactiva el coach. Límite permitido: 0–120 por usuario.
                  </small>
                </label>
                {role === 'owner' ? (
                  <button className="button button-primary" type="submit">
                    Guardar cambios
                  </button>
                ) : (
                  <span className="muted">Solo lectura</span>
                )}
              </form>
            </article>
          );
        })}
      </section>
      <section className="panel info-banner">
        <span className="note-icon">◷</span>
        <div>
          <b>Pagos todavía no conectados</b>
          <p>
            El plan Pro permanece sin asignación de pago hasta verificar una compra con Apple,
            Google u otro proveedor en servidor.
          </p>
        </div>
      </section>
    </>
  );
}
