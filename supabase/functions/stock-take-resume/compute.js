// What changed on one size since the count last looked, and what that does to Counted.
// prev = stock the count expected, live = Shopify stock now, counted = scanned so far,
// appAdded = pieces added through the app since then, ordered = pieces on orders since then.
export function adjustRow({ prev, live, counted, appAdded = 0, ordered = 0 }) {
  const delta = live - prev;
  const drop = Math.max(0, appAdded - delta);      // pieces that left this location
  const rise = Math.max(0, delta - appAdded);      // pieces that arrived outside the app log
  const added = appAdded + rise;
  const sold = Math.min(ordered, drop);
  const removed = drop - sold;                      // left with no order to explain it
  let c = counted, check = false;
  if (drop > 0 && counted > 0) {
    if (counted >= prev) c = Math.max(0, counted - drop);   // size was fully counted
    else check = true;                                      // partly counted: leave it, ask to check
  }
  const alreadyScanned = Math.max(0, counted - prev);       // extras already scanned are not added twice
  const countedAdd = Math.max(0, added - alreadyScanned);
  c += countedAdd;
  return { delta, sold, removed, added, check, countedAdd, countedDelta: c - counted };
}
