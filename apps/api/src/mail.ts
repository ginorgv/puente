import { env } from './env';

export async function sendMail(to: string, subject: string, text: string, html?: string): Promise<void> {
  if (env.resendApiKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.resendApiKey}`,
        },
        body: JSON.stringify({
          from: env.mailFrom,
          to: [to],
          subject,
          html: html ?? `<p>${text}</p>`,
        }),
      });
      if (!res.ok) console.warn('[mail] Resend respondió', res.status, await res.text());
    } catch (err) {
      console.warn('[mail] error enviando correo', err);
    }
    return;
  }
  // Modo desarrollo: el código se imprime en los logs del servidor
  console.log(`\n[mail:dev] Para: ${to}\n[mail:dev] Asunto: ${subject}\n${text}\n`);
}
