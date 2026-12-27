// Gnani does not accept the browser's WebM, so recordings are converted to 16 kHz mono WAV.
export async function toWav(blob: Blob) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  const samples = (await ctx.decodeAudioData(await blob.arrayBuffer())).getChannelData(0);
  await ctx.close();
  const v = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const tag = (at: number, s: string) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  tag(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); tag(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  tag(36, "data"); v.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return new Blob([v], { type: "audio/wav" });
}
export async function speak(text: string, token: string) {
  const r = await fetch("/api/voice/tts", { method: "POST", body: JSON.stringify({ text: text.replace(/₹(\d+)(\.00)?/g, "$1 rupees").slice(0, 400) }),
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` } });
  if (r.ok) {
    const url = URL.createObjectURL(await r.blob());
    const audio = new Audio(url);
    audio.onended = () => URL.revokeObjectURL(url);
    audio.onerror = () => URL.revokeObjectURL(url);
    await audio.play().catch(() => URL.revokeObjectURL(url));
  }
}
