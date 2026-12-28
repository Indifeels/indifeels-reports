// Runs the board's own Refresh inside jsdom, with Windsor and Shopify answered over their APIs, so the hub copy
// always uses exactly the same queries and rules as the live board. Read only.
// Usage: node google_ads_board_refresh.mjs PAGE.html OUT.json   (needs jsdom, WINDSOR_API_KEY, SHOPIFY_TOKEN)
import {readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {JSDOM, VirtualConsole} = createRequire((process.env.BOARD_NODE_DIR || process.cwd()) + '/')('jsdom');
const [, , src, out] = process.argv, {WINDSOR_API_KEY:WK, SHOPIFY_TOKEN:ST, SHOPIFY_SHOP:SHOP = 'bvdxj3-r8.myshopify.com'} = process.env;
const GACC = process.env.WINDSOR_GOOGLE_ACCOUNT || '788-887-6041', failed = [], sleep = ms => new Promise(r => setTimeout(r, ms));
const clean = e => String(e?.message || e).replaceAll(WK, '***').replaceAll(ST, '***').slice(0, 200);

async function windsor(i) {
  const p = new URLSearchParams({api_key:WK, fields:i.fields.join(',')});
  if (i.date_from) { p.set('date_from', i.date_from); p.set('date_to', i.date_to); } else p.set('date_preset', i.date_preset);
  if (i.filters) p.set('filter', JSON.stringify(i.filters));
  if (i.connector === 'google_ads') p.set('select_accounts', GACC);
  let err; for (let n = 0; n < 3; n++) {
    try { const r = await fetch(`https://connectors.windsor.ai/${i.connector}?${p}`, {signal:AbortSignal.timeout(240000)}), j = await r.json(), d = Array.isArray(j) ? j : j.data; if (!r.ok || !Array.isArray(d)) throw new Error(`HTTP ${r.status} ${JSON.stringify(j).slice(0, 120)}`); return d; }
    catch (e) { err = e; await sleep(3000 * (n + 1)); }
  }
  failed.push(`${i.connector} ${i.fields.slice(0, 4).join(',')}: ${clean(err)}`); throw err;
}
async function gql(query, variables) {
  const r = await fetch(`https://${SHOP}/admin/api/2026-04/graphql.json`, {method:'POST', headers:{'Content-Type':'application/json', 'X-Shopify-Access-Token':ST}, body:JSON.stringify({query, variables}), signal:AbortSignal.timeout(120000)});
  const j = await r.json(); if (!r.ok || j.errors) throw new Error(`Shopify ${r.status} ${JSON.stringify(j.errors || '').slice(0, 160)}`); return j.data;
}
// Google orders per campaign and day, straight from orders. Used when the token may not read Shopify's report tables.
async function googleOrders(from) {
  const m = {}; let after = null;
  do {
    const c = (await gql(`query($a:String,$q:String!){orders(first:100,after:$a,query:$q){pageInfo{hasNextPage endCursor} nodes{createdAt cancelledAt test currentTotalPriceSet{shopMoney{amount}} customerJourneySummary{lastVisit{utmParameters{source campaign}}}}}}`, {a:after, q:`created_at:>=${from}`})).orders;
    for (const o of c.nodes) { const u = o.customerJourneySummary?.lastVisit?.utmParameters; if (o.test || o.cancelledAt || u?.source !== 'google' || !/^\d+$/.test(u.campaign || '')) continue; const d = new Date(o.createdAt).toLocaleDateString('en-CA', {timeZone:'Australia/Melbourne'}), k = d + '|' + u.campaign; m[k] ??= [d, u.campaign, 0, 0]; m[k][2]++; m[k][3] += +o.currentTotalPriceSet.shopMoney.amount; }
    after = c.pageInfo.hasNextPage ? c.pageInfo.endCursor : null;
  } while (after);
  return Object.values(m).map(r => [r[0], r[1], r[2], Math.round(r[3] * 100) / 100]).sort((a, b) => a[0] < b[0] ? -1 : 1);
}

const errs = [], vc = new VirtualConsole(); vc.on('jsdomError', e => errs.push(e.message));
const dom = new JSDOM(readFileSync(src, 'utf8'), {runScripts:'dangerously', pretendToBeVisual:true, virtualConsole:vc, beforeParse(w) {
  w.scrollTo = () => {}; w.matchMedia ??= () => ({matches:false, addEventListener() {}});
  w.MOCK = {async callTool(server, tool, input) {
    if (tool === 'get_data') return {payload:{data:await windsor(input)}};
    if (tool === 'graphql_query') { try { return {content:[{text:JSON.stringify({data:await gql(input.query)})}]}; } catch (e) { failed.push(clean(e)); throw e; } }
    throw new Error('read only');
  }};
}}), W = dom.window, t0 = Date.now();
if (errs.length) { console.error('page errors:', errs.slice(0, 3)); process.exit(1); }
await W.eval('refresh()');
const S = JSON.parse(W.eval('JSON.stringify(S)')), at = k => Date.parse(S.raw[k]?.at) >= t0 - 1000;
if (!at('shopd')) {
  const from = new Date(t0 - 35 * 864e5).toLocaleDateString('en-CA', {timeZone:'Australia/Melbourne'}), rows = await googleOrders(from);
  const old = (S.raw.shopd?.rows || []).filter(r => r[0] >= from), tot = a => [a.reduce((t, r) => t + r[2], 0), Math.round(a.reduce((t, r) => t + r[3], 0))];
  const [x, y] = [tot(rows), tot(old)]; console.log(`orders read directly; against the last refresh: orders ${x[0] - y[0] >= 0 ? '+' : ''}${x[0] - y[0]}, sales ${y[1] ? Math.round((x[1] / y[1] - 1) * 100) : 0}%`); // this log is public: no amounts
  S.raw.shopd = {at:new Date().toISOString(), rows:(S.raw.shopd?.rows || []).filter(r => r[0] < from).concat(rows)};
}
console.log(`fresh: ${Object.keys(S.raw).filter(at).join(', ')}`); if (failed.length) console.log('kept older numbers for:', failed);
if (!at('daily') || !at('camp')) { console.error('Google Ads numbers could not be read'); process.exit(1); }
writeFileSync(out, JSON.stringify(S)); W.close(); process.exit(0);
