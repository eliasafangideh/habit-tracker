// Keeps track of who is logged in and shares it with every screen.
//
// New concept: React "context". It's a way to make one value (here, the
// login session) available to every screen without passing it through
// each component by hand. Think of it like a static property in C# that
// any class can read, except screens automatically re-draw when it changes.
import { createContext, use, useEffect, useState, type PropsWithChildren } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

type AuthState = { session: Session | null; isLoading: boolean };

const AuthContext = createContext<AuthState | null>(null);

export function useSession(): AuthState {
  const value = use(AuthContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}

export function SessionProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<AuthState>({ session: null, isLoading: true });

  useEffect(() => {
    // 1. On start: is there a saved login from last time?
    supabase.auth
      .getSession()
      .then(({ data }) => setState({ session: data.session, isLoading: false }))
      .catch(() => setState({ session: null, isLoading: false }));

    // 2. Afterwards: listen for log in, log out, and token refreshes.
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ session, isLoading: false });
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

// ---- Email + password helpers used by the sign-in screen ----

export const PASSWORD_MIN_LENGTH = 8;
export const EMAIL_MAX_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Client-side checks so users get a quick, friendly message. Supabase checks
// again on the server (and its password rules are set in the dashboard).
export function validateCredentials(email: string, password: string): string | null {
  const trimmed = email.trim();
  if (!EMAIL_PATTERN.test(trimmed) || trimmed.length > EMAIL_MAX_LENGTH) return 'Enter a valid email address.';
  if (password.length < PASSWORD_MIN_LENGTH) return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (password.length > 72) return 'Password must be 72 characters or fewer.';
  return null;
}

export async function signIn(email: string, password: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (!error) return null;
  if (/confirm/i.test(error.message)) return 'Please confirm your email first. Check your inbox for the link.';
  // Same message for "no such user" and "wrong password", so the screen
  // doesn't reveal which emails have accounts.
  return 'Email or password is incorrect.';
}

// Returns { error } or { needsConfirmation } (when Supabase emails a confirm link).
export async function signUp(
  email: string,
  password: string
): Promise<{ error: string | null; needsConfirmation: boolean }> {
  const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
  if (error) return { error: error.message, needsConfirmation: false };
  return { error: null, needsConfirmation: data.session === null };
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
}

// Permanently deletes your account and ALL your data (habits, log, partners).
// The work happens in the "delete-account" server function, because deleting
// a login needs a secret key that must never be inside the app.
export async function deleteAccount(): Promise<void> {
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  // The account is gone; clear the saved session on this phone too.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
}
