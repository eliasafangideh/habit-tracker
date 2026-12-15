// Small helpers so screens never wait forever and always have a readable error.

// Gives up on a slow request after `ms` milliseconds. Without this, a request
// that never answers would leave a spinner on screen forever.
// `step` names what we were doing, so the error says WHERE it got stuck.
export function withTimeout<T>(promise: Promise<T>, step: string, ms = 15000): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${step} took longer than ${ms / 1000} seconds.`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Turns any thrown value into a message for the screen, with a hint for
// the common setup mistakes. Supabase database errors carry a Postgres
// error "code"; we translate the usual ones.
export function describeError(error: unknown): string {
  const e = (typeof error === 'object' && error !== null ? error : {}) as { message?: string; code?: string };
  const message = e.message ?? String(error);
  switch (e.code) {
    case '42P01': // table doesn't exist
    case 'PGRST205': // table not found in the API's schema cache
      return `${message}\n\nThe database tables are missing. Run supabase/phase2_schema.sql in the Supabase SQL Editor.`;
    case '42501': // permission denied
      return `${message}\n\nThe database refused access. Re-run supabase/phase2_schema.sql to restore the grants and RLS policies.`;
    case 'PGRST301':
    case 'PGRST303':
      return `${message}\n\nYour login expired. Log out and log in again.`;
  }
  if (/network request failed|fetch/i.test(message)) return `${message}\n\nCheck your internet connection.`;
  if (/took longer than/.test(message)) return `${message}\n\nCheck your internet connection, then tap Try again.`;
  return message;
}
