'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, errMsg } from '@/lib/api';

const CATEGORIES = ['cena', 'cafe', 'musica', 'caminata', 'playa', 'baile', 'idiomas', 'otro'];

export default function NuevoPlanPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('cena');
  const [description, setDescription] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [zone, setZone] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const iso = new Date(startsAt).toISOString();
      const res = await api<{ plan: { id: string } }>('/plans', {
        method: 'POST',
        body: JSON.stringify({ title, category, description, startsAt: iso, zone, exactAddress: exactAddress || undefined }),
      });
      router.push(`/planes/${res.plan.id}`);
    } catch (err) {
      setError(errMsg(err, 'No se pudo publicar el plan'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 640, margin: '34px auto 0' }}>
      <div className="kicker">Nuevo plan</div>
      <h1 className="h2" style={{ marginBottom: 8 }}>
        ¿Qué te gustaría <em>hacer?</em>
      </h1>
      <p className="muted" style={{ fontSize: 13, marginBottom: 18 }}>
        Publica una actividad concreta. La dirección exacta se revela solo cuando elijas a tu +1.
      </p>

      {error && (
        <div className="notice error" style={{ marginBottom: 14 }}>
          {error} {error.includes('autorizado') && <Link href="/login">Entrar</Link>}
        </div>
      )}

      <form className="card stack" onSubmit={submit}>
        <label className="field">
          Título
          <input required minLength={3} maxLength={90} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Cena en un paladar habanero" />
        </label>

        <div className="field-row">
          <label className="field">
            Categoría
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Día y hora
            <input type="datetime-local" required value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </label>
        </div>

        <label className="field">
          Descripción
          <textarea required minLength={10} maxLength={600} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Cuenta la idea en una o dos frases." />
        </label>

        <div className="field-row">
          <label className="field">
            Zona (aproximada)
            <input required value={zone} onChange={(e) => setZone(e.target.value)} placeholder="Vedado, La Habana" />
          </label>
          <label className="field">
            Dirección exacta (privada)
            <input value={exactAddress} onChange={(e) => setExactAddress(e.target.value)} placeholder="Calle 29 e/ B y C" />
          </label>
        </div>

        <div className="notice info">Solo perfiles verificados pueden aplicar. Tú eliges a tu +1.</div>

        <div className="row fwrap">
          <button className="btn" type="submit" disabled={busy}>
            {busy ? 'Publicando…' : 'Publicar plan'}
          </button>
          <Link className="btn line" href="/planes">
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  );
}
