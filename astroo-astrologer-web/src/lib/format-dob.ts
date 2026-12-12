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

export function formatCustomerBirthTime(tob?: string | null): string | null {
  if (!tob || typeof tob !== 'string') return null;
  const clean = tob.trim();
  if (!clean) return null;
  const match = clean.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return clean;
  let hours = Number(match[1]);
  const minutes = match[2];
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;
}
