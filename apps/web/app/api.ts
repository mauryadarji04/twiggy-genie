export async function api(path: string, token: string, method = "GET", body?: unknown) {
  const r = await fetch(`/api${path}`, { method, body: body ? JSON.stringify(body) : undefined,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  const data = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(data?.issues?.[0]?.message ?? data?.error ?? "Request failed"), { status: r.status });
  return data;
}
// SSE over fetch, because EventSource cannot send an Authorization header.
export async function sse(path: string, init: RequestInit, on: (event: string, data: any) => void) {
  const r = await fetch(`/api${path}`, init);
  if (!r.ok || !r.body) throw new Error((await r.json().catch(() => null))?.error ?? "Request failed");
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    const blocks = (buffer + value).split("\n\n");
    buffer = blocks.pop()!;
    for (const b of blocks) {
      const event = b.match(/^event: (.+)$/m)?.[1], data = b.match(/^data: (.+)$/m)?.[1];
      if (event && data) on(event, JSON.parse(data));
    }
  }
}
