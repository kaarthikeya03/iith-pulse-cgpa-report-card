// Injected into the grades page. Finds grade tables and returns the courses in them.
(function () {
  const norm = CGPAParse.norm;
  const SEM_RX = CGPAParse.SEM_RX;

  // Look backwards from a table for a nearby semester label (heading, caption, panel title...).
  function nearbySemLabel(el) {
    const cap = el.querySelector && el.querySelector("caption");
    if (cap && SEM_RX.test(norm(cap.textContent))) return norm(cap.textContent);
    let node = el, hops = 0;
    while (node && hops < 6) {
      let sib = node.previousElementSibling, sibs = 0;
      while (sib && sibs < 4) {
        const t = norm(sib.innerText || sib.textContent);
        if (t && t.length < 100 && SEM_RX.test(t)) return t;
        if (sib.querySelector && sib.querySelector("table,[role=table],[role=grid]")) break;
        sib = sib.previousElementSibling; sibs++;
      }
      node = node.parentElement; hops++;
    }
    return "";
  }

  function cellText(c) {
    return norm(c.innerText != null && c.innerText !== "" ? c.innerText : c.textContent);
  }

  const grids = [];
  // 1) Real HTML tables (innermost only, so nested layout tables don't double count).
  document.querySelectorAll("table").forEach((t) => {
    if (t.querySelector("table")) return;
    const rows = Array.from(t.rows).map((r) => Array.from(r.cells).map(cellText));
    grids.push({ el: t, rows });
  });
  // 2) ARIA grids built from divs (Angular/React material tables etc.).
  document.querySelectorAll("[role=table],[role=grid],[role=treegrid],mat-table,.mat-table,.mat-mdc-table").forEach((t) => {
    if (t.tagName === "TABLE") return;
    const rowEls = t.querySelectorAll("[role=row],mat-row,mat-header-row,.mat-row,.mat-header-row,.mat-mdc-row,.mat-mdc-header-row");
    const rows = Array.from(rowEls).map((r) =>
      Array.from(r.querySelectorAll("[role=cell],[role=gridcell],[role=columnheader],[role=rowheader],mat-cell,mat-header-cell,.mat-cell,.mat-header-cell,.mat-mdc-cell,.mat-mdc-header-cell")).map(cellText)
    );
    if (rows.length) grids.push({ el: t, rows });
  });

  let courses = [];
  let tablesUsed = 0;
  grids.forEach((g, i) => {
    const label = nearbySemLabel(g.el) || "";
    const parsed = CGPAParse.parseGrid(g.rows, label || ("Table " + (i + 1)));
    if (parsed.length) { tablesUsed++; courses = courses.concat(parsed); }
  });

  return {
    url: location.href,
    title: document.title,
    tablesSeen: grids.length,
    tablesUsed,
    courses,
  };
})();
