// "Room 4" / "Shop 2" — without doubling when the number already says it
// (a room called "Shop 4" stays "Shop 4", not "Shop Shop 4").
const NAMED = /^(room|shop|store|flat|unit|apartment|apt|office|stall|suite|block|kiosk)\b/i;

export function unitName(roomNumber, isStore = false) {
  const n = String(roomNumber ?? "").trim();
  if (!n) return isStore ? "Shop" : "Room";
  return NAMED.test(n) ? n : `${isStore ? "Shop" : "Room"} ${n}`;
}
