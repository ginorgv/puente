'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { api, errMsg, getToken, SOCKET_URL } from '@/lib/api';
import type { Gift, Message } from '@/lib/types';

export default function ConversationPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const [messages, setMessages] = useState<Message[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [gifts, setGifts] = useState<Gift[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const append = useCallback((msg: Message) => {
    setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
  }, []);

  const systemMessage = useCallback(
    (body: string, conversationId: string): Message => ({
      id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      conversationId,
      senderId: 'system',
      body,
      translatedBody: null,
      createdAt: new Date().toISOString(),
    }),
    [],
  );

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    api<{ messages: Message[]; me: string }>(`/conversations/${id}/messages`)
      .then((res) => {
        if (!cancelled) {
          setMessages(res.messages);
          setMe(res.me);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(errMsg(err, 'No se pudo cargar la conversación'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    api<{ gifts: Gift[] }>('/gifts')
      .then((res) => {
        if (!cancelled) setGifts(res.gifts);
      })
      .catch(() => undefined);

    const token = getToken();
    let socket: Socket | null = null;
    if (token) {
      socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'] });
      socket.on('connect', () => socket?.emit('conversation:join', id));
      socket.on('message:new', (msg: Message) => {
        if (msg.conversationId === id) append(msg);
      });
      socket.on('gift:received', (payload: { gift: { name: string }; coins: number; conversationId: string }) => {
        if (payload.conversationId === id) {
          append(systemMessage(`Regalo recibido: ${payload.gift.name} (+${payload.coins} monedas)`, id));
        }
      });
    }

    return () => {
      cancelled = true;
      socket?.disconnect();
    };
  }, [id, append, systemMessage]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!id || !text.trim()) return;
    const body = text.trim();
    setText('');
    setError('');
    try {
      const res = await api<{ message: Message }>(`/conversations/${id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      });
      append(res.message);
    } catch (err) {
      setText(body);
      setError(errMsg(err, 'No se pudo enviar'));
    }
  }

  async function sendGift(giftCode: string, giftName: string) {
    if (!id) return;
    setError('');
    try {
      const res = await api<{ recipientCoins: number }>('/gifts/send', {
        method: 'POST',
        body: JSON.stringify({ conversationId: id, giftCode }),
      });
      append(systemMessage(`Enviaste ${giftName}. Quien lo recibe suma +${res.recipientCoins} monedas.`, id));
    } catch (err) {
      setError(errMsg(err, 'No se pudo enviar el regalo'));
    }
  }

  if (!id) return null;
  if (loading) return <div className="empty" style={{ marginTop: 34 }}>Cargando conversación…</div>;

  const otherName =
    messages.find((m) => m.senderId !== me && m.senderId !== 'system' && m.sender)?.sender?.profile?.displayName ||
    messages.find((m) => m.senderId !== me && m.senderId !== 'system' && m.sender)?.sender?.name ||
    'Conversación';

  return (
    <div style={{ marginTop: 28 }}>
      <div className="row between fwrap" style={{ marginBottom: 12 }}>
        <Link href="/chat" className="tiny" style={{ textDecoration: 'none' }}>
          ← Todas las conversaciones
        </Link>
        <span className="pill ok">Traducción automática ES ⇄ EN</span>
      </div>

      {error && (
        <div className="notice error" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      <div className="chat-box">
        <div className="chat-head">
          <div>
            <b style={{ fontFamily: 'var(--serif)', fontSize: 19 }}>{otherName}</b>
            <div className="tiny">El plan es público; el perfil es privado. Cuídense.</div>
          </div>
          <Link className="btn line sm" href="/billetera">
            Billetera
          </Link>
        </div>

        <div className="chat-messages">
          {messages.length === 0 && (
            <div className="empty">Sin mensajes todavía. Escribe el primero: el plan ya es el tema de conversación.</div>
          )}
          {messages.map((msg) => {
            if (msg.senderId === 'system') {
              return (
                <div key={msg.id} className="bubble sys">
                  {msg.body}
                </div>
              );
            }
            const mine = msg.senderId === me;
            return (
              <div key={msg.id} className={`bubble ${mine ? 'me' : 'them'}`}>
                <div>{msg.body}</div>
                {msg.translatedBody && <div className="tr">{msg.translatedBody}</div>}
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {gifts.length > 0 && (
          <div className="gifts-row">
            <span className="tiny" style={{ alignSelf: 'center' }}>Regalar:</span>
            {gifts.map((gift) => (
              <button key={gift.code} type="button" className="gift-btn" onClick={() => sendGift(gift.code, gift.name)}>
                {gift.name} · {gift.coins}
              </button>
            ))}
          </div>
        )}

        <form className="chat-input" onSubmit={send}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Escribe un mensaje…" maxLength={1000} />
          <button className="btn" type="submit">
            Enviar
          </button>
        </form>
      </div>

      <div className="notice info" style={{ marginTop: 12 }}>
        Puente nunca te pedirá dinero ni datos bancarios por chat. Si alguien lo hace, repórtalo.
      </div>
    </div>
  );
}
