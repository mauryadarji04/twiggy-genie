export const HIGH_VALUE_PAISE = 200_000;
export function statedBudget(text: string): number | undefined {
  const clean = text.replace(/,(?=\d)/g, "");
  const m = clean.match(/\b(?:under|below|within|less than|max(?:imum)?|up ?to|budget(?: of| is)?)\s*(?:₹|rs\.?|inr)?\s*(\d{2,6})\b(?!\s*(?:min|km|hour|cal|people|persons|dishes|items))/i);
  const trail = clean.match(/(?:₹|rs\.?|inr)?\s*(\d{2,6})\s*(?:rupees|rupaye|rs\.?|inr|रुपये|रुपए)?\s*(?:max(?:imum)?\b|ke andar|se kam|tak\b|के अंदर|से कम|तक)/i);
  return m ? Number(m[1]) : trail ? Number(trail[1]) : undefined;
}
