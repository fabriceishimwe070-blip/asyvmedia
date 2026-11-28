export function sanitizeNextPath(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (trimmed.includes('\\')) return null;
  return trimmed;
}

export function defaultDestinationForRole(role: string): string {
  if (role === 'admin') return '/admin';
  if (role === 'member') return '/member';
  return '/';
}

export function destinationAfterLogin(role: string, nextPath: string | null): string {
  return sanitizeNextPath(nextPath) ?? defaultDestinationForRole(role);
}
