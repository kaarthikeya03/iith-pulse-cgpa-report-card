// Click the toolbar button on the grades page -> read the grades -> open the report card.
chrome.action.onClicked.addListener(async (tab) => {
  let results = [];
  try {
    results = await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: ["parse.js", "scraper.js"],
    });
  } catch (e) {
    // Frames we can't reach (other origins) can fail the whole call; retry the top frame only.
    try {
      results = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["parse.js", "scraper.js"],
      });
    } catch (e2) {
      await chrome.storage.local.set({ scrape: { error: String(e2 && e2.message || e2), url: tab.url, at: Date.now() } });
      chrome.tabs.create({ url: chrome.runtime.getURL("report.html") });
      return;
    }
  }

  const merged = { url: tab.url, title: tab.title, tablesSeen: 0, tablesUsed: 0, courses: [], at: Date.now() };
  for (const r of results) {
    const v = r && r.result;
    if (!v) continue;
    merged.tablesSeen += v.tablesSeen;
    merged.tablesUsed += v.tablesUsed;
    merged.courses = merged.courses.concat(v.courses);
  }
  // New scrape replaces old one, and resets any edits made on the report page.
  await chrome.storage.local.set({ scrape: merged, edits: null });
  chrome.tabs.create({ url: chrome.runtime.getURL("report.html") });
});
