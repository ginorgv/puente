'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '@/lib/api';
import type { Plan } from '@/lib/types';

const CATS = [
  { code: '', label: 'Todos' },
  { code: 'cena', label: 'Cena' },
  { code: 'cafe', label: 'Café' },
  { code: 'musica', label: 'Música' },
  { code: 'caminata', label: 'Caminata' },
  { code: 'playa', label: 'Playa' },
  { code: 'baile', label: 'Baile' },
  { code: 'idiomas', label: 'Idiomas' },
];

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function PlanesPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [cat, setCat] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api<{ plans: Plan[] }>(`/plans${cat ? `?category=${encodeURIComponent(cat)}` : ''}`);
      setPlans(res.plans);
    } catch (err) {
      setError(errMsg(err, 'No se pudieron cargar los planes'));
    } finally {
      setLoading(false);
    }
  }, [cat]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <div className="sec-head" style={{ marginTop: 34 }}>
        <div>
          <div className="kicker">Esta semana</div>
          <h1 className="h2">
            Planes en <em>tendencia</em>
          </h1>
        </div>
        <Link className="chipbtn terra" href="/planes/nuevo">
          Publicar plan
        </Link>
      </div>

      <div className="row fwrap" style={{ marginBottom: 18 }}>
        {CATS.map((c) => (
          <button key={c.code} type="button" className={`pill ${cat === c.code ? 'on' : ''}`} onClick={() => setCat(c.code)}>
            {c.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="notice error" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div className="empty">Cargando planes…</div>
      ) : plans.length === 0 ? (
        <div className="empty">Aún no hay planes abiertos. ¡Publica el primero!</div>
      ) : (
        <div className="plans-grid">
          {plans.map((plan, index) => (
            <Link key={plan.id} href={`/planes/${plan.id}`} className="plan-card">
              <div className={`plan-art art-${['a', 'b', 'c', 'd'][index % 4]}`}>
                <span>{(plan.host.profile?.displayName || plan.host.name || 'P').slice(0, 1)}</span>
              </div>
              <div className="plan-body">
                <div className="row between">
                  <span className="kicker">{plan.category}</span>
                  <span className="tiny">{plan._count?.applications ?? 0} quieren ir</span>
                </div>
                <div className="plan-title">{plan.title}</div>
                <div className="plan-meta">
                  {dateLabel(plan.startsAt)} · {plan.zone}
                </div>
                <div className="row fwrap" style={{ marginTop: 'auto', paddingTop: 8 }}>
                  <span className="pill">
                    {(plan.host.profile?.displayName || plan.host.name || 'Anfitrión') +
                      (plan.host.profile?.age ? `, ${plan.host.profile.age}` : '')}
                  </span>
                  {plan.host.isVerified && <span className="pill ok">Verificado</span>}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
