'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { clearAuth, getStoredUser, getToken } from '@/lib/api';
import type { User } from '@/lib/types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function Header() {
  const [user, setUser] = useState<User | null>(null);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (getToken()) setUser(getStoredUser<User>());

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  function logout() {
    clearAuth();
    setUser(null);
    window.location.href = '/';
  }

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    setInstallEvent(null);
  }

  return (
    <header className="masthead">
      <Link href="/" className="brand">
        Puente
      </Link>
      <nav className="nav">
        <Link href="/planes">Planes</Link>
        {user ? (
          <>
            <Link href="/billetera">Billetera</Link>
            <Link href="/chat">Chat</Link>
            {user.role === 'ADMIN' && (
              <Link href="/admin" className="pill terra" style={{ textTransform: 'none', letterSpacing: 0 }}>
                Panel admin
              </Link>
            )}
            <button className="linklike" onClick={logout} type="button">
              Salir
            </button>
          </>
        ) : (
          <>
            <Link href="/login">Entrar</Link>
            <Link href="/registro">Crear cuenta</Link>
          </>
        )}
        {installEvent && (
          <button className="install-btn" onClick={install} type="button">
            Instalar app
          </button>
        )}
      </nav>
    </header>
  );
}
