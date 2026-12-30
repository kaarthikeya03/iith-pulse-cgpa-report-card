(function () {
  // ---------- storage (chrome.storage inside the extension, localStorage otherwise) ----------
  const hasChrome = typeof chrome !== "undefined" && chrome.storage && chrome.storage.local;
  const store = {
    async get(keys) {
      if (hasChrome) return chrome.storage.local.get(keys);
      const o = {};
      keys.forEach((k) => { try { o[k] = JSON.parse(localStorage.getItem("cgpa_" + k)); } catch (e) { o[k] = null; } });
      return o;
    },
    async set(obj) {
      if (hasChrome) return chrome.storage.local.set(obj);
      Object.entries(obj).forEach(([k, v]) => { try { localStorage.setItem("cgpa_" + k, JSON.stringify(v)); } catch (e) {} });
    },
  };

  // ---------- IITH grade scale ----------
  const DEFAULT_SCALE = { "A+": 10, "A": 10, "A-": 9, "B": 8, "B-": 7, "C": 6, "C-": 5, "D": 4, "FR": 0, "FS": 0, "F": 0 };
  const PASS_NO_GP = ["S", "P", "PP"]; // passed, no grade point
  const NON_GRADED = ["S", "U", "AU", "I", "W", "NP", "P", "PP", "X", "IP", "NA", "-"];
  const EXCLUDE_TYPE = /additional|audit|non[\s-]*credit|extra|minor\s*\(additional\)/i;

  let scrape = null, edits = {}, scale = { ...DEFAULT_SCALE }, info = {};
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (x, d = 2) => (x == null || isNaN(x) ? "—" : x.toFixed(d));

  // ---------- core calculation ----------
  function compute() {
    const courses = (scrape && scrape.courses ? scrape.courses : []).map((c, i) => {
      const e = edits[i] || {};
      const grade = e.grade != null ? e.grade : c.grade;
      const credits = e.credits != null ? e.credits : c.credits;
      return { ...c, i, grade, credits, origGrade: c.grade, origCredits: c.credits, userInclude: e.include, edited: e.grade != null || e.credits != null || e.include != null };
    });

    // Repeated courses: only the latest attempt with a real grade counts.
    const lastGraded = {};
    courses.forEach((c) => { if (c.code && c.grade in scale) lastGraded[c.code.toUpperCase()] = c.i; });

    courses.forEach((c) => {
      const gp = scale[c.grade];
      let why = "";
      if (!c.grade) why = "Grade pending";
      else if (gp == null) why = NON_GRADED.includes(c.grade) ? "Not graded (" + c.grade + ")" : "Grade \"" + c.grade + "\" not in scale";
      else if (!(c.credits > 0)) why = "0 credits";
      else if (c.type && EXCLUDE_TYPE.test(c.type)) why = "Additional / audit course";
      else if (c.code && lastGraded[c.code.toUpperCase()] !== c.i) why = "Repeated – later attempt counts";
      c.gp = gp;
      c.autoInclude = !why;
      c.include = c.userInclude != null ? (c.userInclude && gp != null && c.credits > 0) : c.autoInclude;
      c.why = c.include ? "" : (c.userInclude === false && c.autoInclude ? "Left out by you" : why);
    });

    // Semester groups in page order.
    const order = [], groups = {};
    courses.forEach((c) => {
      const k = c.sem || "Courses";
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(c);
    });
    if (order.length === 1 && /^Table \d+$/.test(order[0])) { groups["All courses"] = groups[order[0]]; delete groups[order[0]]; order[0] = "All courses"; }

    let cumPts = 0, cumCr = 0, earned = 0;
    const sems = order.map((k) => {
      let pts = 0, cr = 0;
      groups[k].forEach((c) => {
        if (c.include) { pts += c.credits * c.gp; cr += c.credits; }
        const superseded = c.code && c.grade in scale && lastGraded[c.code.toUpperCase()] !== c.i;
        if (!superseded && ((c.gp != null && c.gp > 0) || PASS_NO_GP.includes(c.grade))) earned += c.credits || 0;
      });
      cumPts += pts; cumCr += cr;
      return { name: k, courses: groups[k], credits: cr, sgpa: cr ? pts / cr : null, cgpa: cumCr ? cumPts / cumCr : null };
    });
    return { courses, sems, cgpa: cumCr ? cumPts / cumCr : null, counted: cumCr, earned };
  }

  // ---------- rendering ----------
  function gradeOptions(current) {
    const opts = Object.keys(scale).concat(NON_GRADED.filter((g) => !(g in scale)));
    if (current && !opts.includes(current)) opts.unshift(current);
    if (!current) opts.unshift("");
    return opts.map((g) => `<option value="${esc(g)}"${g === current ? " selected" : ""}>${g ? esc(g) : "—"}</option>`).join("");
  }

  function render() {
    const r = compute();
    $("cgpa").textContent = fmt(r.cgpa);
    $("cgpaExact").textContent = r.cgpa != null ? "exact " + fmt(r.cgpa, 4) : "";
    $("credCounted").textContent = r.counted ? +r.counted.toFixed(2) : "—";
    $("credEarned").textContent = r.courses.length ? +r.earned.toFixed(2) : "—";
    $("nCourses").textContent = r.courses.length || "—";
    $("nSems").textContent = r.sems.length ? r.sems.length + (r.sems.length === 1 ? " group" : " semesters") : "";

    $("semBody").innerHTML = r.sems.length
      ? r.sems.map((s) => `<tr><td>${esc(s.name)}</td><td class="num">${+s.credits.toFixed(2)}</td><td class="num">${fmt(s.sgpa)}</td><td class="num">${fmt(s.cgpa)}</td></tr>`).join("")
      : `<tr><td colspan="4" class="why">No grades loaded yet.</td></tr>`;

    $("courseGroups").innerHTML = r.sems.map((s) => `
      <div class="group">
        <h3><span>${esc(s.name)}</span><span class="sg">SGPA ${fmt(s.sgpa)}</span></h3>
        <table class="course-table">
          <thead><tr><th title="Count in CGPA">✓</th><th>Code</th><th>Course</th><th>Type</th><th class="num">Credits</th><th>Grade</th><th class="num">Points</th></tr></thead>
          <tbody>${s.courses.map((c) => `
            <tr class="${c.include ? "" : "off"} ${/^(Repeated|Left out)/.test(c.why) ? "drop" : ""} ${c.edited ? "edited" : ""}" data-i="${c.i}">
              <td><input type="checkbox" class="inc" ${c.include ? "checked" : ""} ${c.gp == null ? "disabled" : ""}></td>
              <td class="code">${esc(c.code)}</td>
              <td>${esc(c.name)}${c.why ? `<div class="why">${esc(c.why)}</div>` : ""}</td>
              <td class="why">${esc(c.type)}</td>
              <td class="num"><input type="number" class="cr" min="0" step="0.5" value="${c.credits}"><span class="grade-print">${c.credits}</span></td>
              <td><select class="gr">${gradeOptions(c.grade)}</select><span class="grade-print">${esc(c.grade)}</span></td>
              <td class="num">${c.include ? fmt(c.credits * c.gp, 1) : ""}</td>
            </tr>`).join("")}
          </tbody>
        </table>
      </div>`).join("");
  }

  function renderScale() {
    $("scaleEditor").innerHTML = Object.entries(scale).map(([g, p]) => `<label>${esc(g)} <input type="number" step="0.5" min="0" max="10" data-g="${esc(g)}" value="${p}"></label>`).join("");
  }

  function showStatus(html, isErr) {
    const el = $("status");
    el.hidden = !html;
    el.className = "status no-print" + (isErr ? " err" : "");
    el.innerHTML = html || "";
  }

  // ---------- events ----------
  $("courseGroups").addEventListener("change", (ev) => {
    const tr = ev.target.closest("tr[data-i]");
    if (!tr) return;
    const i = +tr.dataset.i;
    const e = (edits[i] = edits[i] || {});
    const orig = scrape.courses[i];
    if (ev.target.classList.contains("inc")) e.include = ev.target.checked;
    if (ev.target.classList.contains("gr")) e.grade = ev.target.value === orig.grade ? null : ev.target.value;
    if (ev.target.classList.contains("cr")) { const v = parseFloat(ev.target.value); e.credits = isNaN(v) || v === orig.credits ? null : v; }
    store.set({ edits });
    render();
  });

  $("scaleEditor").addEventListener("change", (ev) => {
    const g = ev.target.dataset.g; const v = parseFloat(ev.target.value);
    if (g && !isNaN(v)) { scale[g] = v; store.set({ scale }); render(); }
  });
  $("btnScaleReset").onclick = () => { scale = { ...DEFAULT_SCALE }; store.set({ scale }); renderScale(); render(); };
  $("btnReset").onclick = () => { edits = {}; store.set({ edits }); render(); };
  $("btnPrint").onclick = () => window.print();

  $("btnCsv").onclick = () => {
    const r = compute();
    const q = (s) => `"${String(s == null ? "" : s).replace(/"/g, '""')}"`;
    const lines = [["Semester", "Code", "Course", "Type", "Credits", "Grade", "Grade point", "Counted", "Note"].map(q).join(",")];
    r.sems.forEach((s) => s.courses.forEach((c) => lines.push([s.name, c.code, c.name, c.type, c.credits, c.grade, c.gp, c.include ? "yes" : "no", c.why].map(q).join(","))));
    lines.push("");
    lines.push(["Semester", "Credits", "SGPA", "CGPA after"].map(q).join(","));
    r.sems.forEach((s) => lines.push([s.name, s.credits, fmt(s.sgpa), fmt(s.cgpa)].map(q).join(",")));
    lines.push([q("Overall CGPA"), "", "", fmt(r.cgpa)].join(","));
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "cgpa-report.csv"; a.click();
  };

  $("btnPaste").onclick = async () => {
    const courses = CGPAParse.parseText($("pasteBox").value);
    if (!courses.length) {
      showStatus("Couldn't find a grades table in what you pasted. Make sure the copied text includes the header row with <b>Grade</b> and <b>Credits</b> columns.", true);
      return;
    }
    scrape = { url: "pasted", courses, at: Date.now(), tablesUsed: 1 };
    edits = {};
    await store.set({ scrape, edits });
    showStatus("");
    $("pastePanel").open = false;
    $("scrapedAt").textContent = new Date(scrape.at).toLocaleString();
    render();
  };

  ["stuName", "stuRoll"].forEach((id) => $(id).addEventListener("input", () => { info[id] = $(id).value; store.set({ info }); }));

  // ---------- load ----------
  (async () => {
    const s = await store.get(["scrape", "edits", "scale", "info"]);
    scrape = s.scrape || null;
    edits = s.edits || {};
    if (s.scale) scale = s.scale;
    info = s.info || {};
    $("stuName").value = info.stuName || "";
    $("stuRoll").value = info.stuRoll || "";
    renderScale();

    if (!scrape) {
      showStatus("No grades loaded yet. Open your grades page on the IITH portal and click the extension's toolbar button, or paste the grades table below.");
      $("pastePanel").open = true;
    } else if (scrape.error) {
      showStatus("Couldn't read that page: " + esc(scrape.error) + ". Make sure you clicked the button while on the grades page, or paste the table below.", true);
      $("pastePanel").open = true;
      scrape = null;
    } else if (!scrape.courses.length) {
      showStatus(`No grades table found on <b>${esc(scrape.url)}</b> (${scrape.tablesSeen} table(s) checked). Make sure the grades are visible on screen before clicking, or paste the table below.`, true);
      $("pastePanel").open = true;
    } else {
      $("scrapedAt").textContent = new Date(scrape.at).toLocaleString();
    }
    render();
  })();
})();
