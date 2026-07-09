"use client";

import { useEffect, useRef, useState } from "react";
import type { AnthropicMessage } from "@/lib/anthropic";

type PendingAction =
  | { id: string; type: "email"; to: string; subject: string; body: string }
  | { id: string; type: "crea"; mode: "image" | "video"; prompt: string }
  | { id: string; type: "publish"; channel_id?: string; text: string; media_url?: string };

type LogItem =
  | { kind: "bubble"; id: string; role: "user" | "jarvis"; text: string; notesUsed?: string[] }
  | { kind: "action"; id: string; action: PendingAction };

export default function Home() {
  const [log, setLog] = useState<LogItem[]>([]);
  const [status, setStatus] = useState("● initialisation…");
  const [listening, setListening] = useState(false);
  const [inputValue, setInputValue] = useState("");

  const historyRef = useRef<AnthropicMessage[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const pulseRafRef = useRef<number | null>(null);
  const reactorRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const logEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [log]);

  useEffect(() => {
    (async () => {
      try {
        const meta = await fetch("/api/meta").then((r) => r.json());
        addBubble("jarvis", `Bonsoir monsieur. ${meta.notes_count} notes indexées, prêt pour Substance Running.`);
        setStatus("● prêt (cliquer le micro ou écrire pour commencer)");
      } catch {
        setStatus("● serveur injoignable");
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    })();
  }, []);

  function addBubble(role: "user" | "jarvis", text: string, notesUsed?: string[]) {
    setLog((l) => [...l, { kind: "bubble", id: crypto.randomUUID(), role, text, notesUsed }]);
  }

  function addAction(action: PendingAction) {
    setLog((l) => [...l, { kind: "action", id: action.id, action }]);
  }

  function unlockAudio() {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtxRef.current = new Ctx();
    }
  }

  async function speak(text: string) {
    if (!text) return;
    unlockAudio();
    setStatus("● parle…");
    try {
      const res = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok || !audioCtxRef.current) {
        const errBody = await res.json().catch(() => null);
        setStatus(errBody?.error ? `● voix indisponible : ${errBody.error.slice(0, 80)}` : "● voix indisponible");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);

      const source = audioCtxRef.current.createMediaElementSource(audio);
      const analyser = audioCtxRef.current.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      analyser.connect(audioCtxRef.current.destination);
      analyserRef.current = analyser;

      audio.addEventListener("ended", () => {
        if (pulseRafRef.current) cancelAnimationFrame(pulseRafRef.current);
        reactorRef.current?.style.setProperty("--pulse", "0");
        setStatus("● prêt");
      });

      audio.play();
      pulse();
    } catch {
      setStatus("● prêt");
    }
  }

  function pulse() {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.frequencyBinCount);
    analyser.getByteFrequencyData(data);
    const avg = data.reduce((a, b) => a + b, 0) / data.length / 255;
    reactorRef.current?.style.setProperty("--pulse", avg.toFixed(3));
    pulseRafRef.current = requestAnimationFrame(pulse);
  }

  async function sendMessage(text: string) {
    if (!text.trim()) return;
    addBubble("user", text);
    setStatus("● réflexion…");
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history: historyRef.current }),
      }).then((r) => r.json());

      if (res.error) {
        addBubble("jarvis", `Erreur : ${res.error}`);
        setStatus("● erreur");
        return;
      }

      historyRef.current = res.history ?? historyRef.current;
      addBubble("jarvis", res.answer, res.notes_used);
      if (res.pending_action) addAction(res.pending_action as PendingAction);
      speak(res.answer);
    } catch (e) {
      addBubble("jarvis", `Erreur réseau : ${(e as Error).message}`);
      setStatus("● erreur");
    }
  }

  function setupRecognition(): SpeechRecognition | null {
    const SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setStatus("● micro indisponible (utiliser Chrome)");
      return null;
    }
    const rec = new SpeechRecognitionCtor();
    rec.lang = "fr-FR";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => { setListening(true); setStatus("● écoute…"); };
    rec.onend = () => setListening(false);
    rec.onerror = () => { setListening(false); setStatus("● prêt"); };
    rec.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results[0][0].transcript;
      sendMessage(transcript);
    };
    return rec;
  }

  function handleMicClick() {
    unlockAudio();
    if (!recognitionRef.current) recognitionRef.current = setupRecognition();
    const rec = recognitionRef.current;
    if (!rec) return;
    if (listening) { rec.stop(); return; }
    rec.start();
  }

  function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    unlockAudio();
    const text = inputValue;
    setInputValue("");
    sendMessage(text);
  }

  return (
    <div className="hud">
      <div className="reactor-wrap">
        <div id="reactor" className="reactor" ref={reactorRef}>
          <div className="reactor-core" />
          <div className="reactor-ring ring-1" />
          <div className="reactor-ring ring-2" />
          <div className="reactor-ring ring-3" />
        </div>
        <div className="status-line">{status}</div>
      </div>

      <div className="panel">
        <div className="log">
          {log.map((item) =>
            item.kind === "bubble" ? (
              <div key={item.id} className={`bubble ${item.role}`}>
                {item.text}
                {item.notesUsed && item.notesUsed.length > 0 && (
                  <div className="notes-used">Sources : {item.notesUsed.join(", ")}</div>
                )}
              </div>
            ) : (
              <ActionCard key={item.id} action={item.action} onSpeak={speak} />
            ),
          )}
          <div ref={logEndRef} />
        </div>

        <form className="text-form" onSubmit={handleTextSubmit}>
          <input
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Écrire à Jarvis… (ou utiliser le micro)"
            autoComplete="off"
          />
          <button type="submit">Envoyer</button>
        </form>

        <button
          className={`mic-btn${listening ? " listening" : ""}`}
          onClick={handleMicClick}
          title="Cliquer pour parler"
          type="button"
        >
          🎙
        </button>
      </div>
    </div>
  );
}

