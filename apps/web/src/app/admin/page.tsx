'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '@/lib/api';
import type { Order, Payout, Report, User, VerificationItem } from '@/lib/types';

interface Stats {
  users: number;
  verified: number;
  openPlans: number;
  matches: number;
  pendingOrders: number;
  reportsOpen: number;
  pendingVerifications: number;
  pendingPayouts: number;
  revenueCents: number;
}

const money = (cents: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'USD' }).format(cents / 100);

export default function AdminPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [verifications, setVerifications] = useState<VerificationItem[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState('');

  const [grantUserId, setGrantUserId] = useState('');
  const [grantCoins, setGrantCoins] = useState('100');
  const [grantNote, setGrantNote] = useState('Créditos beta');

  const load = useCallback(async (q = '') => {
    setBusy(true);
    try {
      const [s, o, v, r, p, u] = await Promise.all([
        api<Stats>('/admin/stats'),
        api<{ orders: Order[] }>('/admin/orders?status=PENDING'),
        api<{ verifications: VerificationItem[] }>('/admin/verifications?status=PENDING'),
        api<{ reports: Report[] }>('/admin/reports'),
        api<{ payouts: Payout[] }>('/admin/payouts?status=REQUESTED'),
        api<{ users: User[] }>(`/admin/users${q ? `?q=${encodeURIComponent(q)}` : ''}`),
      ]);
      setStats(s);
      setOrders(o.orders);
      setVerifications(v.verifications);
      setReports(r.reports);
      setPayouts(p.payouts);
      setUsers(u.users);
      setError('');
    } catch (err) {
      setError(errMsg(err, 'No se pudo cargar el panel'));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, okMessage = 'Hecho') {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await action();
      setInfo(okMessage);
      await load(query);
    } catch (err) {
      setError(errMsg(err, 'No se pudo completar la acción'));
      setBusy(false);
    }
  }

  async function grant(e: React.FormEvent) {
    e.preventDefault();
    const coins = Number(grantCoins);
    if (!grantUserId || !Number.isFinite(coins) || coins === 0) {
      setError('Indica un userId y una cantidad de monedas distinta de cero');
      return;
    }
    await run(
      () =>
        api('/admin/wallet/grant', {
          method: 'POST',
          body: JSON.stringify({ userId: grantUserId.trim(), coins, note: grantNote }),
        }),
      'Monedas acreditadas',
    );
  }

  if (!stats) {
    return (
      <div style={{ marginTop: 34 }}>
        {error ? (
          <div className="notice error">
            {error}{' '}
            {error.includes('autorizado') ? (
              <Link href="/login">Entrar</Link>
            ) : error.includes('administradores') ? (
              <Link href="/planes">Ir a planes</Link>
            ) : null}
          </div>
        ) : (
          <div className="empty">Cargando panel de administración…</div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="sec-head" style={{ marginTop: 34 }}>
        <div>
          <div className="kicker">Administración</div>
          <h1 className="h2">
            Panel de <em>Puente</em>
          </h1>
        </div>
        <div className="row fwrap">
          <button className="chipbtn line" type="button" onClick={() => load(query)} disabled={busy}>
            Actualizar
          </button>
        </div>
      </div>

      {error && (
        <div className="notice error" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}
      {info && (
        <div className="notice ok" style={{ marginBottom: 14 }}>
          {info}
        </div>
      )}

      <div className="kpis">
        <div className="kpi">
          <span>Usuarios</span>
          <b>{stats.users}</b>
        </div>
        <div className="kpi">
          <span>Verificados</span>
          <b>{stats.verified}</b>
        </div>
        <div className="kpi">
          <span>Planes abiertos</span>
          <b>{stats.openPlans}</b>
        </div>
        <div className="kpi">
          <span>Matches (citas)</span>
          <b>{stats.matches}</b>
        </div>
        <div className="kpi">
          <span>Ingresos</span>
          <b>{money(stats.revenueCents)}</b>
        </div>
        <div className="kpi">
          <span>Pendientes</span>
          <b>{stats.pendingOrders + stats.pendingVerifications + stats.pendingPayouts + stats.reportsOpen}</b>
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 18 }}>
        <div className="card">
          <div className="row between fwrap">
            <h2 className="h3">Órdenes pendientes ({orders.length})</h2>
            <span className="tiny">Pago manual (beta)</span>
          </div>
          <div className="table-wrap" style={{ marginTop: 10 }}>
            <table>
              <thead>
                <tr>
                  <th>Usuario</th>
                  <th>Producto</th>
                  <th>Importe</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={4}>Sin órdenes pendientes</td>
                  </tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.id}>
                      <td>{order.user?.email || order.user?.name || order.user?.id}</td>
                      <td>{order.product?.name}</td>
                      <td>{money(order.amountCents)}</td>
                      <td>
                        <button
                          className="btn sm"
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            run(() => api(`/admin/orders/${order.id}/confirm`, { method: 'POST', body: JSON.stringify({}) }), 'Orden confirmada y monedas acreditadas')
                          }
                        >
                          Confirmar
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h2 className="h3">Acreditar monedas</h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
            Para beta testers o correcciones. Cada movimiento queda en el ledger.
          </p>
          <form className="stack" style={{ marginTop: 12 }} onSubmit={grant}>
            <label className="field">
              User ID
              <input value={grantUserId} onChange={(e) => setGrantUserId(e.target.value)} placeholder="Pega el id del usuario" />
            </label>
            <div className="field-row">
              <label className="field">
                Monedas
                <input type="number" value={grantCoins} onChange={(e) => setGrantCoins(e.target.value)} />
              </label>
              <label className="field">
                Nota
                <input value={grantNote} onChange={(e) => setGrantNote(e.target.value)} />
              </label>
            </div>
            <button className="btn" type="submit" disabled={busy}>
              Acreditar
            </button>
          </form>
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="card">
          <h2 className="h3">Verificaciones pendientes ({verifications.length})</h2>
          <div style={{ marginTop: 10 }}>
            {verifications.length === 0 ? (
              <div className="empty">Sin verificaciones pendientes</div>
            ) : (
              verifications.map((ver) => (
                <div className="app-row" key={ver.id}>
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <b>{ver.user.name || ver.user.profile?.displayName || ver.user.email}</b>
                    <div className="tiny">
                      {ver.user.email} · {ver.user.country || '—'} · {ver.user.side === 'LOCAL' ? 'Cuba' : 'Exterior'}
                    </div>
                    {ver.note && <div className="tiny">{ver.note}</div>}
                  </div>
                  <div className="row">
                    <button
                      className="btn sm"
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => api(`/admin/verifications/${ver.id}/decide`, { method: 'POST', body: JSON.stringify({ approve: true }) }), 'Verificación aprobada')}
                    >
                      Aprobar
                    </button>
                    <button
                      className="btn line sm"
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => api(`/admin/verifications/${ver.id}/decide`, { method: 'POST', body: JSON.stringify({ approve: false }) }), 'Verificación rechazada')}
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="card">
          <h2 className="h3">Retiros solicitados ({payouts.length})</h2>
          <p className="muted" style={{ fontSize: 12, marginTop: 4 }}>
            Aprobar registra el visto bueno; el desembolso real se hace fuera de la app (fase 3 con validación legal).
          </p>
          <div style={{ marginTop: 10 }}>
            {payouts.length === 0 ? (
              <div className="empty">Sin retiros pendientes</div>
            ) : (
              payouts.map((payout) => (
                <div className="app-row" key={payout.id}>
                  <div style={{ flex: 1, minWidth: 160 }}>
                    <b>{payout.user?.name || payout.user?.email || payout.userId}</b>
                    <div className="tiny">
                      {payout.coins} monedas · {payout.user?.country || '—'}
                    </div>
                  </div>
                  <div className="row">
                    <button
                      className="btn sm"
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => api(`/admin/payouts/${payout.id}/decide`, { method: 'POST', body: JSON.stringify({ approve: true }) }), 'Retiro aprobado (desembolso manual)')}
                    >
                      Aprobar
                    </button>
                    <button
                      className="btn line sm"
                      type="button"
                      disabled={busy}
                      onClick={() => run(() => api(`/admin/payouts/${payout.id}/decide`, { method: 'POST', body: JSON.stringify({ approve: false }) }), 'Retiro rechazado y monedas devueltas')}
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2 className="h3">Reportes ({reports.length})</h2>
        <div className="table-wrap" style={{ marginTop: 10 }}>
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Reporta</th>
                <th>Reportado</th>
                <th>Motivo</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {reports.length === 0 ? (
                <tr>
                  <td colSpan={6}>Sin reportes</td>
                </tr>
              ) : (
                reports.map((report) => (
                  <tr key={report.id}>
                    <td>{new Date(report.createdAt).toLocaleDateString('es-ES')}</td>
                    <td>{report.reporter?.email || report.reporterId}</td>
                    <td>{report.target?.email || report.targetId}</td>
                    <td>
                      {report.reason}
                      {report.details ? ` — ${report.details}` : ''}
                    </td>
                    <td>
                      <span className={`pill ${report.status === 'OPEN' ? 'warn' : 'ok'}`}>{report.status}</span>
                    </td>
                    <td>
                      {report.status !== 'RESOLVED' && report.status !== 'DISMISSED' && (
                        <div className="row">
                          <button
                            className="btn sm"
                            type="button"
                            disabled={busy}
                            onClick={() => run(() => api(`/admin/reports/${report.id}/resolve`, { method: 'POST', body: JSON.stringify({ status: 'RESOLVED' }) }), 'Reporte resuelto')}
                          >
                            Resolver
                          </button>
                          <button
                            className="btn line sm"
                            type="button"
                            disabled={busy}
                            onClick={() => run(() => api(`/admin/reports/${report.id}/resolve`, { method: 'POST', body: JSON.stringify({ status: 'DISMISSED' }) }), 'Reporte descartado')}
                          >
                            Descartar
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="row between fwrap">
          <h2 className="h3">Usuarios</h2>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              void load(query);
            }}
          >
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar email o nombre…"
              style={{ padding: '8px 11px', borderRadius: 10, border: '1px solid var(--line)', background: 'var(--card)', fontSize: 12 }}
            />
            <button className="btn line sm" type="submit" disabled={busy}>
              Buscar
            </button>
          </form>
        </div>
        <div className="table-wrap" style={{ marginTop: 10 }}>
          <table>
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Rol</th>
                <th>Lado</th>
                <th>Verificado</th>
                <th>Monedas</th>
                <th>ID (para acreditar)</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>
                    {user.name || user.profile?.displayName || '—'}
                    <div className="tiny">{user.email}</div>
                  </td>
                  <td>{user.role}</td>
                  <td>{user.side === 'LOCAL' ? 'Cuba' : 'Exterior'}</td>
                  <td>{user.isVerified ? '✓' : '—'}</td>
                  <td>{user.wallet?.coinBalance ?? 0}</td>
                  <td>
                    <code style={{ fontSize: 10 }}>{user.id}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
