import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// Stock Take -> Start: live Shopify stock at one location for a list of variants, so a count starts from today's numbers, not the report's.
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const API = `https://${Deno.env.get("SHOPIFY_SHOP") || "bvdxj3-r8.myshopify.com"}/admin/api/2026-04/graphql.json`;
async function gql(query: string, variables: Record<string, unknown>) {
  const env = Deno.env.toObject();
  const nm = ["SHOPIFY_TOKEN", "SHOPIFY_ACCESS_TOKEN", "SHOPIFY_ADMIN_TOKEN", "SHOPIFY_ADMIN_ACCESS_TOKEN", "SHOPIFY_API_TOKEN", "SHOPIFY_ADMIN_API_TOKEN"].find((k) => env[k]) ||
    Object.keys(env).find((k) => /shopify/i.test(k) && /(token|secret|key)/i.test(k) && !/(shop$|domain|store|url)/i.test(k));
  if (!nm) throw new Error("SHOPIFY_TOKEN is not set");
  for (let a = 0; a < 4; a++) {
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": env[nm] }, body: JSON.stringify({ query, variables }) });
    if ((r.status === 429 || r.status >= 500) && a < 3) { await new Promise((x) => setTimeout(x, 1500 * (a + 1))); continue; }
    if (!r.ok) throw new Error(`Shopify returned HTTP ${r.status}`);
    const o = await r.json();
    if (o.errors) { if (JSON.stringify(o.errors).includes("THROTTLED") && a < 3) { await new Promise((x) => setTimeout(x, 2000 * (a + 1))); continue; } throw new Error("Shopify: " + JSON.stringify(o.errors).slice(0, 160)); }
    return o.data;
  }
  throw new Error("Shopify kept throttling");
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: who } = await svc.auth.getUser((req.headers.get("Authorization") || "").replace(/^Bearer /, ""));
  if (!who?.user) return json({ error: "Not signed in" }, 401);
  const { data: prof } = await svc.from("profiles").select("disabled").eq("id", who.user.id).single();
  if (!prof || prof.disabled) return json({ error: "Not allowed" }, 403);
  let body: any = {}; try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const loc = String(body.loc || ""); if (!/^\d{1,20}$/.test(loc)) return json({ error: "Bad location" }, 400);
  const vids = (Array.isArray(body.vids) ? body.vids : []).map(String).filter((v: string) => /^\d{1,20}$/.test(v)).slice(0, 5000);
  try {
    const q: Record<string, number> = {};
    for (let i = 0; i < vids.length; i += 50) {
      const d = await gql(`query($ids:[ID!]!,$l:ID!){ nodes(ids:$ids){ ... on ProductVariant{ id inventoryItem{ f: inventoryLevel(locationId:$l){ quantities(names:["available"]){ quantity } } } } } }`,
        { ids: vids.slice(i, i + 50).map((v: string) => `gid://shopify/ProductVariant/${v}`), l: `gid://shopify/Location/${loc}` });
      d.nodes.forEach((n: any) => { if (n) q[String(n.id).split("/").pop()!] = Number(n.inventoryItem?.f?.quantities?.[0]?.quantity ?? 0); });
    }
    return json({ ok: true, q });
  } catch (e) { return json({ error: String((e as Error)?.message || e).slice(0, 200) }, 500); }
});