function escapeText(str: string | undefined) {
  return str ?? "";
}

interface Channel {
  id: string;
  name: string;
  service: string;
  displayName: string;
}

function ActionCard({ action, onSpeak }: { action: PendingAction; onSpeak: (text: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [resultText, setResultText] = useState("");
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selectedChannel, setSelectedChannel] = useState(action.type === "publish" ? action.channel_id ?? "" : "");

  useEffect(() => {
    if (action.type !== "publish") return;
    fetch("/api/publish?action=list_channels")
      .then((r) => r.json())
      .then((data) => {
        const all: Channel[] = Object.values(data.channels_by_org ?? {}).flat() as Channel[];
        setChannels(all);
        if (!selectedChannel && all[0]) setSelectedChannel(all[0].id);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action.type]);

  async function confirmEmail(a: Extract<PendingAction, { type: "email" }>) {
    setBusy(true);
    const res = await fetch("/api/email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ to: a.to, subject: a.subject, body: a.body }),
    }).then((r) => r.json());
    setResultText(res.message ?? res.error ?? "");
    setDone(true);
    onSpeak(res.message ?? res.error ?? "");
  }

  async function confirmCrea(a: Extract<PendingAction, { type: "crea" }>) {
    setBusy(true);
    const gen = await fetch("/api/crea/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: a.mode, prompt: a.prompt }),
    }).then((r) => r.json());

    if (gen.status === "error") {
      setResultText(gen.message);
      setDone(true);
      return;
    }

    const requestId = gen.request_id;
    const poll = async (): Promise<void> => {
      const s = await fetch(`/api/crea/status?id=${requestId}`).then((r) => r.json());
      if (s.status === "error") {
        setResultText(s.message);
        setDone(true);
        return;
      }
      if (s.done) {
        if (s.media_url) setMediaUrl(s.media_url);
        else setResultText(`Statut final : ${s.status}`);
        setDone(true);
        return;
      }
      setTimeout(poll, 2000);
    };
    poll();
  }

  async function confirmPublish(a: Extract<PendingAction, { type: "publish" }>) {
    setBusy(true);
    const res = await fetch("/api/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel_id: selectedChannel, text: a.text, media_url: a.media_url }),
    }).then((r) => r.json());
    setResultText(res.message ?? (res.status === "queued" ? "Post ajouté à la queue Buffer." : JSON.stringify(res)));
    setDone(true);
    onSpeak(res.message ?? "Post ajouté à la queue Buffer.");
  }

  if (action.type === "email") {
    return (
      <div className="action-card">
        <h4>BROUILLON EMAIL — en attente de confirmation</h4>
        <pre>{`À : ${escapeText(action.to)}\nSujet : ${escapeText(action.subject)}\n\n${escapeText(action.body)}`}</pre>
        {!done && (
          <button disabled={busy} onClick={() => confirmEmail(action)}>
            {busy ? "Envoi…" : "Confirmer l'envoi"}
          </button>
        )}
        {resultText && <div className="result">{resultText}</div>}
      </div>
    );
  }

  if (action.type === "crea") {
    return (
      <div className="action-card">
        <h4>CRÉA HIGGSFIELD ({action.mode}) — en attente de confirmation</h4>
        <pre>{escapeText(action.prompt)}</pre>
        {!done && (
          <button disabled={busy} onClick={() => confirmCrea(action)}>
            {busy ? "Génération en cours…" : "Lancer la génération"}
          </button>
        )}
        {mediaUrl &&
          (action.mode === "video" ? (
            <video src={mediaUrl} controls />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={mediaUrl} alt="créa générée" />
          ))}
        {resultText && <div className="result">{resultText}</div>}
      </div>
    );
  }

  return (
    <div className="action-card">
      <h4>POST BUFFER — en attente de confirmation</h4>
      <pre>{escapeText(action.text)}</pre>
      {!done && (
        <select value={selectedChannel} onChange={(e) => setSelectedChannel(e.target.value)}>
          {channels.length === 0 && <option value="">Chargement des channels…</option>}
          {channels.map((c) => (
            <option key={c.id} value={c.id}>
              {c.displayName || c.name} ({c.service})
            </option>
          ))}
        </select>
      )}
      {!done && (
        <button disabled={busy || !selectedChannel} onClick={() => confirmPublish(action)}>
          {busy ? "Publication…" : "Confirmer la publication"}
        </button>
      )}
      {resultText && <div className="result">{resultText}</div>}
    </div>
  );
}
