import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

// PCID Cost game: lists products, keeps a cache in cost_products and saves
// custom.pcid_cost (rupees) / custom.shipping_cost (dollars) straight to Shopify. Every save logs the old values.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const SHOP = Deno.env.get("SHOPIFY_SHOP") || "bvdxj3-r8.myshopify.com";
const API = `https://${SHOP}/admin/api/2026-04/graphql.json`;

async function gql(query: string, variables: Record<string, unknown>) {
  const env = Deno.env.toObject();
  const nm = ["SHOPIFY_TOKEN", "SHOPIFY_ACCESS_TOKEN", "SHOPIFY_ADMIN_TOKEN", "SHOPIFY_ADMIN_ACCESS_TOKEN", "SHOPIFY_API_TOKEN", "SHOPIFY_ADMIN_API_TOKEN"].find((k) => env[k]) ||
    Object.keys(env).find((k) => /shopify/i.test(k) && /(token|secret|key)/i.test(k) && !/(shop$|domain|store|url)/i.test(k));
  const token = nm ? env[nm] : "";
  if (!token) throw new Error("The Shopify token is not set on the Supabase function");
  for (let a = 0; a < 5; a++) {
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token }, body: JSON.stringify({ query, variables }) });
    if ((r.status === 429 || r.status >= 500) && a < 4) { await new Promise((x) => setTimeout(x, 1500 * (a + 1))); continue; }
    if (!r.ok) throw new Error(`Shopify returned HTTP ${r.status}`);
    const o = await r.json();
    if (o.errors) {
      if (JSON.stringify(o.errors).includes("THROTTLED") && a < 4) { await new Promise((x) => setTimeout(x, 2500)); continue; }
      throw new Error("Shopify: " + JSON.stringify(o.errors).slice(0, 160));
    }
    return o.data;
  }
  throw new Error("Shopify kept throttling");
}

const LIST = `query($after:String){ products(first:50, after:$after){ pageInfo{ hasNextPage endCursor } nodes{
  legacyResourceId title handle status totalInventory createdAt publishedAt
  featuredMedia{ preview{ image{ url } } }
  old: metafield(namespace:"custom",key:"published_date_old"){ value }
  pcid: metafield(namespace:"custom",key:"pcid_cost"){ value }
  ship: metafield(namespace:"custom",key:"shipping_cost"){ value }
  collections(first:15){ nodes{ title } } } } }`;

