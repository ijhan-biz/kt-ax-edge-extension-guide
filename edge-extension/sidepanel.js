const frame = document.getElementById("ktiqFrame");
const titleEl = document.getElementById("panelTitle");
const metaEl = document.getElementById("panelMeta");

// host=ext: KT IQ asks this panel to open the approval web page as a browser tab.
const PORTAL_SRC = `${KTIQ_BASE}/?embedded=1&host=ext`;
let shownSrc = frame.getAttribute("src") || "";
let latest = 0;

function show(entry) {
  let src = PORTAL_SRC;
  if (entry.allowed) {
    titleEl.textContent = entry.floating_label || "KT IQ";
    metaEl.textContent = entry.site_name || "";
    if (entry.default_scenario) src += `&autostart=${encodeURIComponent(entry.default_scenario)}`;
  } else {
    titleEl.textContent = "KT IQ · 통합 포털";
    metaEl.textContent = `중앙 차단 · ${entry.site_name || "등록 사이트"}`;
  }
  // Reload only when the agent changes, so moving between tabs of one site keeps the running screen.
  if (src !== shownSrc) {
    shownSrc = src;
    frame.src = src;
  }
}

// Follows the active tab of this panel's window. Tabs outside the intranet leave the panel as it is.
async function follow() {
  const ticket = ++latest;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let entry;
  try {
    entry = await ktiqResolve(tab?.url);
  } catch {
    return;
  }
  if (ticket !== latest || !entry.matched) return;
  show(entry);
}

chrome.tabs.onActivated.addListener(follow);
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url && tab.active) follow();
});
follow();

// The panel is too narrow for an approval: KT IQ asks for it as a browser tab, then for the way back once decided.
const KTIQ_ORIGIN = new URL(KTIQ_BASE).origin;
let approval = null; // { id, url, from }: the approval tab and the tab it was opened from
let architecture = null; // { id, url }: the tab showing the live architecture of the panel's run

/** Brings the tab with this exact address to the front, or opens it. Returns the tab. */
async function showTab(current, url) {
  if (current?.url === url) {
    try {
      return await chrome.tabs.update(current.id, { active: true });
    } catch {
      // closed by the user: open it again
    }
  }
  return chrome.tabs.create({ url, active: true });
}

window.addEventListener("message", async (e) => {
  if (e.origin !== KTIQ_ORIGIN || e.source !== frame.contentWindow) return;
  const { type, url } = e.data || {};
  if (type === "ktiq:reset-done") {
    // Every session is gone: an approval tab left open would show one that no longer exists.
    if (approval) chrome.tabs.remove(approval.id).catch(() => {});
    approval = null;
    return;
  }
  if (type === "ktiq:open-architecture") {
    // A run started in the panel: the browser shows the whole architecture, lit as the run moves.
    if (typeof url !== "string" || !url.startsWith(`${KTIQ_ORIGIN}/architecture?`)) return;
    const tab = await showTab(architecture, url);
    architecture = { id: tab.id, url };
    return;
  }
  if (typeof url !== "string" || !url.startsWith(`${KTIQ_ORIGIN}/approve/`)) return;
  if (type === "ktiq:open-approval") {
    if (approval?.url === url) {
      try {
        await chrome.tabs.update(approval.id, { active: true });
        return;
      } catch {
        // closed by the user: open it again
      }
    }
    const [from] = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = await chrome.tabs.create({ url, active: true });
    approval = { id: tab.id, url, from: from?.id };
  } else if (type === "ktiq:approval-done" && approval?.url === url) {
    const { id, from } = approval;
    approval = null;
    // Leave the "결재 완료" message on screen a moment, then go back to where the work continues.
    setTimeout(() => {
      if (from != null) chrome.tabs.update(from, { active: true }).catch(() => {});
      chrome.tabs.remove(id).catch(() => {});
    }, 1500);
  }
});

// 초기화: KT IQ in the panel asks to confirm, clears every session and goes back to its home screen.
document.getElementById("resetBtn").addEventListener("click", () => {
  frame.contentWindow?.postMessage({ type: "ktiq:reset" }, KTIQ_ORIGIN);
});
