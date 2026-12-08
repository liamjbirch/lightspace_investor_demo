export function getStoredUserIdentifier(): string | null {
  const candidates = [
    localStorage.getItem('userId'),
    localStorage.getItem('userEmail'),
  ];

  for (const candidate of candidates) {
    const normalized = String(candidate || '').trim();
    if (normalized) {
      return normalized;
    }
  }

  return null;
}