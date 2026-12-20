import { env } from './env';

const cache = new Map<string, string>();

/**
 * Traduce texto con DeepL si hay DEEPL_API_KEY. Si no, devuelve null
 * (la app muestra solo el mensaje original). Cachea por texto+idioma.
 */
export async function translateText(text: string, target: 'EN' | 'ES'): Promise<string | null> {
  if (!env.deeplApiKey || !text.trim()) return null;

  const key = `${target}:${text}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const base = env.deeplApiKey.endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com';
  const targetLang = target === 'EN' ? 'EN-US' : 'ES';

  try {
    const res = await fetch(`${base}/v2/translate`, {
      method: 'POST',
      headers: {
        Authorization: `DeepL-Auth-Key ${env.deeplApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: [text], target_lang: targetLang }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.warn('[translate] DeepL respondió', res.status);
      return null;
    }
    const data = (await res.json()) as { translations?: Array<{ text: string }> };
    const out = data.translations?.[0]?.text ?? null;
    if (out) {
      if (cache.size > 5000) cache.clear();
      cache.set(key, out);
    }
    return out;
  } catch (err) {
    console.warn('[translate] error', err instanceof Error ? err.message : err);
    return null;
  }
}
