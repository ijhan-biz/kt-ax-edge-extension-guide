// Shared by the service worker (importScripts) and the side panel (<script>).
// The extension only ever looks at a tab's address: it declares no content script, so it cannot read or change a page.

const KTIQ_BASE = "https://ktiq-pilot-app.bravesea-673b59f8.koreacentral.azurecontainerapps.io";

// Intranet hosts whose tab address is checked against the central registry.
// A tab on any other host is never sent to the server, so ordinary browsing stays private.
const KTIQ_INTRANET_ORIGINS = [KTIQ_BASE, "http://localhost:5176", "http://localhost:8892"];

const KTIQ_NOT_INTRANET = { matched: false, allowed: false, reason: "사내 사이트 아님" };

/** The path of an intranet tab (no query string or fragment), or null for any other tab. */
function ktiqIntranetPath(tabUrl) {
  try {
    const u = new URL(tabUrl || "");
    return KTIQ_INTRANET_ORIGINS.includes(u.origin) ? u.pathname : null;
  } catch {
    return null;
  }
}

/** Asks the central URL registry which approved agent, if any, serves this tab. */
async function ktiqResolve(tabUrl) {
  const path = ktiqIntranetPath(tabUrl);
  if (!path) return KTIQ_NOT_INTRANET;
  const res = await fetch(`${KTIQ_BASE}/entry-point/resolve?url=${encodeURIComponent(path)}`);
  if (!res.ok) throw new Error(`entry-point/resolve ${res.status}`);
  return res.json();
}
