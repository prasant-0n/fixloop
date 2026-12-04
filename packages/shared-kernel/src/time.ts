export const DEFAULT_SERVICE_TIMEZONE = 'Asia/Kolkata';

export function nowUtc(): Date {
  return new Date();
}

export function formatISTDateTime(
  instant: Date | string,
  timeZone = DEFAULT_SERVICE_TIMEZONE,
): string {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone,
      dateStyle: 'medium',
      timeStyle: 'short',
      hour12: true,
    }).format(date) + (timeZone === 'Asia/Kolkata' ? ' IST' : ` ${timeZone}`)
  );
}
