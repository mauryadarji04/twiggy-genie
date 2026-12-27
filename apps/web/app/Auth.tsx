"use client";
import { useState } from "react";
import { api } from "./api";

export const CITIES: Record<string, [number, number]> = { Bengaluru: [12.9716, 77.5946], Mumbai: [19.076, 72.8777], Delhi: [28.6139, 77.209], Hyderabad: [17.385, 78.4867], Chennai: [13.0827, 80.2707], Pune: [18.5204, 73.8567] };
export const profileFrom = (f: FormData) => ({ diet: f.get("diet"), city: f.get("city"), budget: Number(f.get("budget")),
  allergens: String(f.get("allergens")).split(",").map(s => s.trim()).filter(Boolean) });

export function ProfileFields({ p }: { p?: any }) {
  return <>
    <select name="city" aria-label="City" defaultValue={p?.city}>{Object.keys(CITIES).map(c => <option key={c}>{c}</option>)}</select>
    <select name="diet" aria-label="Diet" defaultValue={p?.diet}>{["veg","jain","eggetarian","nonveg"].map(d => <option key={d}>{d}</option>)}</select>
    <input name="allergens" aria-label="Allergens" placeholder="Allergens, e.g. peanut, dairy" defaultValue={p?.allergens.join(", ")} />
    <input name="budget" aria-label="Budget in rupees" type="number" min="1" required defaultValue={p ? p.budgetPaise / 100 : 500} />
  </>;
}
export default function Auth({ done }: { done: (token: string) => void }) {
  const [signup, setSignup] = useState(false), [error, setError] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const base = { email: f.get("email"), password: f.get("password") };
    try {
      const [lat, lng] = CITIES[String(f.get("city"))] ?? [0, 0];
      const body = signup ? { ...base, profile: profileFrom(f), address: { line: f.get("line"), lat, lng } } : base;
      done((await api(signup ? "/auth/signup" : "/auth/login", "", "POST", body)).token);
    } catch (x: any) { setError(x.message); }
  }
  return <form className="auth" onSubmit={submit}>
    <h1>Tell Genie what you’re craving</h1>
    <input name="email" type="email" aria-label="Email" placeholder="Email" required />
    <input name="password" type="password" aria-label="Password" placeholder="Password (8+ characters)" minLength={8} required />
    {signup && <><input name="line" aria-label="Delivery address" placeholder="Delivery address" minLength={3} required /><ProfileFields /></>}
    <button className="go">{signup ? "Create account" : "Log in"}</button>
    <button type="button" onClick={() => setSignup(!signup)}>{signup ? "I have an account" : "I’m new here"}</button>
    <p className="warn" role="alert">{error}</p>
  </form>;
}
