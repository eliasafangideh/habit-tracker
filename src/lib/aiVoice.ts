// Gets the tough-love message spoken by the AI voice (ElevenLabs), through
// our Supabase Edge Function "tough-love-voice". The API key never touches
// the app: the function holds it on the server.
import { File, Paths } from 'expo-file-system';
import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { withTimeout } from './errors';

// Returns a local file URI of the MP3, ready to play. Throws if anything
// fails, so the caller can fall back to the phone's built-in voice.
export async function fetchAiVoice(text: string): Promise<string> {
  // invoke() automatically sends your login token, so the server knows
  // you're a logged-in user of this app.
  const { data, error } = await withTimeout(
    supabase.functions.invoke('tough-love-voice', { body: { text } }),
    'Getting the AI voice',
    12000
  );
  if (error) throw error;
  if (typeof data?.audio !== 'string') throw new Error('The voice server sent no audio.');

  // Save the audio to the phone's cache folder (temporary files the OS may clean up).
  const file = new File(Paths.cache, 'spoken-message.mp3');
  file.create({ overwrite: true });
  await file.write(data.audio, { encoding: 'base64' });
  return file.uri;
}

// Turns a failure into a short reason shown on the tough-love screen, so you
// can tell WHY the backup voice was used and what to fix.
export async function describeVoiceError(error: unknown): Promise<string> {
  if (error instanceof FunctionsHttpError) {
    // The function answered, but with an error status. context is the HTTP response.
    const response = error.context as Response;
    let detail = '';
    try {
      detail = (await response.json())?.error ?? '';
    } catch {}
    switch (response.status) {
      case 404:
        return 'Function not found. Deploy it in Supabase with the exact name "tough-love-voice".';
      case 401:
      case 403:
        return 'Supabase rejected the login token. Log out and back in, and keep "Verify JWT" on.';
      case 500:
        return detail.includes('not configured')
          ? 'The ELEVENLABS_API_KEY secret is missing in Supabase (Edge Functions > Secrets).'
          : `Server error: ${detail || response.status}. Check the function's Logs in Supabase.`;
      case 502:
        return "ElevenLabs refused the request (wrong key, missing Text to Speech permission, or out of credits). The function's Logs in Supabase show the exact reason.";
      default:
        return `Server answered ${response.status}${detail ? `: ${detail}` : ''}.`;
    }
  }
  if (error instanceof FunctionsRelayError) return 'Supabase could not reach the function. Is it deployed?';
  if (error instanceof FunctionsFetchError) return 'Could not reach Supabase. Check your internet connection.';
  return error instanceof Error ? error.message : String(error);
}
