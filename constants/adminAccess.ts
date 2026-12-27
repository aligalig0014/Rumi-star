export const AUTHORIZED_ADMIN_EMAILS = [
  'rumistarofficial2000@gmail.com',
  'officialmeharg@gmail.com',
] as const;

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;
  return (AUTHORIZED_ADMIN_EMAILS as readonly string[]).includes(normalized);
}
