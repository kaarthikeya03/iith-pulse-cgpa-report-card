importScripts("parse.js");

const keyOf = (c) => ((c.code || c.name || "").toUpperCase());

// Click the toolbar button on the grades page (or the enrolled-courses page) -> read -> open report card.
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
      await chrome.storage.local.set({ notice: { error: String((e2 && e2.message) || e2), url: tab.url, at: Date.now() } });
      chrome.tabs.create({ url: chrome.runtime.getURL("report.html") });
      return;
    }
  }

  const fresh = { url: tab.url, title: tab.title, tablesSeen: 0, tablesUsed: 0, courses: [], at: Date.now() };
  for (const r of results) {
    const v = r && r.result;
    if (!v) continue;
    fresh.tablesSeen += v.tablesSeen;
    fresh.tablesUsed += v.tablesUsed;
    fresh.courses = fresh.courses.concat(v.courses);
  }

  const old = (await chrome.storage.local.get("scrape")).scrape;
  const oldCourses = (old && old.courses) || [];
  const hasGraded = fresh.courses.some((c) => !CGPAParse.isPending(c.grade));
  let scrape, notice;

  if (!fresh.courses.length) {
    // Nothing found: keep what we had, just report it.
    scrape = old || null;
    notice = { kind: "none", url: tab.url, tablesSeen: fresh.tablesSeen, at: Date.now() };
  } else if (!hasGraded && oldCourses.length) {
    // Only ungraded (enrolled) courses on this page: add them to the existing grades.
    // Skip courses already listed, unless the earlier attempt was failed (FR/FS/F) – that's a retake.
    const haveKeys = new Set(oldCourses.filter((c) => !/^(FR|FS|F)$/.test(CGPAParse.normGrade(c.grade))).map(keyOf));
    const add = fresh.courses.filter((c) => !haveKeys.has(keyOf(c)));
    scrape = { ...old, courses: oldCourses.concat(add), at: Date.now() };
    notice = { kind: "added", n: add.length, skipped: fresh.courses.length - add.length, at: Date.now() };
  } else {
    // A grades page: replace, but keep enrolled / hand-added courses that this page doesn't list.
    // A fresh entry "covers" an old enrolled one unless it's a failed grade (then the old one is a retake).
    const freshKeys = new Set(fresh.courses.filter((c) => !/^(FR|FS|F)$/.test(CGPAParse.normGrade(c.grade))).map(keyOf));
    const keep = oldCourses.filter((c) => (c.manual || CGPAParse.isPending(c.grade)) && !freshKeys.has(keyOf(c)));
    scrape = { ...fresh, courses: fresh.courses.concat(keep) };
    notice = { kind: "replaced", kept: keep.length, at: Date.now() };
  }

  await chrome.storage.local.set({ scrape, notice });
  chrome.tabs.create({ url: chrome.runtime.getURL("report.html") });
});
