importScripts("entry.js");

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

// The toolbar badge is the only cue on screen: nothing is drawn inside the page.
async function markTab(tabId, url) {
  let entry = KTIQ_NOT_INTRANET;
  try {
    entry = await ktiqResolve(url);
  } catch {
    // Registry unreachable: show no badge rather than a stale one.
  }
  let text = "";
  let color = "#b11f4b";
  let title = "KT IQ 사이드패널 열기";
  if (entry.allowed) {
    text = "IQ";
    title = `${entry.floating_label || "KT IQ"} · 사이드패널 열기`;
  } else if (entry.matched) {
    text = "✕";
    color = "#6b7280";
    title = `중앙 차단 · ${entry.site_name || ""} (${entry.reason || "AX CoE 정책"})`;
  }
  try {
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
    await chrome.action.setBadgeText({ tabId, text });
    await chrome.action.setTitle({ tabId, title });
  } catch {
    // The tab closed while the registry answered.
  }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === "complete") markTab(tabId, tab.url);
});

// Tabs already open when the extension is installed or the browser starts.
async function markAllTabs() {
  for (const tab of await chrome.tabs.query({})) {
    if (tab.id !== undefined) markTab(tab.id, tab.url);
  }
}
chrome.runtime.onInstalled.addListener(markAllTabs);
chrome.runtime.onStartup.addListener(markAllTabs);
