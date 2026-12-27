"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MotionConfig, AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  CheckCircle2,
  History,
  LogOut,
  MapPin,
  MessageSquarePlus,
  Mic,
  Package,
  Send,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Square,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { api, sse } from "./api";
import { speak, toWav } from "./voice";
import { CITIES, cityQuickPrompts, cn } from "@/lib/utils";
import type { ChatItem, DishSummary, ToastItem } from "@/lib/types";
import AuthScreen from "@/components/auth-screen";
import { ChatMessage } from "@/components/chat-message";
import { ToolTrace } from "@/components/tool-trace";
import { DishCard } from "@/components/dish-card";
import { CartPanel } from "@/components/cart-panel";
import { OrderCard } from "@/components/order-tracker";
import { PreferencesDialog } from "@/components/preferences-dialog";
import { ThemeToggle } from "@/components/theme-toggle";
import { BlurText } from "@/components/bits/blur-text";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/primitives";

const uid = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function Home() {
  const [token, setToken] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [loadingInit, setLoadingInit] = useState(false);

  const [log, setLog] = useState<ChatItem[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [cart, setCart] = useState<any>({ lines: [] });
  const [orders, setOrders] = useState<any[]>([]);
  const [me, setMe] = useState<any>();
  const [chats, setChats] = useState<any[]>([]);
  const [sessionId, setSession] = useState<string>(() => uid());
  const [canConfirm, setConfirm] = useState(false);
  const [error, setError] = useState("");

  const [sideTab, setSideTab] = useState<"chats" | "orders">("chats");
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [mobileSideOpen, setMobileSideOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [language, setLanguage] = useState("hi-IN,en-IN");
  const [showJumpDown, setShowJumpDown] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const recorder = useRef<MediaRecorder | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);
  const stickBottomRef = useRef(true);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const pushToast = useCallback((title: string, tone: ToastItem["tone"] = "info") => {
    const id = uid();
    setToasts((prev) => [...prev.slice(-2), { id, title, tone }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4200);
  }, []);

  useEffect(() => {
    setToken(sessionStorage.getItem("token") ?? "");
    setHydrated(true);
  }, []);

  const sign = useCallback((t: string) => {
    if (t) sessionStorage.setItem("token", t);
    else sessionStorage.removeItem("token");
    setToken(t);
    if (!t) {
      setLog([]);
      setMe(undefined);
      setCart({ lines: [] });
      setOrders([]);
      setChats([]);
      setConfirm(false);
      setError("");
    }
  }, []);

  const fail = useCallback((e: any) => {
    if (e?.status === 401) sign("");
    else {
      const msg = e?.message ?? "Something went wrong";
      setError(msg);
      pushToast(msg, "error");
    }
  }, [sign, pushToast]);

  const refresh = useCallback(async () => {
    if (!token) return;
    try {
      const [c, o, m, ch] = await Promise.all([
        api("/cart", token),
        api("/orders", token),
        api("/me", token),
        api("/conversations", token),
      ]);
      setCart(c);
      setOrders(o);
      setMe(m);
      setChats(ch);
    } catch (e) {
      fail(e);
    } finally {
      setLoadingInit(false);
    }
  }, [token, fail]);

  useEffect(() => {
    if (!token) return;
    setLoadingInit(true);
    void refresh();
  }, [token, refresh]);

  // Live order status stream
  useEffect(() => {
    if (!token) return;
    const stop = new AbortController();
    (async () => {
      while (!stop.signal.aborted) {
        await sse("/events", { headers: { authorization: `Bearer ${token}` }, signal: stop.signal }, (_e, d) => {
          const niceStatus = String(d.status).replaceAll("_", " ").toLowerCase();
          const msg = `Order …${String(d.orderId).slice(-6)} is now ${niceStatus}.`;
          setLog((l) => [...l, { id: uid(), kind: "genie", text: msg, isSystem: true }]);
          pushToast(msg, "success");
          void refresh();
        }).catch(() => {});
        await new Promise((r) => setTimeout(r, 3000));
      }
    })();
    return () => stop.abort();
  }, [token, refresh, pushToast]);

  // Smart auto-scroll: only auto-scroll if user is near the bottom
  const handleScroll = useCallback(() => {
    const el = logRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    stickBottomRef.current = distance < 120;
    setShowJumpDown(distance >= 180);
  }, []);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = logRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  useEffect(() => {
    if (stickBottomRef.current) {
      scrollToBottom("auto");
    }
  }, [log, canConfirm, scrollToBottom]);

  // Smooth RAF-batched SSE chat streaming
  async function send(message: string, spoken = false) {
    const trimmed = message.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setText("");
    setError("");
    setConfirm(false);
    stickBottomRef.current = true;

    const assistantId = uid();
    let reply = "";
    let preview: any;
    let pendingDelta = "";
    let rafId: number | null = null;

    const flushDelta = () => {
      rafId = null;
      if (!pendingDelta) return;
      const chunk = pendingDelta;
      pendingDelta = "";
      setLog((l) => {
        const idx = l.findLastIndex((x) => x.kind === "genie" && x.id === assistantId);
        if (idx >= 0) {
          const item = l[idx];
          if (item.kind === "genie") {
            const copy = l.slice();
            copy[idx] = { ...item, text: item.text + chunk, streaming: true };
            return copy;
          }
        }
        return [...l, { id: assistantId, kind: "genie", text: chunk, streaming: true }];
      });
    };

    setLog((l) => [
      ...l,
      { id: uid(), kind: "me", text: trimmed },
      { id: assistantId, kind: "genie", text: "", streaming: true },
    ]);

    try {
      await sse(
        "/chat",
        {
          method: "POST",
          body: JSON.stringify({ message: trimmed, sessionId }),
          headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        },
        (event, d) => {
          if (event === "message.delta") {
            reply += d.text;
            pendingDelta += d.text;
            if (rafId == null) rafId = requestAnimationFrame(flushDelta);
          }
          if (event === "order.preview") {
            preview = d.preview;
            setConfirm(true);
          }
          if (event === "tool.started") {
            if (rafId != null) { cancelAnimationFrame(rafId); flushDelta(); }
            setLog((l) => [...l, { id: uid(), kind: "tool", name: d.name, input: d.input, status: "running" }]);
          }
          if (event === "tool.completed") {
            setLog((l) => {
              const i = l.findLastIndex((x) => x.kind === "tool" && x.name === d.name && x.status === "running");
              if (i < 0) return l;
              const copy = l.slice();
              copy[i] = { ...(copy[i] as any), status: d.status, result: d.result };
              return copy;
            });
          }
          if (event === "cart.updated" || event === "order.placed") {
            void refresh();
            if (event === "order.placed") pushToast("Order placed!", "success");
          }
          if (event === "error") {
            setError(d.message);
            pushToast(d.message, "error");
          }
        }
      );
    } catch (e: any) {
      fail(e);
    } finally {
      if (rafId != null) cancelAnimationFrame(rafId);
      flushDelta();
      setLog((l) => l.map((x) => (x.id === assistantId && x.kind === "genie" ? { ...x, streaming: false } : x)));
      setBusy(false);
      void refresh();
      inputRef.current?.focus();
    }

    if (spoken) {
      void speak(
        preview
          ? `${preview.restaurantName}. Total ₹${(preview.totalPaise / 100).toFixed(2)}. Order karne ke liye haan boliye.`
          : reply,
        token
      );
    }
  }

  async function openChat(id: string) {
    try {
      const rows = await api(`/conversations/${id}`, token);
      setSession(id);
      setConfirm(false);
      setError("");
      setMobileSideOpen(false);
      stickBottomRef.current = true;
      setLog(rows.map((m: any) => ({ id: m.id ?? uid(), kind: m.role === "user" ? "me" : "genie", text: m.content })));
    } catch (e) {
      fail(e);
    }
  }

  const startNewChat = () => {
    setSession(uid());
    setLog([]);
    setConfirm(false);
    setError("");
    setMobileSideOpen(false);
    inputRef.current?.focus();
  };

  const change = useCallback(async (path: string, method: string, body?: unknown, successMsg?: string) => {
    setError("");
    setConfirm(false);
    try {
      await api(path, token, method, body);
      if (successMsg) pushToast(successMsg, "success");
    } catch (e) {
      fail(e);
    }
    await refresh();
  }, [token, fail, refresh, pushToast]);

  const reorder = useCallback(async (order: any) => {
    if (!order.items?.length) return;
    setError("");
    setConfirm(false);
    setMobileSideOpen(false);
    try {
      await api("/cart", token, "DELETE");
      for (const item of order.items) {
        await api("/cart/items", token, "POST", { dishId: item.dishId, quantity: item.quantity });
      }
      setLog((l) => [
        ...l,
        {
          id: uid(),
          kind: "genie",
          text: `Re-added items from order …${order.id.slice(-6)}. Review your cart and click Preview order when ready.`,
          isSystem: true,
        },
      ]);
      pushToast("Items added to cart", "success");
    } catch (e) {
      fail(e);
    }
    await refresh();
  }, [token, fail, refresh, pushToast]);

  async function savePreferences(next: { city: string; diet: string; allergens: string[]; budget: number; addressLine?: string }) {
    if (next.city !== me?.profile?.city && next.addressLine) {
      const [lat, lng] = CITIES[next.city]!;
      await api("/me/addresses", token, "POST", { line: next.addressLine, lat, lng });
    }
    await api("/me", token, "PUT", {
      profile: { city: next.city, diet: next.diet, allergens: next.allergens, budget: next.budget },
    });
    pushToast("Preferences saved", "success");
    await refresh();
  }

  async function toggleVoice() {
    if (recorder.current?.state === "recording") {
      recorder.current.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = new MediaRecorder(stream);
      const parts: Blob[] = [];
      recorder.current = r;
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = async () => {
        setRecording(false);
        stream.getTracks().forEach((t) => t.stop());
        try {
          const res = await fetch(`/api/voice/stt?language=${language}`, {
            method: "POST",
            body: await toWav(new Blob(parts)),
            headers: { "content-type": "audio/wav", authorization: `Bearer ${token}` },
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error);
          if (data.text) await send(data.text, true);
          else pushToast("I didn’t catch that. Try again.", "info");
        } catch (e: any) {
          fail(e);
        }
      };
      r.start();
      setRecording(true);
      setTimeout(() => { if (r.state === "recording") r.stop(); }, 15000);
    } catch {
      pushToast("Allow microphone access to use voice.", "error");
    }
  }

  // Extract recommended dishes from the latest successful search/menu tool call
  const recommendedDishes: DishSummary[] = useMemo(() => {
    const found: any = log.findLast(
      (x) => x.kind === "tool" && x.status === "ok" && (x.name === "search_restaurants" || x.name === "get_menu")
    );
    if (!found) return [];
    const list: DishSummary[] =
      found.result?.dishes?.map((d: any) => ({ ...d, restaurantName: found.result.name })) ??
      found.result?.restaurants?.flatMap((r: any) => r.dishes.map((d: any) => ({ ...d, restaurantName: r.name }))) ??
      [];
    return list.slice(0, 6);
  }, [log]);

  const cartItemCount = useMemo(
    () => (cart?.lines ?? []).reduce((s: number, l: any) => s + (l.quantity ?? 0), 0),
    [cart]
  );

  const address = useMemo(
    () => [...(me?.addresses ?? [])].sort((a: any, b: any) => b.createdAt.localeCompare(a.createdAt))[0],
    [me]
  );

  const quickPrompts = useMemo(
    () => cityQuickPrompts(me?.profile?.city, me?.profile?.diet),
    [me?.profile?.city, me?.profile?.diet]
  );

  // Shared sidebar content (used in desktop aside and mobile dialog)
  const sidebarBody = (
    <div className="flex h-full flex-col">
      <div className="p-3.5 space-y-3 border-b border-[var(--border)]">
        <Button variant="brand" className="w-full justify-start" onClick={startNewChat} disabled={busy}>
          <MessageSquarePlus className="h-4 w-4" />
          New conversation
        </Button>

        {/* Segmented Chats / Orders pill */}
        <div className="relative grid grid-cols-2 rounded-xl bg-[var(--muted)] p-1">
          {[
            { id: "chats" as const, label: "Chats", icon: History, count: chats.length },
            { id: "orders" as const, label: "Orders", icon: Package, count: orders.length },
          ].map(({ id, label, icon: Icon, count }) => {
            const active = sideTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSideTab(id)}
                className={cn(
                  "relative z-10 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  active ? "text-[var(--fg)]" : "text-[var(--muted-fg)] hover:text-[var(--fg)]"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="side-tab-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-lg bg-[var(--surface)] shadow-xs"
                  />
                )}
                <Icon className="h-3.5 w-3.5" />
                {label}
                {count > 0 && (
                  <span className="text-[10px] opacity-65">({count})</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="nice-scroll flex-1 p-3 space-y-2">
        {loadingInit ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-4/5" />
          </div>
        ) : sideTab === "chats" ? (
          chats.length ? (
            chats.map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={busy}
                onClick={() => openChat(c.id)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer truncate",
                  c.id === sessionId
                    ? "bg-[var(--leaf)]/12 text-[var(--leaf)] dark:bg-[var(--leaf)]/25 dark:text-[#7ee0bc]"
                    : "text-[var(--fg)] hover:bg-[var(--muted)]"
                )}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0 opacity-60" />
                <span className="truncate">{c.title}</span>
              </button>
            ))
          ) : (
            <p className="px-2 py-6 text-center text-xs text-[var(--muted-fg)]">
              Past conversations will appear here.
            </p>
          )
        ) : orders.length ? (
          orders.map((o) => (
            <OrderCard
              key={o.id}
              order={o}
              busy={busy}
              onReorder={reorder}
              onCancel={(id) => void change(`/orders/${id}/cancel`, "POST", undefined, "Order cancelled")}
            />
          ))
        ) : (
          <p className="px-2 py-6 text-center text-xs text-[var(--muted-fg)]">
            No orders placed yet.
          </p>
        )}
      </div>

      {/* Active Safety Profile Card */}
      {me && (
        <div className="border-t border-[var(--border)] p-3">
          <button
            type="button"
            onClick={() => { setMobileSideOpen(false); setPrefsOpen(true); }}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-3 text-left transition-colors hover:border-[var(--turmeric)]/60 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--fg)]">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Active Guardrails
              </span>
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--muted-fg)]" />
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              <Badge variant="brand" className="capitalize">{me.profile.diet}</Badge>
              <Badge variant="outline">₹{Math.round(me.profile.budgetPaise / 100)}</Badge>
              {me.profile.allergens.map((a: string) => (
                <Badge key={a} variant="danger">No {a}</Badge>
              ))}
            </div>
          </button>
        </div>
      )}
    </div>
  );

  if (!hydrated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)]">
        <div className="h-9 w-9 rounded-xl bg-[var(--leaf)] animate-pulse" />
      </div>
    );
  }

  if (!token) {
    return (
      <MotionConfig reducedMotion="user">
        <AuthScreen onAuth={sign} />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex h-dvh flex-col overflow-hidden bg-[var(--bg)]">
        {/* Sticky App Header */}
        <header className="z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)]/85 px-3 sm:px-4 backdrop-blur-md">
          <div className="flex items-center gap-2 min-w-0">
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileSideOpen(true)}
              aria-label="Open conversations and orders"
            >
              <History className="h-4 w-4" />
            </Button>

            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--leaf)] text-[var(--turmeric)] shadow-xs">
                <UtensilsCrossed className="h-4 w-4" />
              </div>
              <h1 className="truncate font-[family-name:var(--font-fraunces)] text-base sm:text-lg font-semibold tracking-tight">
                Twiggy Genie
              </h1>
            </div>

            {me && (
              <button
                type="button"
                onClick={() => setPrefsOpen(true)}
                className="hidden md:flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1 text-xs text-[var(--muted-fg)] transition-colors hover:border-[var(--turmeric)]/60 hover:text-[var(--fg)] cursor-pointer max-w-[300px]"
              >
                <MapPin className="h-3 w-3 shrink-0 text-[var(--turmeric)]" />
                <span className="truncate font-medium text-[var(--fg)]">{me.profile.city}</span>
                {address?.line && <span className="truncate opacity-80">· {address.line}</span>}
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="relative lg:hidden"
              onClick={() => setMobileCartOpen(true)}
              aria-label="Open live cart"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              {cartItemCount > 0 && (
                <span className="rounded-full bg-[var(--turmeric)] px-1.5 text-[10px] font-bold text-[var(--turmeric-fg)]">
                  {cartItemCount}
                </span>
              )}
            </Button>

            <ThemeToggle />

            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setPrefsOpen(true)}
              aria-label="Preferences"
              title="Preferences & guardrails"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => sign("")}
              className="text-xs text-[var(--muted-fg)] hover:text-[var(--fg)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Log out</span>
            </Button>
          </div>
        </header>

        {/* Main 3-Column App Shell */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[272px_1fr_340px]">
          {/* Left Desktop Sidebar */}
          <aside className="hidden lg:flex min-h-0 flex-col border-r border-[var(--border)] bg-[var(--surface-elevated)]">
            {sidebarBody}
          </aside>

          {/* Center Genie Chat Workspace */}
          <section className="relative flex min-h-0 flex-col chat-grid-bg">
            <div
              ref={logRef}
              onScroll={handleScroll}
              aria-live="polite"
              className="nice-scroll flex-1 px-4 py-5 sm:px-6"
            >
              <div className="mx-auto flex w-full max-w-3xl flex-col gap-3.5">
                {!log.length ? (
                  <div className="flex flex-col items-center justify-center py-10 sm:py-16 text-center">
                    <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--leaf)] text-[var(--turmeric)] shadow-lg">
                      <Sparkles className="h-7 w-7" />
                    </div>
                    <h2 className="font-[family-name:var(--font-fraunces)] text-2xl sm:text-3xl font-semibold tracking-tight">
                      <BlurText text="What are you craving today?" />
                    </h2>
                    <p className="mt-2 max-w-md text-sm text-[var(--muted-fg)]">
                      {me
                        ? `Searching open restaurants in ${me.profile.city} with ${me.profile.diet} rules${me.profile.allergens.length ? ` and blocking ${me.profile.allergens.join(", ")}` : ""}.`
                        : "Ask in English or Hinglish. Genie enforces your diet, allergies, and budget on every step."}
                    </p>

                    <div className="mt-6 flex max-w-xl flex-wrap justify-center gap-2">
                      {quickPrompts.map((qp) => (
                        <button
                          key={qp.label}
                          type="button"
                          disabled={busy}
                          onClick={() => void send(qp.prompt)}
                          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--fg)] shadow-xs transition-all hover:-translate-y-0.5 hover:border-[var(--turmeric)] hover:shadow-md cursor-pointer disabled:opacity-50"
                        >
                          {qp.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  log.map((m) =>
                    m.kind === "tool" ? (
                      <ToolTrace
                        key={m.id}
                        name={m.name}
                        status={m.status}
                        input={m.input}
                        result={m.result}
                      />
                    ) : (
                      <ChatMessage
                        key={m.id}
                        kind={m.kind}
                        text={m.text}
                        streaming={m.kind === "genie" ? m.streaming : undefined}
                        isSystem={m.kind === "genie" ? m.isSystem : undefined}
                      />
                    )
                  )
                )}

                {/* Rich Dish Recommendation Grid */}
                {recommendedDishes.length > 0 && (
                  <div className="pt-2">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-fg)]">
                        Safe matches you can add directly
                      </span>
                      <Badge variant="outline">{recommendedDishes.length}</Badge>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {recommendedDishes.map((d) => (
                        <DishCard
                          key={d.id}
                          dish={d}
                          disabled={busy}
                          onAdd={(dishId) =>
                            change("/cart/items", "POST", { dishId }, `Added ${d.name} to cart`)
                          }
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Explicit Confirmation Card */}
                <AnimatePresence>
                  {canConfirm && (
                    <motion.div
                      initial={{ opacity: 0, y: 12, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="rounded-2xl border-2 border-[var(--turmeric)] bg-[var(--surface)] p-4 shadow-lg"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--turmeric)]/25 text-[#6f4b00] dark:text-[var(--turmeric)]">
                            <CheckCircle2 className="h-5 w-5" />
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-[var(--fg)]">
                              Ready to place this order?
                            </div>
                            <div className="text-xs text-[var(--muted-fg)]">
                              Confirm only after reviewing items, ETA & total above.
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busy}
                            onClick={() => { setConfirm(false); void send("no"); }}
                          >
                            Not now
                          </Button>
                          <Button
                            variant="accent"
                            size="sm"
                            disabled={busy}
                            onClick={() => void send("yes")}
                          >
                            Yes, place the order
                          </Button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Floating Jump to Latest button */}
            <AnimatePresence>
              {showJumpDown && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 z-10"
                >
                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    className="pointer-events-auto rounded-full shadow-md"
                    onClick={() => { stickBottomRef.current = true; scrollToBottom("smooth"); }}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                    Latest
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Error inline strip */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  role="alert"
                  className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--chili)]/30 bg-[var(--chili-bg)] px-3.5 py-2 text-xs text-[var(--chili)] sm:mx-6"
                >
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => setError("")}
                    aria-label="Dismiss error"
                    className="cursor-pointer opacity-75 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Composer Bar */}
            <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface)]/90 px-3 py-3 sm:px-6 backdrop-blur-md">
              <form
                className="mx-auto flex w-full max-w-3xl items-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface-elevated)] p-1.5 shadow-sm focus-within:border-[var(--turmeric)] transition-colors"
                onSubmit={(e) => {
                  e.preventDefault();
                  void send(text);
                }}
              >
                <input
                  ref={inputRef}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  aria-label="Message"
                  placeholder={recording ? "Listening… tap stop when done" : "Ask for a dish, cuisine, or budget…"}
                  className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-[var(--fg)] placeholder:text-[var(--muted-fg)] outline-none"
                />

                <select
                  aria-label="Voice language"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="hidden sm:block h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-xs text-[var(--muted-fg)] cursor-pointer outline-none"
                >
                  <option value="hi-IN,en-IN">Hinglish</option>
                  <option value="en-IN">English</option>
                  <option value="hi-IN">Hindi</option>
                  <option value="gu-IN">Gujarati</option>
                </select>

                <div className="relative">
                  {recording && (
                    <span className="voice-ring pointer-events-none absolute inset-0 rounded-xl bg-[var(--chili)]/40" />
                  )}
                  <Button
                    type="button"
                    variant={recording ? "destructive" : "ghost"}
                    size="icon"
                    onClick={toggleVoice}
                    disabled={busy}
                    aria-label={recording ? "Stop recording" : "Speak order"}
                    title={recording ? "Stop recording" : "Voice input"}
                  >
                    {recording ? <Square className="h-3.5 w-3.5 fill-current" /> : <Mic className="h-4 w-4" />}
                  </Button>
                </div>

                <Button
                  type="submit"
                  variant="accent"
                  size="icon"
                  disabled={busy || !text.trim()}
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </form>
            </div>
          </section>

          {/* Right Desktop Live Cart Panel */}
          <aside className="hidden lg:flex min-h-0 flex-col border-l border-[var(--border)] bg-[var(--surface)]">
            <CartPanel
              cart={cart}
              budgetPaise={me?.profile?.budgetPaise ?? 50000}
              busy={busy}
              onQty={(dishId, qty) => void change(`/cart/items/${dishId}`, "PATCH", { quantity: qty })}
              onClear={() => void change("/cart", "DELETE", undefined, "Cart cleared")}
              onPreview={() => void send("Show me the order preview")}
            />
          </aside>
        </div>

        {/* Mobile Drawers (using native accessible <dialog>) */}
        <Dialog open={mobileSideOpen} onClose={() => setMobileSideOpen(false)} title="History & Orders">
          <div className="-m-5 h-[68dvh]">{sidebarBody}</div>
        </Dialog>

        <Dialog open={mobileCartOpen} onClose={() => setMobileCartOpen(false)} title="Live Cart">
          <div className="-m-5 h-[68dvh]">
            <CartPanel
              cart={cart}
              budgetPaise={me?.profile?.budgetPaise ?? 50000}
              busy={busy}
              onQty={(dishId, qty) => void change(`/cart/items/${dishId}`, "PATCH", { quantity: qty })}
              onClear={() => void change("/cart", "DELETE", undefined, "Cart cleared")}
              onPreview={() => {
                setMobileCartOpen(false);
                void send("Show me the order preview");
              }}
            />
          </div>
        </Dialog>

        {/* Preferences Modal */}
        {me && (
          <PreferencesDialog
            open={prefsOpen}
            onClose={() => setPrefsOpen(false)}
            profile={me.profile}
            currentAddress={address?.line}
            onSave={savePreferences}
          />
        )}

        {/* Lightweight Live Toasts */}
        <div
          aria-live="polite"
          className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-xs w-full"
        >
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.2 }}
                className={cn(
                  "pointer-events-auto rounded-xl border px-3.5 py-2.5 text-xs font-medium shadow-lg backdrop-blur-md",
                  t.tone === "error" && "border-[var(--chili)]/30 bg-[var(--surface)] text-[var(--chili)]",
                  t.tone === "success" && "border-emerald-500/30 bg-[var(--surface)] text-emerald-700 dark:text-emerald-300",
                  t.tone === "info" && "border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]"
                )}
              >
                {t.title}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}
