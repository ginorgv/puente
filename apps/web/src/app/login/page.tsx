'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, errMsg, saveAuth } from '@/lib/api';
import type { User } from '@/lib/types';

type Mode = 'password' | 'code';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [codeStep, setCodeStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  function goAfterLogin(user: User) {
    router.push(user.role === 'ADMIN' ? '/admin' : '/planes');
  }

  async function loginWithPassword(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      saveAuth(res.token, res.user);
      goAfterLogin(res.user);
    } catch (err) {
      setError(errMsg(err, 'No se pudo iniciar sesión'));
    } finally {
      setBusy(false);
    }
  }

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
      setCodeStep('code');
    } catch (err) {
      setError(errMsg(err, 'No se pudo enviar el código'));
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api<{ token: string; user: User }>('/auth/verify', {
        method: 'POST',
        body: JSON.stringify({ email, code }),
      });
      saveAuth(res.token, res.user);
      goAfterLogin(res.user);
    } catch (err) {
      setError(errMsg(err, 'Código inválido'));
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setError('');
    setInfo('');
    setCodeStep('email');
  }

  return (
    <div style={{ maxWidth: 480, margin: '40px auto 0' }}>
      <div className="kicker">Entrar en Puente</div>
      <h1 className="h2" style={{ marginBottom: 10 }}>
        Bienvenido <em>de nuevo.</em>
      </h1>
      <p className="muted" style={{ fontSize: 13, marginBottom: 18 }}>
        Entra con tu email y contraseña. Si aún no tienes cuenta,{' '}
        <Link href="/registro" style={{ color: 'var(--terra)', fontWeight: 700 }}>
          créala aquí
        </Link>
        .
      </p>

      <div className="toggle" style={{ marginBottom: 16 }}>
        <button type="button" className={mode === 'password' ? 'on' : ''} onClick={() => switchMode('password')}>
          Contraseña
        </button>
        <button type="button" className={mode === 'code' ? 'on' : ''} onClick={() => switchMode('code')}>
          Código por email
        </button>
      </div>

      {error && (
        <div className="notice error" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}
      {info && mode === 'code' && codeStep === 'code' && (
        <div className="notice info" style={{ marginBottom: 14 }}>
          {info}
        </div>
      )}

      {mode === 'password' ? (
        <form className="card stack" onSubmit={loginWithPassword}>
          <label className="field">
            Email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" autoComplete="email" />
          </label>
          <label className="field">
            Contraseña
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Tu contraseña" autoComplete="current-password" />
          </label>
          <button className="btn" type="submit" disabled={busy}>
            {busy ? 'Entrando…' : 'Iniciar sesión'}
          </button>
          <div className="tiny">
            ¿No recuerdas tu contraseña? Puedes entrar con{' '}
            <button
              type="button"
              onClick={() => switchMode('code')}
              style={{ background: 'none', border: 0, padding: 0, color: 'var(--terra)', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 'inherit' }}
            >
              código por email
            </button>
            .
          </div>
        </form>
      ) : codeStep === 'email' ? (
        <form className="card stack" onSubmit={requestCode}>
          <div className="notice info">
            Te enviaremos un código de 6 dígitos al correo. Sirve para cuentas ya registradas (también es la forma de entrar si aún no
            tienes contraseña).
          </div>
          <label className="field">
            Email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" autoComplete="email" />
          </label>
          <button className="btn" type="submit" disabled={busy}>
            {busy ? 'Enviando…' : 'Enviar código'}
          </button>
        </form>
      ) : (
        <form className="card stack" onSubmit={verifyCode}>
          <div className="notice ok">
            Código enviado a <b>{email}</b>. Vence en 10 minutos.
          </div>
          <label className="field">
            Código de 6 dígitos
            <input
              inputMode="numeric"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="000000"
              style={{ letterSpacing: '.35em', fontSize: 20, textAlign: 'center' }}
            />
          </label>
          <button className="btn" type="submit" disabled={busy}>
            {busy ? 'Entrando…' : 'Entrar'}
          </button>
          <button className="btn line" type="button" onClick={() => setCodeStep('email')} disabled={busy}>
            Cambiar email
          </button>
        </form>
      )}

      <p className="tiny" style={{ marginTop: 16 }}>
        ¿No tienes cuenta?{' '}
        <Link href="/registro" style={{ color: 'var(--terra)', fontWeight: 700 }}>
          Crear cuenta
        </Link>
      </p>
    </div>
  );
}
