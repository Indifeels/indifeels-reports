import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { adjustRow } from "./compute.js";

// Stock Take -> Resume / before Push: bring an unfinished count up to date with what sold or arrived since.
//  apply  : read Shopify, work out the changes, save them on the take (once)
//  choose : the added pieces are either already counted (default) or to be scanned by hand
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
  if (!token) throw new Error("SHOPIFY_TOKEN is not set on the Supabase function");
  for (let a = 0; a < 4; a++) {
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json", "X-Shopify-Access-Token": token }, body: JSON.stringify({ query, variables }) });
    if ((r.status === 429 || r.status >= 500) && a < 3) { await new Promise((x) => setTimeout(x, 1500 * (a + 1))); continue; }
    if (!r.ok) throw new Error(`Shopify returned HTTP ${r.status}`);
    const o = await r.json();
    if (o.errors) {
      if (JSON.stringify(o.errors).includes("THROTTLED") && a < 3) { await new Promise((x) => setTimeout(x, 2000 * (a + 1))); continue; }
      throw new Error("Shopify: " + JSON.stringify(o.errors).slice(0, 160));
    }
    return o.data;
  }
  throw new Error("Shopify kept throttling");
}
const num = (g: string) => String(g).split("/").pop()!;
const VID = /^\d{1,20}$/;

async function liveStock(vids: string[], loc: string) {
  const out = new Map<string, number>();
  for (let i = 0; i < vids.length; i += 50) {
    const d = await gql(`query($ids:[ID!]!,$l:ID!){ nodes(ids:$ids){ ... on ProductVariant{ id inventoryItem{ f: inventoryLevel(locationId:$l){ quantities(names:["available"]){ quantity } } } } } }`,
      { ids: vids.slice(i, i + 50).map((v) => `gid://shopify/ProductVariant/${v}`), l: `gid://shopify/Location/${loc}` });
    d.nodes.forEach((n: any) => { if (n) out.set(num(n.id), Number(n.inventoryItem?.f?.quantities?.[0]?.quantity ?? 0)); });
  }
  return out;
}

