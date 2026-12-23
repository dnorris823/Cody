// Voice typing for the chat box (issue 184).
//
// The browser's Web Speech API turns speech into words at no cost. Chrome on
// Android sends the audio to Google and Safari on iPhone to Apple, the same
// services the keyboard's microphone key uses. Cody never sees the audio. The
// words land in the text box, and the person reads them before sending.

import { useEffect, useRef, useState } from "react";

// TypeScript's DOM library does not describe the API, so these cover the parts
// Cody uses.
export interface Alternative {
  transcript: string;
}
export interface Result {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: Alternative;
}
export interface ResultEvent {
  readonly results: { readonly length: number; [index: number]: Result };
}
export interface ErrorEvent {
  readonly error: string;
}
export interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: ResultEvent) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
export type RecognitionClass = new () => Recognition;

export function recognitionClass(): RecognitionClass | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionClass;
    webkitSpeechRecognition?: RecognitionClass;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** The words heard so far, final and still changing, as one string. */
export function transcriptOf(results: ResultEvent["results"]): string {
  let text = "";
  for (let i = 0; i < results.length; i++) text += results[i]?.[0]?.transcript ?? "";
  return text.replace(/\s+/g, " ").trim();
}

/** What the text box holds while the person speaks: what was there, then the new words. */
export function joinSpoken(before: string, spoken: string): string {
  if (!spoken) return before;
  if (!before) return spoken;
  return /\s$/.test(before) ? before + spoken : `${before} ${spoken}`;
}

/** A plain sentence for each error the API names. Null for ones to ignore. */
export function dictationError(code: string): string | null {
  switch (code) {
    case "aborted":
    case "no-speech":
      return null;
    case "not-allowed":
    case "service-not-allowed":
      return "Cody can't use the microphone. Allow it in your browser's settings for this site.";
    case "audio-capture":
      return "No microphone was found.";
    case "network":
      return "Voice typing needs an internet connection.";
    case "language-not-supported":
      return "Voice typing doesn't support this language here.";
    default:
      return "Voice typing stopped. Try again.";
  }
}

/**
 * Speak into the text box. `onText` gets the whole box each time the words
 * change. `supported` is false where the browser has no speech recognition.
 */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = useRef<Recognition | null>(null);
  const report = useRef(onText);
  report.current = onText;
  const supported = recognitionClass() !== null;

  // Closing the panel mid-sentence stops the microphone.
  useEffect(() => () => current.current?.abort(), []);

  function start(before: string) {
    const Class = recognitionClass();
    if (!Class || current.current) return;
    const rec = new Class();
    rec.lang = navigator.language || "en-US";
    rec.continuous = false;
    rec.interimResults = true;
    rec.onresult = (e) => report.current(joinSpoken(before, transcriptOf(e.results)));
    rec.onerror = (e) => setError(dictationError(e.error));
    rec.onend = () => {
      if (current.current === rec) current.current = null;
      setListening(false);
    };
    setError(null);
    try {
      rec.start();
    } catch {
      setError(dictationError("unknown"));
      return;
    }
    current.current = rec;
    setListening(true);
  }

  function stop() {
    current.current?.stop();
  }

  return { supported, listening, error, start, stop, clearError: () => setError(null) };
}
