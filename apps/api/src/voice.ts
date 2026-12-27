import { createHash } from "node:crypto";
import express, { Router } from "express";
import { z } from "zod";
import { requireAuth } from "./auth";

// Gnani key stays on the server. Docs: docs.gnani.ai/api/STT/speech-to-text and /api/TTS/tts-inference
async function gnani(path: string, init: { headers?: Record<string, string>; body: any }) {
  const key = process.env.GNANI_API_KEY;
  const r = key ? await fetch(`https://api.vachana.ai${path}`, { method: "POST", signal: AbortSignal.timeout(30000),
    headers: { ...init.headers, "X-API-Key-ID": key }, body: init.body }) : null;
  if (!r?.ok) {
    // Log only the numeric status code, never user-controlled data (CWE-117).
    const status = r?.status != null ? Number(r.status) : "GNANI_API_KEY is not set";
    console.error("Gnani", status);
    throw Object.assign(new Error("Voice is unavailable right now. Please type instead."), { status: 503, expose: true });
  }
  return r;
}
export const voice = Router();
const cache = new Map<string, Buffer>(); // repeated phrases cost no credits

voice.post("/voice/stt", requireAuth, express.raw({ type: "audio/wav", limit: "1mb" }), async (req, res) => {
  const language = z.enum(["hi-IN,en-IN","en-IN","hi-IN","gu-IN"]).default("hi-IN,en-IN").parse(req.query.language);
  const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!buf.length) { res.status(400).json({ error: "Empty or invalid audio body (expected audio/wav)" }); return; }
  const form = new FormData();
  form.append("audio_file", new Blob([new Uint8Array(buf)], { type: "audio/wav" }), "speech.wav");
  form.append("model", "prisma-v3.0");
  form.append("language_code", language);
  form.append("format", "transcribe"); // spoken numbers become digits
  const body: any = await (await gnani("/stt/v3", { body: form })).json();
  res.json({ text: body.transcript ?? "" });
});

voice.post("/voice/tts", requireAuth, async (req, res) => {
  const text = z.string().min(1).max(400).parse(req.body?.text);
  const voiceName = process.env.GNANI_TTS_VOICE || "Poorvi";
  const key = createHash("sha256").update(`${voiceName}:hi-en:${text}`).digest("hex");
  let audio = cache.get(key);
  if (!audio) {
    const r = await gnani("/api/v1/tts/inference", { headers: { "content-type": "application/json" },
      body: JSON.stringify({ text, model: "timbre-v2.5", voice: voiceName, language: "hi-en",
        audio_config: { container: "mp3", sample_rate: 22050, bitrate: "64k" } }) });
    audio = Buffer.from(await r.arrayBuffer());
    if (cache.size >= 100) cache.delete(cache.keys().next().value!);
    cache.set(key, audio);
  }
  res.type("audio/mpeg").send(audio);
});