// pieces on orders created since a time, per variant, newest first
async function ordersSince(since: string, want: Set<string>) {
  const out = new Map<string, any[]>();
  let after: string | null = null;
  for (let pg = 0; pg < 40; pg++) {
    const d: any = await gql(`query($q:String!,$after:String){ orders(first:25, after:$after, query:$q, sortKey:CREATED_AT, reverse:true){ pageInfo{ hasNextPage endCursor }
      nodes{ name createdAt cancelledAt sourceName displayFulfillmentStatus lineItems(first:60){ nodes{ currentQuantity variant{ id } } } } } }`, { q: `created_at:>='${since}'`, after });
    for (const o of d.orders.nodes) {
      if (o.cancelledAt) continue;
      for (const li of o.lineItems.nodes) {
        const vid = li.variant ? num(li.variant.id) : "";
        if (!want.has(vid) || !(li.currentQuantity > 0)) continue;
        const list = out.get(vid) || out.set(vid, []).get(vid)!;
        list.push({ n: o.name, at: o.createdAt, q: li.currentQuantity, pos: o.sourceName === "pos", unpacked: o.sourceName !== "pos" && o.displayFulfillmentStatus !== "FULFILLED" });
      }
    }
    if (!d.orders.pageInfo.hasNextPage) return out;
    after = d.orders.pageInfo.endCursor;
  }
  throw new Error("Too many orders since this count was saved");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const svc = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const auth = req.headers.get("Authorization") || "";
  const { data: who, error: whoErr } = await svc.auth.getUser(auth.replace(/^Bearer /, ""));
  if (whoErr || !who?.user) return json({ error: "Not signed in" }, 401);
  const { data: prof } = await svc.from("profiles").select("disabled,display_name,username").eq("id", who.user.id).single();
  if (!prof || prof.disabled) return json({ error: "Not allowed" }, 403);
  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const id = String(body.id || "");
  if (!/^[A-Za-z0-9_-]{4,40}$/.test(id)) return json({ error: "Bad stock take id" }, 400);
  // read with the caller's own rights, so only people who can see this count can update it
  const mine = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: t, error } = await mine.from("stock_takes").select("id,loc,status,pushed_at,started_at,filters,vids,counts,dropped,adjust").eq("id", id).maybeSingle();
  if (error) return json({ error: error.message }, 500);
  if (!t) return json({ error: "Stock take not found" }, 404);
  const log = t.adjust || {}, entries = Array.isArray(log.entries) ? log.entries : [];
  try {
    if (body.action === "choose") {
      const { error: e } = await svc.rpc("st_adjust_choose", { p_id: id, p_at: String(body.at || ""), p_count_them: !!body.countThem });
      if (e) throw new Error(e.message);
      return json({ ok: true });
    }
    // a count that only ADDS stock, or one already pushed or cancelled, is never adjusted
    if (t.pushed_at || t.status === "cancelled" || body.mode === "add") return json({ ok: true, rows: [], entries });
    const dropped = new Set((t.dropped || []).map(String));
    const prev = new Map<string, number>((t.vids || []).map((x: any) => [String(x[0]), Number(x[1]) || 0]));
    (Array.isArray(body.extra) ? body.extra : []).slice(0, 3000).map(String).forEach((v: string) => { if (VID.test(v) && !prev.has(v) && !dropped.has(v)) prev.set(v, 0); });
    const now = new Date().toISOString();
    // first run looks one day before the start: the stock list on screen can be a few hours old
    const since = log.at ? String(log.at) : new Date(Date.parse(t.started_at) - 86400000).toISOString();
    const live = await liveStock([...prev.keys()], String(t.loc));
    const moved = [...prev.keys()].filter((v) => live.has(v) && live.get(v) !== prev.get(v));
    const added = new Map<string, any>();
    const { data: adj, error: aerr } = await svc.from("stock_adjustments").select("vid,qty,by_name,box_no,created_at").eq("mode", "add").eq("loc", String(t.loc))
      .gt("created_at", log.at ? String(log.at) : t.started_at).limit(5000);
    if (aerr) throw new Error(aerr.message);
    for (const a of adj || []) {
      const v = String(a.vid);
      if (!prev.has(v) || !live.has(v)) continue;
      const g = added.get(v) || added.set(v, { n: 0, by: new Set(), box: new Set(), at: "" }).get(v);
      g.n += Number(a.qty) || 0; if (a.by_name) g.by.add(a.by_name); if (a.box_no) g.box.add(a.box_no); if (a.created_at > g.at) g.at = a.created_at;
    }
    const ids = [...new Set([...moved, ...added.keys()])];
    let orders = new Map<string, any[]>();
    if (ids.length) {
      try { orders = await ordersSince(since, new Set(ids)); }
      catch (e) { return json({ error: "Could not read the orders, so nothing was changed: " + String((e as Error).message).slice(0, 160) }, 502); }
    }
    const rows: any[] = [];
    for (const vid of ids) {
      const a = added.get(vid), os = orders.get(vid) || [];
      const r = adjustRow({ prev: prev.get(vid)!, live: live.get(vid)!, counted: Number(t.counts?.[vid]) || 0, appAdded: a?.n || 0, ordered: os.reduce((s, o) => s + o.q, 0) });
      if (!r.delta && !r.sold && !r.added) continue;
      let left = r.sold; const used = [];
      for (const o of os) { if (left <= 0) break; used.push({ ...o, q: Math.min(o.q, left) }); left -= o.q; }
      rows.push({ vid, from: prev.get(vid), to: live.get(vid), sold: r.sold, removed: r.removed, added: r.added, check: r.check, cd: r.countedDelta, ca: r.countedAdd, orders: used,
        by: a ? [...a.by].join(", ") : "", box: a ? [...a.box].join(", ") : "" });
    }
    const entry = rows.length ? { at: now, by: String(prof.display_name || prof.username || ""), countThem: false, rows } : null;
    const { data: saved, error: serr } = await svc.rpc("st_adjust", { p_id: id, p_prev_at: String(log.at || ""), p_now: now, p_entry: entry });
    if (serr) throw new Error(serr.message);
    if (saved === false) return json({ ok: true, rows: [], entries, busy: true });   // another device got there first
    return json({ ok: true, at: now, rows, entries: entry ? [...entries, entry] : entries });
  } catch (e) {
    return json({ error: String((e as Error)?.message || e).slice(0, 300) }, 500);
  }
});
