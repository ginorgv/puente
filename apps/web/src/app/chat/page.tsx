'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '@/lib/api';
import type { ConversationItem } from '@/lib/types';

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export default function ChatListPage() {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api<{ conversations: ConversationItem[] }>('/conversations');
      setConversations(res.conversations);
    } catch (err) {
      setError(errMsg(err, 'No se pudieron cargar las conversaciones'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <div className="sec-head" style={{ marginTop: 34 }}>
        <div>
          <div className="kicker">Mensajes</div>
          <h1 className="h2">
            Tus <em>conversaciones</em>
          </h1>
        </div>
        <Link className="chipbtn line" href="/planes">
          Buscar planes
        </Link>
      </div>

      {error && (
        <div className="notice error" style={{ marginBottom: 14 }}>
          {error} {error.includes('autorizado') && <Link href="/login">Entrar</Link>}
        </div>
      )}

      {loading ? (
        <div className="empty">Cargando conversaciones…</div>
      ) : conversations.length === 0 ? (
        <div className="empty">
          Aún no tienes conversaciones. Cuando te elijan como +1 (o elijas a alguien), el chat aparece aquí.
          <div style={{ marginTop: 12 }}>
            <Link className="btn sm" href="/planes">
              Ver planes
            </Link>
          </div>
        </div>
      ) : (
        <div className="stack">
          {conversations.map((conv) => {
            const otherName = conv.other?.profile?.displayName || conv.other?.name || 'Usuario';
            return (
              <Link key={conv.id} href={`/chat/${conv.id}`} className="card" style={{ textDecoration: 'none', color: 'inherit' }}>
                <div className="row between fwrap">
                  <div className="row fwrap">
                    <b style={{ fontFamily: 'var(--serif)', fontSize: 18 }}>{otherName}</b>
                    <span className="pill">{conv.other?.side === 'LOCAL' ? 'En Cuba' : 'En el exterior'}</span>
                    <span className="pill ok">{conv.plan.title}</span>
                  </div>
                  <span className="tiny">{dateLabel(conv.plan.startsAt)}</span>
                </div>
                <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>
                  {conv.lastMessage ? (
                    <>
                      <b>{conv.lastMessage.senderId === conv.other?.id ? otherName : 'Tú'}:</b> {conv.lastMessage.body}
                    </>
                  ) : (
                    'Sin mensajes todavía. Abre el chat y saluda.'
                  )}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
