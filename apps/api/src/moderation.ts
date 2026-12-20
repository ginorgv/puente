/**
 * Filtro anti-estafa básico para el chat del MVP.
 * Bloquea mensajes que piden dinero o datos bancarios.
 * En producción conviene complementarlo con un proveedor de moderación
 * y revisión humana (especialmente para imágenes y audio).
 */
const SCAM_PATTERNS: RegExp[] = [
  /env[ií]a(me)?\s+(dinero|plata|efectivo)/i,
  /send( me)?\s+money/i,
  /western\s*union/i,
  /moneygram/i,
  /bitcoin|usdt|criptomoneda|wallet/i,
  /transferencia\s+urgente/i,
  /gift\s*card|tarjeta\s+de\s+regalo/i,
  /c[oó]digo\s+de\s+(regalo|google\s*play)/i,
  /invi[eé]rt(e|an)\s+en/i,
  /n[uú]mero\s+de\s+tarjeta|datos\s+bancarios/i,
];

export function checkMessage(text: string): { ok: boolean; reason?: string } {
  for (const pattern of SCAM_PATTERNS) {
    if (pattern.test(text)) {
      return {
        ok: false,
        reason:
          'El mensaje contiene un patrón de estafa o solicitud de dinero. Puente nunca pide dinero ni datos bancarios por chat.',
      };
    }
  }
  return { ok: true };
}
