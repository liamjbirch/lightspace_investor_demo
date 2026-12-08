import type { WorkRequest } from './marketplace-model';

// This record is a walkthrough state. It carries no asset, balance or settlement authority.
export function tokenPaymentKey(request: WorkRequest): string | null {
  const accepted = request.accepted;
  if (!accepted || accepted.propertyId !== request.propertyId) return null;
  const quote = accepted.quote as typeof accepted.quote & { versionId?: string; contentHash?: string };
  return JSON.stringify([request.propertyId, request.id, accepted.id, quote.id,
    quote.revision, quote.versionId || null, quote.contentHash || JSON.stringify(quote)]);
}
export function tokenPaymentSimulation(request: WorkRequest, recordedAt: string) {
  const key = tokenPaymentKey(request);
  if (!key) return null;
  return { key, mode: 'illustrative' as const, status: 'simulation_recorded' as const,
    tokenAmount: null, settlement: 'not_connected' as const, recordedAt };
}
export type TokenPaymentSimulation = NonNullable<ReturnType<typeof tokenPaymentSimulation>>;
