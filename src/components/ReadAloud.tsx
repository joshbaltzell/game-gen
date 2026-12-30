"use client";

import { useEffect, useState } from "react";

/** Reads the story with the browser's own voice. Free, and good for players who can't read yet. */
export function ReadAloud({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const toggle = () => {
    window.speechSynthesis.cancel();
    if (speaking) {
      setSpeaking(false);
      return;
    }
    const speech = new SpeechSynthesisUtterance(text);
    speech.rate = 0.95;
    speech.pitch = 1.1;
    speech.onend = speech.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(speech);
    setSpeaking(true);
  };
  return (
    <button type="button" className="link" onClick={toggle}>
      {speaking ? "Stop reading" : "Read it to me"}
    </button>
  );
}
