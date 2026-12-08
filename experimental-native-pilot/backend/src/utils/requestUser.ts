import type { Request } from 'express';

export class MissingUserIdentifierError extends Error {
  constructor() {
    super('Missing authenticated user identity');
    this.name = 'MissingUserIdentifierError';
  }
}

export function getRequiredUserIdentifier(req: Request): string {
  // Prefer email — always present in the JWT and maps consistently to the
  // PostgreSQL users table. The in-memory auth IDs (e.g. "user-1234-abc" or
  // "google-sub") are NOT PostgreSQL UUIDs and break DB lookups.
  if (req.user?.email) {
    return req.user.email;
  }

  if (req.user?.id) {
    return req.user.id;
  }

  throw new MissingUserIdentifierError();
}
