// The one Supabase client the whole app shares.
//
// Supabase gives us three things through this client:
//  - auth: sign up / log in / log out, and remembering who is logged in
//  - the database: read and write our tables (Row Level Security decides
//    which rows each user may touch)
//  - functions: call our server-side Edge Functions (used later for the AI voice)
import 'react-native-url-polyfill/auto'; // fills in the web "URL" helper that supabase-js expects
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// These come from the .env file. Expo only exposes variables whose names
// start with EXPO_PUBLIC_, and copies them into the app when it bundles it.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  throw new Error(
    'Supabase is not configured. Copy .env.example to .env, fill in the URL and publishable key, then restart Expo with "npx expo start -c".'
  );
}

export const supabase = createClient(url, publishableKey, {
  auth: {
    // Where the login session is saved so you stay logged in after closing the app.
    storage: AsyncStorage,
    persistSession: true,
    // Login tokens expire after about an hour; this swaps in a fresh one automatically.
    autoRefreshToken: true,
    // Only for websites that receive logins through the page URL. Not us.
    detectSessionInUrl: false,
  },
});

// Only refresh tokens while the app is on screen. When it goes to the
// background, pause the refresh timer (phones may kill background timers anyway).
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

// The logged-in user's id (read from the saved session, no network needed).
export async function currentUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('You are not logged in.');
  return id;
}
