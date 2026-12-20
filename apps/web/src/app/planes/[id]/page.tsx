'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '@/lib/api';
import type { Application, Plan } from '@/lib/types';

interface DetailResponse {
  plan: Plan;
  applications: Application[];
  viewerId: string | null;
  isHost: boolean;
}

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function PlanDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const router = useRouter();
  const [data, setData] = useState<DetailResponse | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api<DetailResponse>(`/plans/${id}`);
      setData(res);
      setError('');
    } catch (err) {
      setError(errMsg(err, 'No se pudo cargar el plan'));
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function apply(e: React.FormEvent) {
    e.preventDefault();
    if (!id || !message.trim()) return;
    setError('');
    setBusy(true);
    try {
      await api(`/plans/${id}/apply`, { method: 'POST', body: JSON.stringify({ message: message.trim() }) });
      setMessage('');
      await load();
    } catch (err) {
      setError(errMsg(err, 'No se pudo enviar la solicitud'));
    } finally {
      setBusy(false);
    }
  }

  async function accept(applicationId: string) {
    if (!id) return;
    setError('');
    setBusy(true);
    try {
      const res = await api<{ conversation: { id: string } }>(`/plans/${id}/accept`, {
        method: 'POST',
        body: JSON.stringify({ applicationId }),
      });
      router.push(`/chat/${res.conversation.id}`);
    } catch (err) {
      setError(errMsg(err, 'No se pudo aceptar la solicitud'));
      setBusy(false);
    }
  }

  async function cancelPlan() {
    if (!id) return;
    setBusy(true);
    try {
      await api(`/plans/${id}/cancel`, { method: 'POST', body: JSON.stringify({}) });
      await load();
    } catch (err) {
      setError(errMsg(err, 'No se pudo cancelar'));
    } finally {
      setBusy(false);
    }
  }

  if (!id) return null;
  if (!data) {
    return (
      <div style={{ marginTop: 34 }}>
        {error ? <div className="notice error">{error}</div> : <div className="empty">Cargando plan…</div>}
      </div>
    );
  }

  const { plan, applications, viewerId, isHost } = data;
  const myApplication = applications.find((a) => a.applicantId === viewerId);
  const hostName = plan.host.profile?.displayName || plan.host.name || 'Anfitrión';
  const chatId = plan.match?.conversation?.id;

  return (
    <div style={{ marginTop: 30 }}>
      <Link href="/planes" className="tiny" style={{ textDecoration: 'none' }}>
        ← Volver a planes
      </Link>

      {error && (
        <div className="notice error" style={{ marginTop: 12 }}>
          {error}
        </div>
      )}

      <div className="card" style={{ marginTop: 12 }}>
        <div className="row between fwrap">
          <div>
            <div className="kicker">
              {plan.category} · {plan.status === 'OPEN' ? 'Plan público' : plan.status === 'MATCHED' ? '+1 confirmado' : 'Cancelado'}
            </div>
            <h1 className="h2" style={{ fontSize: 36, marginTop: 6 }}>
              {plan.title}
            </h1>
          </div>
          {plan.status === 'OPEN' && isHost && (
            <button className="btn line sm" onClick={cancelPlan} disabled={busy} type="button">
              Cancelar plan
            </button>
          )}
        </div>

        <div className="row fwrap" style={{ marginTop: 14 }}>
          <span className="pill">
            {hostName}
            {plan.host.profile?.age ? `, ${plan.host.profile.age}` : ''}
          </span>
          <span className="pill">{dateLabel(plan.startsAt)}</span>
          <span className="pill">{plan.zone}</span>
          {plan.host.isVerified && <span className="pill ok">Verificado</span>}
          <span className="pill">Idiomas: {plan.host.profile?.languages?.join(', ') || 'Español'}</span>
        </div>

        <p style={{ marginTop: 14, color: 'var(--ink2)', fontSize: 14 }}>{plan.description}</p>

        {plan.exactAddress ? (
          <div className="notice ok" style={{ marginTop: 12 }}>
            <b>Dirección exacta:</b> {plan.exactAddress}
          </div>
        ) : (
          <div className="notice info" style={{ marginTop: 12 }}>
            La dirección exacta se revela cuando ambos aceptan.
          </div>
        )}

        {plan.match && chatId && (
          <div className="row fwrap" style={{ marginTop: 12 }}>
            <Link className="btn" href={`/chat/${chatId}`}>
              Abrir chat
            </Link>
            <span className="tiny">La cita está confirmada. Cuídense y queden en un lugar público.</span>
          </div>
        )}
      </div>

      {isHost && (
        <div className="card" style={{ marginTop: 16 }}>
          <div className="row between fwrap">
            <h2 className="h3">Postulaciones ({applications.length})</h2>
            <span className="tiny">Solo perfiles verificados pueden aplicar</span>
          </div>
          <div style={{ marginTop: 10 }}>
            {applications.length === 0 ? (
              <div className="empty">Aún no hay postulaciones.</div>
            ) : (
              applications.map((app) => (
                <div className="app-row" key={app.id}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div className="row fwrap">
                      <b>{app.applicant?.profile?.displayName || app.applicant?.name || 'Usuario'}</b>
                      {app.applicant?.isVerified && <span className="pill ok">Verificado</span>}
                      <span className={`pill ${app.status === 'ACCEPTED' ? 'ok' : app.status === 'REJECTED' ? '' : 'warn'}`}>{app.status}</span>
                    </div>
                    <p className="muted" style={{ fontSize: 13, marginTop: 6 }}>
                      {app.message}
                    </p>
                  </div>
                  {app.status === 'PENDING' && plan.status === 'OPEN' && (
                    <button className="btn sm" onClick={() => accept(app.id)} disabled={busy} type="button">
                      Elegir como +1
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {!isHost && (
        <div className="card" style={{ marginTop: 16 }}>
          {plan.status !== 'OPEN' ? (
            <div className="notice info">Este plan ya no está abierto.</div>
          ) : !viewerId ? (
            <div className="row between fwrap">
              <span className="muted" style={{ fontSize: 13 }}>
                Entra en tu cuenta para postularte.
              </span>
              <Link className="btn" href="/login">
                Entrar
              </Link>
            </div>
          ) : myApplication ? (
            <div className="notice info">
              Ya aplicaste. Estado: <b>{myApplication.status}</b>.
              {myApplication.status === 'ACCEPTED' ? ' ¡Te eligieron como +1!' : ' El anfitrión decidirá pronto.'}
            </div>
          ) : (
            <form onSubmit={apply} className="stack">
              <div>
                <div className="kicker">Postularme</div>
                <h2 className="h3" style={{ marginTop: 4 }}>
                  Quiero ser su +1
                </h2>
              </div>
              <label className="field">
                Cuéntale por qué te gustaría ir
                <textarea required minLength={5} maxLength={400} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Una línea sincera basta." />
              </label>
              <div className="notice info">Solo perfiles verificados pueden aplicar. Tu identidad se verifica antes.</div>
              <button className="btn" type="submit" disabled={busy}>
                {busy ? 'Enviando…' : 'Enviar solicitud'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
