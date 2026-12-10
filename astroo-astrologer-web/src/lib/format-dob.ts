/**
 * Formats a customer date-of-birth string into a readable Indian date (e.g. "15 Aug 1995").
 */
export function formatCustomerDob(dob?: string | null): string | null {
  if (!dob || typeof dob !== 'string') return null;
  const trimmed = dob.trim();
  if (!trimmed) return null;

  const datePart = trimmed.split('T')[0];
  const parsed = new Date(`${datePart}T00:00:00Z`);
  if (isNaN(parsed.getTime())) {
    return trimmed;
  }

  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
