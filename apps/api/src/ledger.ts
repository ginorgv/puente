import type { LedgerType, Prisma } from '@prisma/client';
import { HttpError } from './errors';

/**
 * Ledger de doble entrada simplificado: cada movimiento de monedas
 * crea un LedgerEntry con el saldo resultante. Nunca se edita un saldo
 * "a mano": siempre se pasa por aquí dentro de una transacción.
 */
export async function applyLedger(
  tx: Prisma.TransactionClient,
  args: { userId: string; delta: number; type: LedgerType; note?: string; refId?: string },
) {
  if (!Number.isInteger(args.delta)) throw new HttpError(400, 'Movimiento de monedas inválido');

  const wallet = await tx.wallet.upsert({
    where: { userId: args.userId },
    update: {},
    create: { userId: args.userId },
  });

  const updated = await tx.wallet.update({
    where: { id: wallet.id },
    data: { coinBalance: { increment: args.delta } },
  });

  if (updated.coinBalance < 0) {
    // Al lanzar dentro de la transacción se revierte el cambio
    throw new HttpError(400, 'Saldo de monedas insuficiente');
  }

  return tx.ledgerEntry.create({
    data: {
      walletId: wallet.id,
      delta: args.delta,
      balanceAfter: updated.coinBalance,
      type: args.type,
      note: args.note ?? null,
      refId: args.refId ?? null,
    },
  });
}
