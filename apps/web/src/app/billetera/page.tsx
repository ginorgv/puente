'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '@/lib/api';
import type { LedgerEntry, Order, Payout, User } from '@/lib/types';

interface Product {
  id: string;
  code: string;
  name: string;
  coins: number;
  priceCents: number;
  currency: string;
}

interface WalletResponse {
  wallet: { coinBalance: number };
  products: Product[];
  entries: LedgerEntry[];
  orders: Order[];
  payouts: Payout[];
  provider: string;
}

const money = (cents: number, currency = 'USD') =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency }).format(cents / 100);

export default function BilleteraPage() {
  const [data, setData] = useState<WalletResponse | null>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [payoutCoins, setPayoutCoins] = useState('100');
  const [me, setMe] = useState<User | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    try {
      const [res, meRes] = await Promise.all([api<WalletResponse>('/wallet'), api<{ user: User }>('/me')]);
      setData(res);
      setMe(meRes.user);
      setError('');
    } catch (err) {
      setError(errMsg(err, 'No se pudo cargar la billetera'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function buy(product: Product) {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const res = await api<{ checkoutUrl: string | null; provider: string }>('/wallet/orders', {
        method: 'POST',
        body: JSON.stringify({ productCode: product.code }),
      });
      if (res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
        return;
      }
      setInfo(
        'Orden creada en modo manual (beta). Un administrador debe confirmarla para acreditar las monedas. No se ha cobrado dinero real.',
      );
      await load();
    } catch (err) {
      setError(errMsg(err, 'No se pudo iniciar la compra'));
    } finally {
      setBusy(false);
    }
  }

  async function requestPayout(e: React.FormEvent) {
    e.preventDefault();
    const coins = Number(payoutCoins);
    if (!Number.isFinite(coins) || coins < 100) {
      setError('El mínimo para retirar es 100 monedas');
      return;
    }
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await api('/wallet/payouts', { method: 'POST', body: JSON.stringify({ coins }) });
      setInfo('Solicitud de retiro registrada. Un administrador la revisará; el desembolso real se gestiona fuera de la app.');
      await load();
    } catch (err) {
      setError(errMsg(err, 'No se pudo solicitar el retiro'));
    } finally {
      setBusy(false);
    }
  }

  async function requestVerification() {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await api('/me/verification', { method: 'POST', body: JSON.stringify({}) });
      setInfo('Solicitud de verificación enviada. Un administrador la revisará desde /admin.');
      await load();
    } catch (err) {
      setError(errMsg(err, 'No se pudo solicitar la verificación'));
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await api('/me/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: currentPassword || undefined, newPassword }),
      });
      setInfo('Contraseña actualizada.');
      setCurrentPassword('');
      setNewPassword('');
      await load();
    } catch (err) {
      setError(errMsg(err, 'No se pudo actualizar la contraseña'));
    } finally {
      setBusy(false);
    }
  }

  if (!data) {
    return (
      <div style={{ marginTop: 34 }}>
        {error ? (
          <div className="notice error">
            {error} {error.includes('autorizado') && <Link href="/login">Entrar</Link>}
          </div>
        ) : (
          <div className="empty">Cargando billetera…</div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="sec-head" style={{ marginTop: 34 }}>
        <div>
          <div className="kicker">Mi billetera</div>
          <h1 className="h2">
            Monedas y <em>regalos</em>
          </h1>
        </div>
        <div className="row fwrap">
          <Link className="chipbtn line" href="/chat">
            Ir al chat
          </Link>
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

      <div className="grid-2">
        <div className="balance-card">
          <div className="lbl">Saldo disponible</div>
          <div className="amt">
            {data.wallet.coinBalance.toLocaleString('es-ES')} <small>monedas</small>
          </div>
          <div className="tiny" style={{ color: 'rgba(242,234,221,.6)', marginTop: 8 }}>
            Proveedor de pagos activo: <b style={{ color: 'var(--terra2)' }}>{data.provider}</b>. En Cuba la app es gratis; las
            monedas las compra el extranjero para regalar y conversar.
          </div>
        </div>

        <div className="card">
          <div className="row between fwrap">
            <h2 className="h3">Comprar monedas</h2>
            <span className="tiny">Tarjeta o USDT según proveedor</span>
          </div>
          <div className="stack" style={{ marginTop: 12 }}>
            {data.products.map((product) => (
              <div className="product" key={product.id}>
                <div>
                  <b>{product.name}</b>
                  <div className="tiny">{product.coins.toLocaleString('es-ES')} monedas para regalar y conversar</div>
                </div>
                <button className="btn sm" type="button" disabled={busy} onClick={() => buy(product)}>
                  {money(product.priceCents, product.currency)}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="row between fwrap">
          <div style={{ flex: 1, minWidth: 240 }}>
            <h2 className="h3">Verificación de identidad</h2>
            <p className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
              {me?.isVerified
                ? 'Tu identidad está verificada. Ya puedes aplicar a planes como +1.'
                : me?.verification?.status === 'PENDING'
                  ? 'Tu solicitud está pendiente de revisión por un administrador.'
                  : me?.verification?.status === 'REJECTED'
                    ? 'Tu verificación fue rechazada. Puedes volver a solicitar.'
                    : 'Solicita la verificación para poder aplicar a planes como +1. Solo los perfiles verificados pueden postularse.'}
            </p>
          </div>
          {me?.isVerified ? (
            <span className="pill ok">Verificado</span>
          ) : me?.verification?.status === 'PENDING' ? (
            <span className="pill warn">Pendiente</span>
          ) : (
            <button className="btn" type="button" disabled={busy} onClick={requestVerification}>
              {me?.verification?.status === 'REJECTED' ? 'Volver a solicitar' : 'Solicitar verificación'}
            </button>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="row between fwrap">
          <div style={{ flex: 1, minWidth: 240 }}>
            <h2 className="h3">Contraseña</h2>
            <p className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
              {me?.hasPassword
                ? 'Puedes cambiar tu contraseña de acceso.'
                : 'Tu cuenta no tiene contraseña todavía. Define una para entrar más rápido la próxima vez (sin esperar código).'}
            </p>
          </div>
          {me?.role === 'ADMIN' && (
            <Link className="btn line sm" href="/admin">
              Panel de administración
            </Link>
          )}
        </div>
        <form className="row fwrap" style={{ marginTop: 12 }} onSubmit={changePassword}>
          {me?.hasPassword && (
            <input
              type="password"
              placeholder="Contraseña actual"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              style={{ padding: '10px 12px', borderRadius: 11, border: '1px solid var(--line)', background: 'var(--card)', minWidth: 170 }}
            />
          )}
          <input
            type="password"
            placeholder="Nueva contraseña (mín. 8)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
            style={{ padding: '10px 12px', borderRadius: 11, border: '1px solid var(--line)', background: 'var(--card)', minWidth: 190 }}
          />
          <button className="btn" type="submit" disabled={busy}>
            {me?.hasPassword ? 'Cambiar contraseña' : 'Definir contraseña'}
          </button>
        </form>
      </div>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="card">
          <h2 className="h3">Solicitar retiro</h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
            El retiro descuenta monedas y queda como solicitud. El pago real lo gestiona un administrador (fase 3, requiere
            validación legal y de pagos).
          </p>
          <form onSubmit={requestPayout} className="row fwrap" style={{ marginTop: 12 }}>
            <input
              type="number"
              min={100}
              step={10}
              value={payoutCoins}
              onChange={(e) => setPayoutCoins(e.target.value)}
              style={{ width: 130, padding: '10px 12px', borderRadius: 11, border: '1px solid var(--line)', background: 'var(--card)' }}
            />
            <button className="btn" type="submit" disabled={busy}>
              Solicitar retiro
            </button>
          </form>
        </div>

        <div className="card">
          <h2 className="h3">Cómo se reparte</h2>
          <p className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>
            De cada regalo, el <b>65%</b> va a quien lo recibe y el resto lo retiene la plataforma para operar, moderar y
            traducir. El porcentaje es configurable y el reparto real se define con la estructura legal.
          </p>
          <div className="notice info" style={{ marginTop: 12 }}>
            No se cobra por desbloquear perfiles. Se cobra por atención real: conversar y regalar.
          </div>
        </div>
      </div>

      <section className="sec" style={{ marginTop: 34 }}>
        <div className="sec-head">
          <div>
            <div className="kicker">Historial</div>
            <h2 className="h2" style={{ fontSize: 28 }}>
              Últimos <em>movimientos</em>
            </h2>
          </div>
        </div>
        {data.entries.length === 0 ? (
          <div className="empty">Aún no hay movimientos de monedas.</div>
        ) : (
          <div className="table-wrap card" style={{ padding: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Tipo</th>
                  <th>Detalle</th>
                  <th>Movimiento</th>
                  <th>Saldo</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((entry) => (
                  <tr key={entry.id}>
                    <td>{new Date(entry.createdAt).toLocaleString('es-ES')}</td>
                    <td>{entry.type}</td>
                    <td>{entry.note || '—'}</td>
                    <td style={{ color: entry.delta >= 0 ? 'var(--sea)' : 'var(--terra)', fontWeight: 700 }}>
                      {entry.delta >= 0 ? '+' : ''}
                      {entry.delta}
                    </td>
                    <td>{entry.balanceAfter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="sec" style={{ marginTop: 30 }}>
        <div className="grid-2">
          <div>
            <h2 className="h3">Órdenes</h2>
            <div className="table-wrap card" style={{ padding: 0, marginTop: 10 }}>
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Estado</th>
                    <th>Importe</th>
                  </tr>
                </thead>
                <tbody>
                  {data.orders.length === 0 ? (
                    <tr>
                      <td colSpan={3}>Sin órdenes</td>
                    </tr>
                  ) : (
                    data.orders.map((order) => (
                      <tr key={order.id}>
                        <td>{order.product?.name || 'Monedas'}</td>
                        <td>{order.status}</td>
                        <td>{money(order.amountCents, order.currency)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h2 className="h3">Retiros</h2>
            <div className="table-wrap card" style={{ padding: 0, marginTop: 10 }}>
              <table>
                <thead>
                  <tr>
                    <th>Monedas</th>
                    <th>Estado</th>
                    <th>Fecha</th>
                  </tr>
                </thead>
                <tbody>
                  {data.payouts.length === 0 ? (
                    <tr>
                      <td colSpan={3}>Sin retiros</td>
                    </tr>
                  ) : (
                    data.payouts.map((payout) => (
                      <tr key={payout.id}>
                        <td>{payout.coins}</td>
                        <td>{payout.status}</td>
                        <td>{new Date(payout.createdAt).toLocaleDateString('es-ES')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
