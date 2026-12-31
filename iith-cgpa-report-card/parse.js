// Shared parsing logic: used inside the grades page (by scraper.js) and on the report page (paste mode).
var CGPAParse = (function () {
  const norm = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim();

  // Text that looks like a semester / session label, e.g. "Semester 3", "2024-25 Odd", "Jan-May 2025".
  const SEM_RX = /\b(sem(ester)?|session|term|odd|even|monsoon|spring|autumn|fall|summer|winter)\b|\b(19|20)\d\d\b/i;

  // Decide which column holds what, from a header row. Returns null if it isn't a grades header.
  function mapHeader(cells) {
    const h = cells.map((c) => norm(c).toLowerCase());
    const used = new Set();
    const pick = (test) => {
      for (let i = 0; i < h.length; i++) {
        if (!used.has(i) && h[i] && test(h[i])) { used.add(i); return i; }
      }
      return -1;
    };
    const grade = pick((t) => /grade/.test(t) && !/point|gp\b|remark/.test(t));
    const credits = pick((t) => /credit|^cr\.?$|^crs?\.?$/.test(t) && !/earned\s*grade/.test(t));
    if (credits < 0) return null;
    const code = pick((t) => /code|course\s*(no|id|number|#)|sub(ject)?\s*(code|no)/.test(t));
    // No grade column is fine for a registered/enrolled-courses table, as long as there's a course code.
    if (grade < 0 && code < 0) return null;
    const type = pick((t) => /type|category|catg|elective|classification/.test(t));
    const sem = pick((t) => /^sem|semester|session|term|period|academic\s*year|^year/.test(t));
    let name = pick((t) => /name|title|description/.test(t));
    if (name < 0) name = pick((t) => /course|subject|paper/.test(t));
    return { grade, credits, code, name, sem, type, width: h.length };
  }

  // Placeholders meaning "no grade yet" become "".
  const PENDING_RX = /^(-+|—|NA|N\/A|NIL|NG|TBA|TBD|AWAITED|PENDING|NOTGRADED|NOTYETGRADED|YETTOBEGRADED|GRADEPENDING|NOTAVAILABLE|REGISTERED|ENROLLED|INPROGRESS|ONGOING|RUNNING|IP)$/;
  function normGrade(g) {
    const v = norm(g).toUpperCase().replace(/\s+/g, "");
    return PENDING_RX.test(v) ? "" : v;
  }

  // Grades that mean "enrolled, result not out yet".
  const PENDING = ["", "-", "--", "NA", "N/A", "IP", "I", "PENDING", "NOTGRADED", "NG", "TBA", "TBD", "REGISTERED", "ENROLLED", "AWAITED", "RESULTAWAITED", "*"];
  function isPending(g) { return PENDING.includes(normGrade(g)); }

  // rows: array of string arrays (one per table row). Returns parsed course objects.
  function parseGrid(rows, defaultSem) {
    let headerAt = -1, map = null;
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const m = mapHeader(rows[i]);
      if (m) { headerAt = i; map = m; break; }
    }
    if (!map) return [];

    const out = [];
    let currentSem = defaultSem || "";
    for (let i = headerAt + 1; i < rows.length; i++) {
      const cells = rows[i].map(norm);
      const filled = cells.filter(Boolean);
      if (!filled.length) continue;
      if (mapHeader(cells)) continue; // repeated header row

      const joined = filled.join(" ");
      const cell = (idx) => (idx >= 0 && idx < cells.length ? cells[idx] : "");
      const credits = parseFloat(cell(map.credits).replace(",", "."));

      // A row that's just a label (e.g. "Semester 2 : 2023-24 Even") starts a new semester group.
      if (filled.length <= 2 && isNaN(credits) && SEM_RX.test(joined) && joined.length < 120) {
        currentSem = joined;
        continue;
      }
      if (isNaN(credits)) continue;

      const code = cell(map.code);
      const name = cell(map.name);
      if (!code && !name) continue;
      if (!code && /^(total|sgpa|cgpa|spi|cpi)\b/i.test(name)) continue;

      out.push({
        code,
        name,
        credits,
        grade: map.grade >= 0 ? normGrade(cell(map.grade)) : "",
        type: cell(map.type),
        sem: cell(map.sem) || currentSem || "",
      });
    }
    return out;
  }

  // Parse text copied from the grades page (tab-separated when copied from a table).
  function parseText(text) {
    const lines = String(text).split(/\r?\n/);
    const rows = lines.map((l) => (l.includes("\t") ? l.split("\t") : l.split(/\s{2,}/)));
    return parseGrid(rows, "");
  }

  return { norm, SEM_RX, mapHeader, parseGrid, parseText, normGrade, isPending };
})();
