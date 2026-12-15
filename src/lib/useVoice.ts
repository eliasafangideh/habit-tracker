// A reusable "hook" that speaks a message out loud: the AI voice (ElevenLabs,
// through our Supabase function) first, and the phone's built-in voice as a backup.
//
// New concept: a custom hook. In React, functions whose names start with
// "use" can hold state and clean-up logic for a screen. Writing it once here
// and calling useVoice() from two screens is like putting shared code in a
// C# helper class instead of copy-pasting it.
import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { describeVoiceError, fetchAiVoice } from './aiVoice';
import { pickToughLoveVoice } from './toughLove';

// Your mute choice is saved on the phone, so if you mute in the gym or the
// library it stays muted next time too, until you tap it again.
const MUTED_KEY = 'voiceMuted.v1';

export function useVoice() {
  // useRef keeps a value between redraws without causing a redraw itself
  // (like a private field in a C# class).
  const player = useRef<AudioPlayer | null>(null); // the AI recording, once downloaded
  const lastText = useRef<string | null>(null);
  const phoneVoice = useRef<{ id: string | undefined } | null>(null); // picked once, then reused
  const mounted = useRef(true);
  // Why the AI voice wasn't used (the screen shows it small), or null.
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false); // same value, readable inside callbacks right away
  // Reading the saved choice takes a moment; say() waits for it so it never
  // starts talking when you had muted last time.
  const mutedLoaded = useRef<Promise<void> | null>(null);
  mutedLoaded.current ??= AsyncStorage.getItem(MUTED_KEY)
    .then((value) => {
      mutedRef.current = value === 'true';
      setMuted(mutedRef.current);
    })
    .catch(() => {});

  // When the screen closes: stop talking and free the audio player.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      Speech.stop();
      player.current?.remove();
      player.current = null;
    };
  }, []);

  const speakWithPhone = useCallback(async (text: string) => {
    phoneVoice.current ??= { id: pickToughLoveVoice(await Speech.getAvailableVoicesAsync().catch(() => [])) };
    Speech.stop();
    // Slightly lower pitch sounds more commanding; much lower blurs the words.
    Speech.speak(text, { voice: phoneVoice.current.id, rate: 0.95, pitch: 0.92 });
  }, []);

  // Speak a new message (unless muted).
  const say = useCallback(
    async (text: string) => {
      lastText.current = text;
      await mutedLoaded.current;
      // Muted: don't even ask for the AI voice. That also saves ElevenLabs credits.
      if (mutedRef.current) return;
      // iPhones mute app sounds when the silent switch is on. These screens are
      // meant to be heard, so play anyway (volume buttons still work).
      await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      try {
        const uri = await fetchAiVoice(text);
        if (!mounted.current) return; // screen closed while we waited
        player.current?.remove();
        player.current = createAudioPlayer(uri);
        if (!mutedRef.current) player.current.play(); // you might have muted while it loaded
      } catch (e) {
        console.warn('[voice] AI voice unavailable, using the phone voice:', e);
        const reason = await describeVoiceError(e);
        if (!mounted.current) return;
        setVoiceNote(`AI voice unavailable, using the phone's voice. ${reason}`);
        if (!mutedRef.current) await speakWithPhone(text);
      }
    },
    [speakWithPhone]
  );

  const saveMuted = useCallback((value: boolean) => {
    mutedRef.current = value;
    setMuted(value);
    AsyncStorage.setItem(MUTED_KEY, String(value)).catch(() => {});
  }, []);

  // "Play again": replays the AI recording for free (no new request), or the
  // phone voice. Tapping it while muted means you want to hear it, so it unmutes.
  const replay = useCallback(() => {
    if (mutedRef.current) saveMuted(false);
    if (player.current) {
      player.current.seekTo(0);
      player.current.play();
    } else if (lastText.current) {
      say(lastText.current); // never fetched (you were muted): get the AI voice now
    }
  }, [say, saveMuted]);

  // Mute button: stops the voice immediately (you can keep reading the text).
  const toggleMute = useCallback(() => {
    if (!mutedRef.current) {
      saveMuted(true);
      player.current?.pause();
      Speech.stop();
    } else {
      saveMuted(false);
      replay();
    }
  }, [replay, saveMuted]);

  return { say, replay, voiceNote, muted, toggleMute };
}
