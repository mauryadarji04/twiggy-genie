"use client";
import { useCallback, useEffect, useState } from "react";
import { useRef } from "react";
import { speak, toWav } from "./voice";
import { api, sse } from "./api";
import Auth, { CITIES, ProfileFields, profileFrom } from "./Auth";

const rs = (p = 0) => `₹${(p / 100).toFixed(2)}`;
type Item = { kind: "me" | "genie"; text: string } | { kind: "tool"; name: string; input: any; status: string; result?: any };

export default function Home() {
  const [token, setToken] = useState("");
  const [log, setLog] = useState<Item[]>([]), [text, setText] = useState(""), [busy, setBusy] = useState(false);
  const [cart, setCart] = useState<any>({ lines: [] }), [orders, setOrders] = useState<any[]>([]), [me, setMe] = useState<any>();
  const [sessionId, setSession] = useState(() => globalThis.crypto?.randomUUID?.() ?? String(Date.now())), [canConfirm, setConfirm] = useState(false), [error, setError] = useState("");
  const [chats, setChats] = useState<any[]>([]), [recording, setRecording] = useState(false), [language, setLanguage] = useState("hi-IN,en-IN");
  const recorder = useRef<MediaRecorder | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [log, canConfirm]);

  const sign = (t: string) => { sessionStorage.setItem("token", t); setToken(t); if (!t) { setLog([]); setMe(undefined); } };
  useEffect(() => { setToken(sessionStorage.getItem("token") ?? ""); }, []);
  const fail = (e: any) => { if (e.status === 401) sign(""); else setError(e.message); };
  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const [c, o, m] = await Promise.all([api("/cart", token), api("/orders", token), api("/me", token)]);
      setChats(await api("/conversations", token));
      setCart(c); setOrders(o); setMe(m);
    } catch (e) { fail(e); }
  }, [token]);
  useEffect(() => { void refresh(); }, [refresh]);

  // Order status pushed by the server; reconnects if the stream drops.
  useEffect(() => {
    if (!token) return;
    const stop = new AbortController();
    (async () => {
      while (!stop.signal.aborted) {
        await sse("/events", { headers: { authorization: `Bearer ${token}` }, signal: stop.signal }, (_e, d) => {
          setLog(l => [...l, { kind: "genie", text: `Order …${d.orderId.slice(-6)} is now ${d.status.replaceAll("_", " ").toLowerCase()}.` }]);
          void refresh();
        }).catch(() => {});
        await new Promise(r => setTimeout(r, 3000));
      }
    })();
    return () => stop.abort();
  }, [token, refresh]);

  async function send(message: string, spoken = false) {
    let reply = "", preview: any;
    if (!message.trim() || busy) return;
    setBusy(true); setText(""); setError(""); setConfirm(false);
    setLog(l => [...l, { kind: "me", text: message }, { kind: "genie", text: "" }]);
    try {
      await sse("/chat", { method: "POST", body: JSON.stringify({ message, sessionId }),
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` } }, (event, d) => {
        if (event === "message.delta") reply += d.text;
        if (event === "order.preview") preview = d.preview;
        if (event === "message.delta") setLog(l => {
          const last = l.at(-1);
          return last?.kind === "genie" ? [...l.slice(0, -1), { ...last, text: last.text + d.text }] : [...l, { kind: "genie", text: d.text }];
        });
        if (event === "tool.started") setLog(l => [...l, { kind: "tool", name: d.name, input: d.input, status: "running" }]);
        if (event === "tool.completed") setLog(l => {
          const i = l.findLastIndex(x => x.kind === "tool" && x.name === d.name && x.status === "running");
          return l.map((x, j) => (j === i ? { ...x, status: d.status, result: d.result } as Item : x));
        });
        if (event === "order.preview") setConfirm(true);
        if (event === "cart.updated" || event === "order.placed") void refresh();
        if (event === "error") setError(d.message);
      });
    } catch (e: any) { setError(e.message); }
    setBusy(false);
    void refresh();
    // Speak only to voice users, and keep previews short to save credits.
    if (spoken) void speak(preview ? `${preview.restaurantName}. Total ₹${(preview.totalPaise / 100).toFixed(2)}. Order karne ke liye haan boliye.` : reply, token);
  }
  async function openChat(id: string) {
    try {
      const rows = await api(`/conversations/${id}`, token);
      setSession(id); setConfirm(false); setError("");
      setLog(rows.map((m: any) => ({ kind: m.role === "user" ? "me" : "genie", text: m.content })));
    } catch (e) { fail(e); }
  }
  async function reorder(order: any) {
    if (!order.items?.length) return;
    setError(""); setConfirm(false);
    try {
      await api("/cart", token, "DELETE");
      for (const item of order.items) {
        await api("/cart/items", token, "POST", { dishId: item.dishId, quantity: item.quantity });
      }
      setLog(l => [...l, { kind: "genie", text: `Added available items from order …${order.id.slice(-6)} to your cart. Review your cart and click Preview order when ready.` }]);
    } catch (e) { fail(e); }
    await refresh();
  }
  const change = async (path: string, method: string, body?: unknown) => {
    setError(""); setConfirm(false);
    try { await api(path, token, method, body); } catch (e) { fail(e); }
    await refresh();
  };
  async function voice() {
    if (recorder.current?.state === "recording") return recorder.current.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream), parts: Blob[] = [];
      recorder.current = r;
      r.ondataavailable = e => parts.push(e.data);
      r.onstop = async () => {
        setRecording(false); stream.getTracks().forEach(t => t.stop());
        try {
          const res = await fetch(`/api/voice/stt?language=${language}`, { method: "POST", body: await toWav(new Blob(parts)),
            headers: { "content-type": "audio/wav", authorization: `Bearer ${token}` } });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error);
          if (data.text) await send(data.text, true); else setError("I didn’t catch that. Try again.");
        } catch (e: any) { setError(e.message); }
      };
      r.start(); setRecording(true);
      setTimeout(() => r.state === "recording" && r.stop(), 15000);
    } catch { setError("Allow microphone access to use voice."); }
  }

  if (!token) return <Auth done={sign} />;
  const address = [...(me?.addresses ?? [])].sort((a: any, b: any) => b.createdAt.localeCompare(a.createdAt))[0];
  return <>
    <header><h1>Twiggy Genie</h1><span>{me && `${me.profile.city}, ${address?.line}`}</span><button onClick={() => sign("")}>Log out</button></header>
    <main className="grid">
      <aside>
        <button onClick={() => { setSession(crypto.randomUUID()); setLog([]); setConfirm(false); setError(""); }} disabled={busy}>New conversation</button>
        {chats.map(c => <button key={c.id} disabled={busy} onClick={() => openChat(c.id)}>{c.title}</button>)}
        <h2>Your orders</h2>
        {!orders.length && <p>No orders yet.</p>}
        {orders.map(o => <details key={o.id}>
          <summary>{o.restaurant.name}: {o.status.replaceAll("_", " ").toLowerCase()}</summary>
          <p>Order {o.id}<br />{rs(o.totalPaise)}{o.etaAt && o.status !== "CANCELLED" && `, due ${new Date(o.etaAt).toLocaleTimeString()}`}</p>
          <ol>{o.events.map((e: any) => <li key={e.id}>{e.status.replaceAll("_", " ").toLowerCase()} at {new Date(e.at).toLocaleTimeString()}</li>)}</ol>
          <div className="row">
            <button disabled={busy} onClick={() => void reorder(o)}>Reorder</button>
            {["PLACED","ACCEPTED"].includes(o.status) && <button onClick={() => confirm("Cancel this order?") && change(`/orders/${o.id}/cancel`, "POST")}>Cancel order</button>}
          </div>
        </details>)}
        {me && <details><summary>Saved preferences</summary>
          <form className="auth" onSubmit={async e => {
            e.preventDefault();
            const profile = profileFrom(new FormData(e.currentTarget)), city = String(profile.city);
            if (city !== me.profile.city) {
              const line = prompt(`Delivery address in ${city}`);
              if (!line || line.length < 3) return;
              const [lat, lng] = CITIES[city]!;
              await change("/me/addresses", "POST", { line, lat, lng });
            }
            await change("/me", "PUT", { profile });
          }}>
            <ProfileFields key={JSON.stringify(me.profile)} p={me.profile} /><button>Save preferences</button>
          </form></details>}
      </aside>
      <section className="chat">
        <div className="log" ref={logRef} aria-live="polite">
          {!log.length && <p>Try “spicy vegetarian food under ₹300”.</p>}
          {log.map((m, i) => m.kind === "tool"
            ? <details key={i}><summary>{m.name}: {m.status}</summary><pre>{JSON.stringify({ input: m.input, result: m.result }, null, 1)}</pre></details>
            : m.text && <div key={i} className={`msg ${m.kind === "me" ? "me" : ""}`}>{m.text}</div>)}
          {(() => {
            const found: any = log.findLast(x => x.kind === "tool" && x.status === "ok" && ["search_restaurants","get_menu"].includes(x.name));
            const dishes = found?.result?.dishes?.map((d: any) => ({ ...d, restaurantName: found.result.name }))
              ?? found?.result?.restaurants?.flatMap((r: any) => r.dishes.map((d: any) => ({ ...d, restaurantName: r.name })))
              ?? [];
            return dishes.slice(0, 6).map((d: any) => <div className="row" key={d.id}><span>{d.name}{d.restaurantName ? ` (${d.restaurantName})` : ""}, {rs(d.pricePaise)}, {d.etaMinutes} min</span>
              <button disabled={busy} onClick={() => change("/cart/items", "POST", { dishId: d.id })}>Add</button></div>);
          })()}
          {canConfirm && <div className="row"><button className="go" disabled={busy} onClick={() => void send("yes")}>Yes, place the order</button><button disabled={busy} onClick={() => { setConfirm(false); void send("no"); }}>Not now</button></div>}
        </div>
        <p className="warn" role="alert">{error}</p>
        <form className="send" onSubmit={e => { e.preventDefault(); void send(text); }}>
          <input value={text} onChange={e => setText(e.target.value)} aria-label="Message" placeholder="What would you like to eat?" />
          <select aria-label="Voice language" value={language} onChange={e => setLanguage(e.target.value)}>
            <option value="hi-IN,en-IN">Hinglish</option><option value="en-IN">English</option><option value="hi-IN">Hindi</option><option value="gu-IN">Gujarati</option>
          </select>
          <button type="button" onClick={voice} disabled={busy}>{recording ? "Stop" : "Speak"}</button>
          <button className="go" disabled={busy}>Send</button>
        </form>
      </section>
      <aside className="bill">
        <h2>{cart.restaurantName ?? "Your cart"}</h2>
        {!cart.lines.length ? <p>Ask Genie for a dish to start.</p> : <>
          {cart.lines.map((l: any) => <div key={l.dishId}>
            <div className="row"><span>{l.name}</span><span>{rs(l.linePaise)}</span></div>
            <div className="row"><span>{rs(l.pricePaise)} each</span><span>
              <button aria-label="One fewer" disabled={busy} onClick={() => change(`/cart/items/${l.dishId}`, "PATCH", { quantity: l.quantity - 1 })}>−</button> {l.quantity}{" "}
              <button aria-label="One more" disabled={busy || l.quantity >= 20} onClick={() => change(`/cart/items/${l.dishId}`, "PATCH", { quantity: l.quantity + 1 })}>+</button>{" "}
              <button disabled={busy} onClick={() => change(`/cart/items/${l.dishId}`, "DELETE")}>Remove</button></span></div>
          </div>)}
          <div className="row"><span>Subtotal</span><span>{rs(cart.subtotalPaise)}</span></div>
          <div className="row"><span>Delivery</span><span>{rs(cart.deliveryFeePaise)}</span></div>
          <div className="row total"><span>Total</span><span>{rs(cart.totalPaise)}</span></div>
          {[...(cart.problems ?? []), ...(cart.warnings ?? []), ...(cart.overBudget ? ["Over your default budget"] : [])].map(w => <p className="warn" key={w}>{w}</p>)}
          <button className="go" disabled={busy} onClick={() => send("Show me the order preview")}>Preview order</button>
        </>}
      </aside>
    </main>
  </>;
}
