// Supabase Edge Function: turns the tough-love text into speech with ElevenLabs.
//
// Why a server function? The ElevenLabs API key costs money if someone steals
// it. Anything inside the app can be pulled out by anyone who downloads it,
// so the key lives ONLY here, as a Supabase secret (ELEVENLABS_API_KEY).
// The app sends text, this function adds the key, and sends audio back.
//
// Who can call it: Supabase checks the caller's login token (JWT) before this
// code even runs ("Verify JWT" must stay ON), so only logged-in users of our
// app get through. Text length is capped so nobody can burn through credits
// with huge requests.
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';

const API_KEY = Deno.env.get('ELEVENLABS_API_KEY');
// Default voice: "Brian", a deep, confident American male voice from
// ElevenLabs' free premade voices. Set the ELEVENLABS_VOICE_ID secret to use
// a different voice without changing code.
const VOICE_ID = Deno.env.get('ELEVENLABS_VOICE_ID') ?? 'nPczCjzI2devNBz1zQrb';
const MAX_TEXT_LENGTH = 500;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  if (!API_KEY) return json({ error: 'Voice is not configured on the server.' }, 500);

  // Validate input: never trust what the client sends.
  let text: unknown;
  try {
    ({ text } = await req.json());
  } catch {
    return json({ error: 'Body must be JSON like {"text": "..."}.' }, 400);
  }
  if (typeof text !== 'string' || text.trim().length === 0 || text.length > MAX_TEXT_LENGTH) {
    return json({ error: `text must be 1 to ${MAX_TEXT_LENGTH} characters.` }, 400);
  }

  let response: Response;
  try {
    response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}?output_format=mp3_44100_64`,
      {
        method: 'POST',
        headers: { 'xi-api-key': API_KEY, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify({
          text: text.trim(),
          model_id: 'eleven_multilingual_v2', // ElevenLabs' most natural-sounding standard model
          voice_settings: {
            stability: 0.4, // a bit lower = more expressive, less monotone
            similarity_boost: 0.8,
            style: 0.35, // adds attitude
            use_speaker_boost: true,
          },
        }),
      },
    );
  } catch (e) {
    console.error('Could not reach ElevenLabs', e);
    return json({ error: 'The voice service is unreachable.' }, 502);
  }

  if (!response.ok) {
    // Log the details for us (Supabase > Edge Functions > Logs), but don't
    // send ElevenLabs' raw error back to the app.
    console.error('ElevenLabs error', response.status, await response.text());
    return json({ error: 'The voice service failed.' }, 502);
  }

  // Send the MP3 back as base64 text inside JSON (simple for the app to save).
  const audio = encodeBase64(new Uint8Array(await response.arrayBuffer()));
  return json({ audio });
});