const isNum = (x: string) => /^\d+(\.\d+)?$/.test(x);
const isDone = (p: string, s: string) => isNum(p.trim()) && isNum(s.trim());

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const asUser = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false }, global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: who, error: whoErr } = await svc.auth.getUser((req.headers.get("Authorization") || "").replace(/^Bearer /, ""));
  if (whoErr || !who?.user) return json({ error: "Not signed in" }, 401);
  const { data: may } = await asUser.rpc("can_view", { rid: "cost-game" });
  if (may !== true) return json({ error: "You don't have access to this report" }, 403);

  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  try {
    if (body.action === "load") {
      const rows: unknown[] = [];
      for (let from = 0; from < 20000; from += 1000) {
        const { data, error } = await svc.from("cost_products").select("product_id,title,handle,status,stock,published,img,collections,pcid,ship").order("product_id").range(from, from + 999);
        if (error) throw error;
        rows.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      const { data: log, error: le } = await svc.from("cost_log").select("product_id,at").eq("newly_done", true).gte("at", new Date(Date.now() - 8 * 864e5).toISOString()).limit(5000);
      if (le) throw le;
      const { data: s } = await svc.from("cost_sync").select("at").eq("id", 1).maybeSingle();
      // week runs Monday to Sunday, Melbourne time
      const day = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Australia/Melbourne" });
      const today = day(new Date());
      const dow = (new Date(today + "T00:00:00Z").getUTCDay() + 6) % 7;
      const monday = new Date(Date.parse(today + "T00:00:00Z") - dow * 864e5).toISOString().slice(0, 10);
      const wk = new Set<string>(), td = new Set<string>();
      (log || []).forEach((r) => { const d = day(new Date(r.at)); if (d >= monday) wk.add(r.product_id); if (d === today) td.add(r.product_id); });
      return json({ ok: true, rows, week: wk.size, today: td.size, synced: s?.at || null });
    }
    if (body.action === "sync") {
      const started = typeof body.started === "string" && !Number.isNaN(Date.parse(body.started)) ? body.started : new Date().toISOString();
      let after: string | null = typeof body.cursor === "string" ? body.cursor : null;
      for (let i = 0; i < 8; i++) {
        const d: any = await gql(LIST, { after });
        const rows = d.products.nodes.filter((p: any) => p.status !== "ARCHIVED").map((p: any) => ({
          product_id: String(p.legacyResourceId), title: p.title, handle: p.handle, status: p.status, stock: p.totalInventory || 0,
          published: p.old?.value || p.publishedAt || p.createdAt, img: p.featuredMedia?.preview?.image?.url || "",
          collections: p.collections.nodes.map((c: any) => c.title), pcid: p.pcid?.value || "", ship: p.ship?.value || "", synced_at: new Date().toISOString(),
        }));
        if (rows.length) { const { error } = await svc.from("cost_products").upsert(rows); if (error) throw error; }
        if (!d.products.pageInfo.hasNextPage) {
          await svc.from("cost_products").delete().lt("synced_at", started);
          await svc.from("cost_sync").upsert({ id: 1, at: new Date().toISOString() });
          return json({ ok: true, cursor: null, started });
        }
        after = d.products.pageInfo.endCursor;
      }
      return json({ ok: true, cursor: after, started });
    }
    const id = String(body.id || "");
    if (!/^\d{1,20}$/.test(id)) return json({ error: "Bad product" }, 400);
    const gid = `gid://shopify/Product/${id}`;
    if (body.action === "media") {
      const d = await gql(`query($id:ID!){ product(id:$id){ media(first:100){ nodes{ preview{ image{ url } } } } } }`, { id: gid });
      return json({ ok: true, images: (d.product?.media?.nodes || []).map((m: any) => m.preview?.image?.url).filter(Boolean) });
    }
    if (body.action === "save") {
      const pcid = String(body.pcid ?? "").trim(), ship = String(body.ship ?? "").trim();
      const ok = (v: string, max: number) => v === "" || (/^\d+(\.\d{1,2})?$/.test(v) && Number(v) <= max);
      if (!ok(pcid, 1000000) || !ok(ship, 10000) || (!pcid && !ship)) return json({ error: "Numbers only" }, 400);
      const d = await gql(`query($id:ID!){ product(id:$id){ title pcid: metafield(namespace:"custom",key:"pcid_cost"){ value } ship: metafield(namespace:"custom",key:"shipping_cost"){ value } } }`, { id: gid });
      if (!d.product) return json({ error: "Product not found in Shopify" }, 404);
      const op = d.product.pcid?.value || "", os = d.product.ship?.value || "";
      const np = pcid || op, ns = ship || os;
      const { data: log, error: le } = await svc.from("cost_log").insert({ product_id: id, title: d.product.title, old_pcid: op, old_ship: os, new_pcid: np, new_ship: ns, newly_done: !isDone(op, os) && isDone(np, ns), by_user: who.user.id }).select("id").single();
      if (le) throw le;
      const mfs = [];
      if (pcid) mfs.push({ ownerId: gid, namespace: "custom", key: "pcid_cost", type: "single_line_text_field", value: pcid });
      if (ship) mfs.push({ ownerId: gid, namespace: "custom", key: "shipping_cost", type: "number_decimal", value: ship });
      try {
        const m = await gql(`mutation($m:[MetafieldsSetInput!]!){ metafieldsSet(metafields:$m){ userErrors{ message } } }`, { m: mfs });
        const e = m.metafieldsSet.userErrors; if (e?.length) throw new Error(e[0].message);
      } catch (e) { await svc.from("cost_log").delete().eq("id", log.id); throw e; }
      await svc.from("cost_products").update({ pcid: np, ship: ns }).eq("product_id", id);
      return json({ ok: true, pcid: np, ship: ns });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as any)?.message || e).slice(0, 200) }, 500);
  }
});
