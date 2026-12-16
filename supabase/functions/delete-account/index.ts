// Supabase Edge Function: permanently deletes the CALLER's own account.
//
// Apple requires apps that let you sign up to also let you delete your
// account from inside the app. Deleting a login (an auth user) needs the
// project's secret / service-role key, which must never be in the app, so
// this small server function does it.
//
// Security:
//  - "Verify JWT" stays ON, and we look the user up from their own token, so
//    you can only ever delete YOURSELF (there's no user id parameter to fake).
//  - The secret key comes from Supabase's built-in function environment.
//  - Your habits, daily log, profile and partnerships are removed by the
//    database automatically ("on delete cascade" on every table).
import { createClient } from 'npm:@supabase/supabase-js@2';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

// Supabase provides these to every Edge Function. Newer projects expose secret
// keys as a JSON object (SUPABASE_SECRET_KEYS); older ones as SUPABASE_SERVICE_ROLE_KEY.
function secretKey(): string | undefined {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    return keys.default ?? Object.values(keys)[0];
  } catch {
    return undefined;
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const key = secretKey();
  if (!url || !key) return json({ error: 'Server is not configured.' }, 500);

  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Not logged in.' }, 401);

  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  // Who is calling? Taken from their own login token.
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) return json({ error: 'Not logged in.' }, 401);

  const { error: deleteError } = await admin.auth.admin.deleteUser(data.user.id);
  if (deleteError) {
    console.error('Delete failed', deleteError);
    return json({ error: 'Could not delete the account. Please try again.' }, 500);
  }
  return json({ deleted: true });
});
