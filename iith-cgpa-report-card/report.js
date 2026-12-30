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
  const NON_GRADED = ["S", "U", "AU", "W", "NP", "P", "PP", "X"];
  const EXCLUDE_TYPE = /additional|audit|non[\s-]*credit|extra|minor\s*\(additional\)/i;
  const isPending = (g) => CGPAParse.isPending(g);

  let scrape = null, edits = {}, scale = { ...DEFAULT_SCALE }, info = {};
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = (x, d = 2) => (x == null || isNaN(x) ? "—" : x.toFixed(d));
  const num = (x) => +(+x || 0).toFixed(2);

  // Edits (expected grades, changed credits, ticks) are stored per course, so they survive a re-scan.
  const courseKey = (c) => (c.manual ? "m:" + c.id : (c.code || c.name || "").toUpperCase() + "|" + (c.sem || ""));
  const mergeKey = (c) => (c.code || c.name || "").toUpperCase();

  function baseCourses() {
    // Same course listed twice in one semester (e.g. grades table + registered list): keep the graded one.
    const list = [], at = {};
    ((scrape && scrape.courses) || []).filter((c) => !c.manual).forEach((c) => {
      const k = courseKey(c);
      if (k in at) { if (isPending(list[at[k]].grade) && !isPending(c.grade)) list[at[k]] = c; return; }
      at[k] = list.length; list.push(c);
    });
    return list;
  }

  // ---------- core calculation ----------
  // useEdits=false -> portal grades only. useEdits=true -> includes grades you picked and your other changes.
  function compute(useEdits) {
    const courses = baseCourses().map((c, idx) => {
      const key = courseKey(c);
      const e = (useEdits && edits[key]) || {};
      const pending = !!c.manual || isPending(c.grade);
      const portalGrade = pending ? "" : CGPAParse.normGrade(c.grade);
      const grade = e.grade != null ? e.grade : portalGrade;
      const credits = e.credits != null ? e.credits : c.credits;
      return {
        ...c, key, idx, pending, portalGrade, grade, credits,
        rawMark: pending ? CGPAParse.normGrade(c.grade) : "", // e.g. "I" for incomplete
        projected: pending && !!grade,
        userInclude: e.include,
        edited: e.grade != null || e.credits != null || e.include != null,
      };
    });

    // Repeated courses: only the latest attempt with a grade counts.
    const lastGraded = {};
    courses.forEach((c) => { if (c.code && c.grade in scale) lastGraded[c.code.toUpperCase()] = c.idx; });
    const superseded = (c) => c.code && c.grade in scale && lastGraded[c.code.toUpperCase()] !== c.idx;

    // Semester groups in page order.
    const order = [], groups = {};
    courses.forEach((c) => {
      const k = c.sem || "Courses";
      if (!groups[k]) { groups[k] = []; order.push(k); }
      groups[k].push(c);
    });

    // "This semester" = the semester that's mostly ungraded (ties: the later one on the page).
    // Ungraded courses in other semesters are old results still pending (e.g. an "I" grade).
    let currentSem = null, best = 0;
    order.forEach((k) => {
      const n = groups[k].filter((c) => c.pending).length;
      const f = n / groups[k].length;
      if (n && f >= best) { best = f; currentSem = k; }
    });
    courses.forEach((c) => { c.earlierPending = c.pending && (c.sem || "Courses") !== currentSem; });

    courses.forEach((c) => {
      const gp = scale[c.grade];
      let why = "";
      if (!c.grade) why = c.earlierPending
        ? "Result pending" + (c.rawMark ? " (" + c.rawMark + ")" : "") + " – pick a grade to include it"
        : "Registered, not graded yet – pick a grade to include it";
      else if (gp == null) why = "Graded " + c.grade + " – not counted in CGPA";
      else if (!(c.credits > 0)) why = "0 credits – not counted in CGPA";
      else if (c.type && EXCLUDE_TYPE.test(c.type)) why = "Additional / audit course – not counted in CGPA";
      else if (superseded(c)) why = "Repeated – later attempt counts";
      c.gp = gp;
      c.autoInclude = !why;
      c.include = c.userInclude != null ? (c.userInclude && gp != null && c.credits > 0) : c.autoInclude;
      c.why = c.include ? "" : (c.userInclude === false && c.autoInclude ? "Left out by you" : why);
      c.drop = /^(Repeated|Left out)/.test(c.why);
      // Has a real grade but doesn't count (S/U, AU, Additional, unknown grade, 0 credits).
      c.gradedNotCounted = !c.pending && !c.include && !c.drop && !!c.grade;
    });

    let cumPts = 0, cumCr = 0, earned = 0, done = 0, notCounted = 0;
    const doneSems = new Set();
    const sems = order.map((k) => {
      let pts = 0, cr = 0;
      groups[k].forEach((c) => {
        if (c.include) { pts += c.credits * c.gp; cr += c.credits; }
        if (!superseded(c) && ((c.gp != null && c.gp > 0) || PASS_NO_GP.includes(c.grade))) { earned += c.credits || 0; done++; doneSems.add(k); }
        if (c.gradedNotCounted) notCounted++;
      });
      cumPts += pts; cumCr += cr;
      const label = order.length === 1 && /^Table \d+$/.test(k) ? "All courses" : k;
      return {
        name: k, label, courses: groups[k], credits: cr,
        sgpa: cr ? pts / cr : null, cgpa: cumCr ? cumPts / cumCr : null,
        projected: groups[k].some((c) => c.projected && c.include),
      };
    });
    return { courses, sems, cgpa: cumCr ? cumPts / cumCr : null, counted: cumCr, earned, done, doneSems: doneSems.size, notCounted, currentSem };
  }

  // ---------- rendering ----------
  function gradeOptions(current, pending) {
    const opts = Object.keys(scale).concat(NON_GRADED.filter((g) => !(g in scale)));
    if (current && !opts.includes(current)) opts.unshift(current);
    const blank = `<option value=""${!current ? " selected" : ""}>${pending ? "pick grade" : "—"}</option>`;
    return blank + opts.map((g) => `<option value="${esc(g)}"${g === current ? " selected" : ""}>${esc(g)}</option>`).join("");
  }

  function courseRow(c) {
    const cls = [c.include ? "" : "off", c.drop ? "drop" : "", c.edited ? "edited" : "", c.pending ? "pending" : "", c.projected ? "projected" : ""].join(" ");
    const codeCell = esc(c.code);
    const nameCell = esc(c.name);
    const tag = c.earlierPending ? `<span class="tag warn">result pending</span>`
      : c.pending ? `<span class="tag ghost">registered</span>`
      : c.gradedNotCounted ? `<span class="tag ghost">not in CGPA</span>` : "";
    return `
      <tr class="${cls}" data-key="${esc(c.key)}">
        <td><input type="checkbox" class="inc" ${c.include ? "checked" : ""} ${c.gp == null ? "disabled" : ""}></td>
        <td class="code">${codeCell}</td>
        <td>${nameCell} ${tag}${c.why ? `<div class="why">${esc(c.why)}</div>` : ""}</td>
        <td class="why">${esc(c.type)}</td>
        <td class="num"><input type="number" class="cr" min="0" step="0.5" value="${c.credits}"><span class="grade-print">${c.credits}</span></td>
        <td><select class="gr">${gradeOptions(c.grade, c.pending)}</select><span class="grade-print">${c.grade ? esc(c.grade) + (c.projected ? "*" : "") : "—"}</span></td>
        <td class="num">${c.include ? fmt(c.credits * c.gp, 1) : ""}</td>
      </tr>`;
  }

  function render() {
    const r = compute(true);
    const pendingList = r.courses.filter((c) => c.pending && !c.earlierPending);
    const picked = pendingList.filter((c) => c.include);
    const older = r.courses.filter((c) => c.earlierPending);

    $("cgpa").textContent = fmt(r.cgpa);
    $("cgpaExact").textContent = r.cgpa != null ? "exact " + fmt(r.cgpa, 4) : "";
    $("credCounted").textContent = r.counted ? num(r.counted) : "—";
    const now = compute(false); // portal grades only: what's actually completed
    $("credEarned").textContent = r.courses.length ? num(now.earned) : "—";
    const has = r.courses.length > 0;
    const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
    $("nDone").textContent = has ? now.done : "—";
    $("doneSems").textContent = has ? "completed in " + plural(now.doneSems, "semester") : "completed";
    $("doneSems").title = now.notCounted ? now.notCounted + " of them graded S/U/AU etc. – not in CGPA" : "";
    $("nOlder").textContent = has ? older.length : "—";
    $("nOlder").parentElement.classList.toggle("warn", older.length > 0);
    $("nPending").textContent = has ? pendingList.length : "—";
    $("pendingCr").textContent = pendingList.length
      ? "ungraded · " + num(pendingList.reduce((t, c) => t + (c.credits || 0), 0)) + " credits"
      : has ? "no ungraded courses" : "ungraded courses";
    $("pendingIncl").textContent = pendingList.length ? picked.length + " included in CGPA" : "";
    $("pendingCr").title = r.currentSem ? "This semester: " + r.currentSem : "";

    $("semBody").innerHTML = r.sems.length
      ? r.sems.map((s) => `<tr><td>${esc(s.label)}</td><td class="num">${num(s.credits)}</td><td class="num">${fmt(s.sgpa)}</td><td class="num">${fmt(s.cgpa)}</td></tr>`).join("")
      : `<tr><td colspan="4" class="why">No grades loaded yet.</td></tr>`;

    $("courseGroups").innerHTML = r.sems.map((s) => `
      <div class="group" data-sem="${esc(s.name)}">
        <h3><span>${esc(s.label)}</span><span class="sg">SGPA ${fmt(s.sgpa)}</span></h3>
        <table class="course-table">
          <thead><tr><th title="Count in CGPA">✓</th><th>Code</th><th>Course</th><th>Type</th><th class="num">Credits</th><th>Grade</th><th class="num">Points</th></tr></thead>
          <tbody>${s.courses.map(courseRow).join("")}</tbody>
        </table>
      </div>`).join("");

    $("projBar").hidden = !r.courses.length;
    $("btnFill").disabled = !pendingList.length;
  }

  function renderScale() {
    $("scaleEditor").innerHTML = Object.entries(scale).map(([g, p]) => `<label>${esc(g)} <input type="number" step="0.5" min="0" max="10" data-g="${esc(g)}" value="${p}"></label>`).join("");
    $("fillGrade").innerHTML = Object.keys(scale).map((g) => `<option${g === "B" ? " selected" : ""}>${esc(g)}</option>`).join("");
  }

  function showStatus(html, isErr) {
    const el = $("status");
    el.hidden = !html;
    el.className = "status no-print" + (isErr ? " err" : "");
    el.innerHTML = html || "";
  }

  const saveEdits = () => store.set({ edits });
  const saveScrape = () => store.set({ scrape });
  const findCourse = (key) => ((scrape && scrape.courses) || []).find((c) => courseKey(c) === key);

  function cleanEdit(key) {
    const e = edits[key];
    if (e && e.grade == null && e.credits == null && e.include == null) delete edits[key];
  }

  // ---------- events ----------
  $("courseGroups").addEventListener("change", (ev) => {
    const tr = ev.target.closest("tr[data-key]");
    if (!tr) return;
    const key = tr.dataset.key;
    const orig = findCourse(key);
    if (!orig) return;
    const t = ev.target;

    const e = (edits[key] = edits[key] || {});
    const portalGrade = orig.manual || isPending(orig.grade) ? "" : CGPAParse.normGrade(orig.grade);
    if (t.classList.contains("inc")) e.include = t.checked;
    if (t.classList.contains("gr")) e.grade = t.value === portalGrade ? null : t.value;
    if (t.classList.contains("cr")) {
      const v = parseFloat(t.value);
      e.credits = isNaN(v) || v === orig.credits ? null : v;
    }
    cleanEdit(key);
    saveEdits();
    render();
  });

  $("btnFill").onclick = () => {
    const g = $("fillGrade").value;
    compute(true).courses.forEach((c) => {
      if (c.pending && !c.grade) { edits[c.key] = edits[c.key] || {}; edits[c.key].grade = g; }
    });
    saveEdits(); render();
  };

  $("btnClearProj").onclick = () => {
    compute(true).courses.forEach((c) => {
      if (c.pending && edits[c.key]) { edits[c.key].grade = null; cleanEdit(c.key); }
    });
    saveEdits(); render();
  };

  $("scaleEditor").addEventListener("change", (ev) => {
    const g = ev.target.dataset.g; const v = parseFloat(ev.target.value);
    if (g && !isNaN(v)) { scale[g] = v; store.set({ scale }); render(); }
  });
  $("btnScaleReset").onclick = () => { scale = { ...DEFAULT_SCALE }; store.set({ scale }); renderScale(); render(); };

  $("btnReset").onclick = () => {
    if (!confirm("Undo all grades you picked and other changes?")) return;
    edits = {};
    saveEdits(); render();
  };
  $("btnPrint").onclick = () => window.print();

  $("btnCsv").onclick = () => {
    const r = compute(true);
    const q = (s) => `"${String(s == null ? "" : s).replace(/"/g, '""')}"`;
    const lines = [["Semester", "Code", "Course", "Type", "Credits", "Grade", "Status", "Grade point", "Counted", "Note"].map(q).join(",")];
    r.sems.forEach((s) => s.courses.forEach((c) => lines.push(
      [s.label, c.code, c.name, c.type, c.credits, c.grade, c.projected ? "picked by you" : c.pending ? "registered" : "graded", c.gp, c.include ? "yes" : "no", c.why].map(q).join(","))));
    lines.push("");
    lines.push(["Semester", "Credits", "SGPA", "CGPA after"].map(q).join(","));
    r.sems.forEach((s) => lines.push([s.label, s.credits, fmt(s.sgpa), fmt(s.cgpa)].map(q).join(",")));
    lines.push([q("CGPA"), "", "", fmt(r.cgpa)].join(","));
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "cgpa-report.csv"; a.click();
  };

  ["stuName", "stuRoll"].forEach((id) => $(id).addEventListener("input", () => { info[id] = $(id).value; store.set({ info }); }));

  // ---------- load ----------
  (async () => {
    const s = await store.get(["scrape", "edits", "scale", "info", "notice"]);
    scrape = s.scrape || null;
    edits = s.edits || {};
    if (s.scale) scale = s.scale;
    info = s.info || {};
    $("stuName").value = info.stuName || "";
    $("stuRoll").value = info.stuRoll || "";
    renderScale();

    const n = s.notice;
    if (n && n.error) {
      showStatus("Couldn't read that page: " + esc(n.error) + ". Make sure you clicked the button while on the grades page.", true);
    } else if (n && n.kind === "none") {
      showStatus(`No course table found on <b>${esc(n.url)}</b> (${n.tablesSeen} table(s) checked). Make sure the courses are on screen before clicking.` +
        (scrape ? " Showing your previously loaded grades." : ""), true);
    } else if (n && n.kind === "added") {
      showStatus(`Added ${n.n} registered course(s) from this page` + (n.skipped ? ` (${n.skipped} were already here)` : "") + ". Pick a grade for any you want to include.");
    } else if (n && n.kind === "replaced" && n.kept) {
      showStatus(`Grades updated. Kept ${n.kept} registered course(s) that this page doesn't list.`);
    }
    if (n) store.set({ notice: null }); // show each notice once

    if (!scrape || !(scrape.courses || []).length) {
      if (!n) showStatus("No grades loaded yet. Open your grades page on the IITH portal and click the extension's toolbar button.");
    } else {
      $("scrapedAt").textContent = new Date(scrape.at).toLocaleString();
    }
    render();
  })();
})();
