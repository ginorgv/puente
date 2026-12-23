'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errMsg, saveAuth } from '@/lib/api';
import type { User } from '@/lib/types';

export default function RegistroPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [age, setAge] = useState('25');
  const [side, setSide] = useState<'LOCAL' | 'FOREIGNER'>('FOREIGNER');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres');
      return;
    }
    if (password !== password2) {
      setError('Las contraseñas no coinciden');
      return;
    }
    const ageNum = Number(age);
    if (!Number.isFinite(ageNum) || ageNum < 18) {
      setError('Debes tener 18 años o más');
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ token: string; user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          age: ageNum,
          side,
          country: country || undefined,
          city: city || undefined,
        }),
      });
      saveAuth(res.token, res.user);
      router.push('/billetera');
    } catch (err) {
      setError(errMsg(err, 'No se pudo crear la cuenta'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 560, margin: '40px auto 0' }}>
      <div className="kicker">Crear cuenta</div>
      <h1 className="h2" style={{ marginBottom: 10 }}>
        Únete a <em>Puente.</em>
      </h1>
      <p className="muted" style={{ fontSize: 13, marginBottom: 18 }}>
        ¿Ya tienes cuenta?{' '}
        <Link href="/login" style={{ color: 'var(--terra)', fontWeight: 700 }}>
          Inicia sesión
        </Link>
        .
      </p>

      {error && (
        <div className="notice error" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}

      <form className="card stack" onSubmit={submit}>
        <div className="field-row">
          <label className="field">
            Nombre
            <input required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" autoComplete="name" />
          </label>
          <label className="field">
            Email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" autoComplete="email" />
          </label>
        </div>

        <div className="field-row">
          <label className="field">
            Contraseña (mín. 8)
            <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 8 caracteres" autoComplete="new-password" />
          </label>
          <label className="field">
            Repite la contraseña
            <input type="password" required minLength={8} value={password2} onChange={(e) => setPassword2(e.target.value)} placeholder="Otra vez" autoComplete="new-password" />
          </label>
        </div>

        <div className="field-row">
          <label className="field">
            Edad (mín. 18)
            <input type="number" min={18} max={99} required value={age} onChange={(e) => setAge(e.target.value)} />
          </label>
          <label className="field">
            ¿Dónde estás?
            <select value={side} onChange={(e) => setSide(e.target.value as 'LOCAL' | 'FOREIGNER')}>
              <option value="FOREIGNER">En el exterior</option>
              <option value="LOCAL">En Cuba</option>
            </select>
          </label>
        </div>

        <div className="field-row">
          <label className="field">
            País
            <input value={country} onChange={(e) => setCountry(e.target.value)} placeholder="Cuba, España, EE. UU…" />
          </label>
          <label className="field">
            Ciudad
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="La Habana, Madrid…" />
          </label>
        </div>

        <div className="notice info">
          Solo para mayores de 18 años. La app es gratis si estás en Cuba; si estás fuera, podrás comprar monedas para regalar y
          conversar.
        </div>

        <button className="btn" type="submit" disabled={busy}>
          {busy ? 'Creando cuenta…' : 'Crear cuenta'}
        </button>
      </form>

      <p className="tiny" style={{ marginTop: 16 }}>
        ¿Ya tienes cuenta?{' '}
        <Link href="/login" style={{ color: 'var(--terra)', fontWeight: 700 }}>
          Iniciar sesión
        </Link>
      </p>
    </div>
  );
}
