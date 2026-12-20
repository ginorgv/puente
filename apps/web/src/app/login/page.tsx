'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errMsg, saveAuth } from '@/lib/api';

type Step = 'email' | 'code';

export default function LoginPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [age, setAge] = useState('25');
  const [side, setSide] = useState<'LOCAL' | 'FOREIGNER'>('FOREIGNER');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  async function requestCode(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api<{ message?: string; hint?: string }>('/auth/request-code', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setInfo([res.message, res.hint].filter(Boolean).join(' '));
      setStep('code');
    } catch (err) {
      setError(errMsg(err, 'No se pudo enviar el código'));
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api<{ token: string; user: unknown }>('/auth/verify', {
        method: 'POST',
        body: JSON.stringify({
          email,
          code,
          name: name || undefined,
          age: age ? Number(age) : undefined,
          side,
          country: country || undefined,
          city: city || undefined,
        }),
      });
      saveAuth(res.token, res.user);
      router.push('/planes');
    } catch (err) {
      setError(errMsg(err, 'Código inválido'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 520, margin: '40px auto 0' }}>
      <div className="kicker">Entrar en Puente</div>
      <h1 className="h2" style={{ marginBottom: 10 }}>
        {step === 'email' ? 'Tu email, tu código.' : 'Revisa tu correo.'}
      </h1>
      <p className="muted" style={{ fontSize: 13, marginBottom: 18 }}>
        Sin contraseñas: te enviamos un código de 6 dígitos. Si eres nuevo, completas tu perfil en el mismo paso.
      </p>

      {error && (
        <div className="notice error" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}
      {info && step === 'code' && (
        <div className="notice info" style={{ marginBottom: 14 }}>
          {info}
        </div>
      )}

      {step === 'email' ? (
        <form className="card stack" onSubmit={requestCode}>
          <label className="field">
            Email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" />
          </label>
          <label className="field">
            Nombre (opcional si ya tienes cuenta)
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" />
          </label>
          <div className="field-row">
            <label className="field">
              Edad (mín. 18)
              <input type="number" min={18} max={99} value={age} onChange={(e) => setAge(e.target.value)} />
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
          <button className="btn" type="submit" disabled={busy}>
            {busy ? 'Enviando…' : 'Enviar código'}
          </button>
        </form>
      ) : (
        <form className="card stack" onSubmit={verify}>
          <div className="notice ok">Código enviado a <b>{email}</b>. Vence en 10 minutos.</div>
          <label className="field">
            Código de 6 dígitos
            <input inputMode="numeric" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" style={{ letterSpacing: '.35em', fontSize: 20, textAlign: 'center' }} />
          </label>
          <button className="btn" type="submit" disabled={busy}>
            {busy ? 'Entrando…' : 'Entrar'}
          </button>
          <button className="btn line" type="button" onClick={() => setStep('email')} disabled={busy}>
            Cambiar email
          </button>
        </form>
      )}
    </div>
  );
}
