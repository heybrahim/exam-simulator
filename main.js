/* Exam Simulator for Obsidian
 * Timed mock exams from a Markdown question pool, written attempts as notes, spaced repetition per task.
 *
 * Pool note (frontmatter `type: exam-pool`):
 *   # Exam: <name>                -> one exam (e.g. a past paper)
 *   ## 1. <task title>            -> task = one page; text below = task stem (Markdown, images, ![[file.pdf#page=2]])
 *   ### Question 1.1 [5]          -> question worth 5 points; text below = question text
 *   ### Question 1.2 [10] {code}  -> monospace answer box, Tab inserts 4 spaces
 *   %% comments %% are hidden during the exam.
 * Optional frontmatter: order (position in the overview), hide_exams (comma-separated title prefixes to hide), aids (allowed aids shown at start).
 * Per exam: a line "Aids: ..." directly below "# Exam:" overrides the pool aids for that exam.
 * German keywords (type: klausurpool, # Klausur:, modul, klausur_punkte, min_pro_punkt, ausgabe, reihenfolge, ausblenden, hilfsmittel) are accepted as well.
 *
 * Grading: fill in "Points earned: <n>" under every question of the attempt note (by hand or with an AI assistant).
 * Review schedule per task: < 70 % -> next day, 70-89 % -> +3 days, >= 90 % -> +7 days, twice in a row >= 95 % -> +14 days.
 */
const {
  Plugin, ItemView, Modal, Notice, FuzzySuggestModal, MarkdownRenderer,
  TFile, normalizePath, PluginSettingTab, Setting, moment
} = require("obsidian");

const VIEW_TYPE = "exam-simulator-exam";
const DASH_TYPE = "exam-simulator-dashboard";
const DEFAULTS = { language: "auto", minPerPoint: 1, warnMinutes: 5, collapseSidebars: true, outFolder: "" };
const DAY = 86400000;

/* ---------- i18n ---------- */
const STR = {
  en: {
    appName: "Exam Simulator",
    dashTitle: "Exam Simulator: overview",
    noExam: "No exam running. Open the overview with the command \"Open overview\".",
    page: (a, b) => `Page ${a} of ${b}`,
    timeLeft: "Time left",
    aidsLabel: "Allowed aids: ",
    submitExam: "Submit exam",
    overview: "Overview",
    legend: "green = answered · yellow = partly · ⚑ = flagged",
    pointsShort: "pts",
    taskHead: (t, p) => `${t} (${p} points)`,
    qHead: (t, p) => `${t} [Max. points: ${p}]`,
    answer: "Answer:",
    lines: n => `${n} lines`,
    words: (w, c) => `${w} words · ${c} characters`,
    flagTask: " Flag task",
    back: "‹ Back",
    next: "Next ›",
    toSubmit: "Go to submission",
    cancel: "Back",
    confirmSubmitTitle: "Submit exam for good?",
    confirmSubmitText: (o, t, f, l) => `Unanswered questions: ${o} of ${t}\nFlagged tasks: ${f}\nTime left: ${l}\nAfter submitting, no more changes are possible.`,
    confirmSubmitOk: "Submit",
    timeUp: "Time is up. The exam was submitted automatically.",
    openRunning: "Open running exam",
    refresh: "Refresh",
    rule: "Mastered = last attempt ≥ 95 %. Next review: < 70 % tomorrow · 70–89 % +3 days · ≥ 90 % +7 days · twice ≥ 95 % +14 days.",
    noPool: "No pool note found (frontmatter type: exam-pool).",
    kpi: (n, s, d, nv, u) => `${n} tasks · ${s} mastered (≥ 95 %) · ${d} due · ${nv} never practised · ${u} ungraded`,
    startReview: p => `Start review (${p} pts)`,
    startExam: "Start full exam",
    singleTask: "Single task",
    openPool: "Open pool",
    toGrade: "Still to grade: ",
    cols: ["Exam", "Task", "Pts", "Attempts", "Last %", "Best %", "Due", "Status"],
    today: "today",
    stNever: "never practised", stUngraded: "ungraded", stDue: "due", stMastered: "mastered", stPractise: "practise",
    setLang: "Language", setLangDesc: "Language of the exam screen and of new attempt notes.",
    langAuto: "Automatic (Obsidian language)",
    setMpp: "Minutes per point (default)", setMppDesc: "Time limit = points × this value. Frontmatter minutes_per_point in the pool note takes priority.",
    setWarn: "Warning (minutes before the end)",
    setCollapse: "Collapse sidebars when an exam starts",
    setOut: "Attempts folder (overrides all pools)", setOutDesc: "Empty = frontmatter output of the pool note, otherwise a folder \"Attempts\" next to the pool note.",
    cmdDash: "Open overview (all pools)", cmdReview: "Start review (due and weak tasks)", cmdExam: "Start full exam", cmdTask: "Start single task",
    cmdResume: "Open running exam", cmdAbort: "Abort running exam (attempt stays saved)",
    noRunning: "No exam running.",
    abortTitle: "Abort exam?", abortText: "The attempt stays in its note with status: aborted and is not counted.", abortOk: "Abort",
    expiredOnLoad: "Exam Simulator: time had run out, the exam was submitted automatically.",
    runningOnLoad: (t, l) => `Exam Simulator: exam "${t}" is running, ${l} left. Command "Open running exam".`,
    alreadyRunning: "An exam is already running. Submit or abort it first.",
    choosePool: "Choose a pool", chooseExam: "Choose an exam", chooseTask: "Choose a task",
    noQuestions: "The pool has no questions in the format ### Question 1.1 [points].",
    tasksPts: (n, p, m) => `${n} tasks · ${p} pts · ${m} min`,
    ptsMin: (p, m) => `${p} pts · ${m} min`,
    noTasks: "No tasks in this pool.", nothing: "Nothing to select.",
    reviewTitle: (d, n) => `Review ${d} (${n} due)`,
    startText: (n, p, m, a) => `${n} task(s) · ${p} points · time limit ${m} min\n${a ? "Allowed aids: " + a : "No aids."} The clock keeps running even if you close the tab or Obsidian.\nThe exam is submitted automatically when the time is up.`,
    startOk: "Start exam",
    submitted: p => `Submitted. Grade the attempt in ${p}: fill in "Points earned" under every question.`,
    writeErr: "Exam Simulator: the attempt could not be saved, see the developer console.",
    attemptTitle: "Attempt",
    gradingCallout: p => `Fill in a number after "Points earned:" for every question and a reason after "Comment:". Then set points, percent and status: graded in the frontmatter. You can do this yourself or ask an AI assistant, e.g. "grade ${p}".`,
    grading: "Grading",
    flagged: "*flagged*",
    unanswered: (o, t) => `Unanswered: ${o} of ${t}`,
    defaultFolder: "Attempts",
    tags: "[exam]"
  },
  de: {
    appName: "Exam Simulator",
    dashTitle: "Exam Simulator: Übersicht",
    noExam: "Keine laufende Klausur. Übersicht öffnen mit dem Befehl „Übersicht öffnen“.",
    page: (a, b) => `Seite ${a} von ${b}`,
    timeLeft: "Verbleibende Zeit",
    aidsLabel: "Erlaubte Hilfsmittel: ",
    submitExam: "Klausur abgeben",
    overview: "Übersicht",
    legend: "grün = beantwortet · gelb = teilweise · ⚑ = markiert",
    pointsShort: "P",
    taskHead: (t, p) => `${t} (${p} Punkte)`,
    qHead: (t, p) => `${t} [Erreichbare Punkte: ${p}]`,
    answer: "Antwort:",
    lines: n => `${n} Zeilen`,
    words: (w, c) => `${w} Wörter · ${c} Zeichen`,
    flagTask: " Aufgabe markieren",
    back: "‹ Zurück",
    next: "Weiter ›",
    toSubmit: "Zur Abgabe",
    cancel: "Zurück",
    confirmSubmitTitle: "Klausur endgültig abgeben?",
    confirmSubmitText: (o, t, f, l) => `Unbeantwortete Fragen: ${o} von ${t}\nMarkierte Aufgaben: ${f}\nVerbleibende Zeit: ${l}\nNach der Abgabe sind keine Änderungen mehr möglich.`,
    confirmSubmitOk: "Endgültig abgeben",
    timeUp: "Bearbeitungszeit abgelaufen. Die Klausur wurde automatisch abgegeben.",
    openRunning: "Laufende Klausur öffnen",
    refresh: "Aktualisieren",
    rule: "Sitzt = letzter Versuch ≥ 95 %. Wiederholung: < 70 % morgen · 70–89 % +3 Tage · ≥ 90 % +7 Tage · zweimal ≥ 95 % +14 Tage.",
    noPool: "Keine Pool-Notiz gefunden (frontmatter type: exam-pool oder klausurpool).",
    kpi: (n, s, d, nv, u) => `${n} Aufgaben · ${s} sitzen (≥ 95 %) · ${d} fällig · ${nv} nie geübt · ${u} unbewertet`,
    startReview: p => `Wiederholung starten (${p} P)`,
    startExam: "Ganze Klausur starten",
    singleTask: "Einzelaufgabe",
    openPool: "Pool öffnen",
    toGrade: "Noch bewerten: ",
    cols: ["Klausur", "Aufgabe", "P", "Versuche", "letzter %", "bester %", "fällig", "Status"],
    today: "heute",
    stNever: "nie geübt", stUngraded: "unbewertet", stDue: "fällig", stMastered: "sitzt", stPractise: "üben",
    setLang: "Sprache", setLangDesc: "Sprache der Klausuransicht und neuer Versuchsnotizen.",
    langAuto: "Automatisch (Obsidian-Sprache)",
    setMpp: "Minuten pro Punkt (Standard)", setMppDesc: "Bearbeitungszeit = Punkte × Wert. Frontmatter min_pro_punkt bzw. minutes_per_point in der Pool-Notiz hat Vorrang.",
    setWarn: "Warnung (Minuten vor Ende)",
    setCollapse: "Seitenleisten beim Start einklappen",
    setOut: "Ordner für Versuche (überschreibt alle Pools)", setOutDesc: "Leer = Frontmatter ausgabe bzw. output der Pool-Notiz, sonst Ordner „Versuche“ neben der Pool-Notiz.",
    cmdDash: "Übersicht öffnen (alle Pools)", cmdReview: "Wiederholung starten (fällige und schwache Aufgaben)", cmdExam: "Ganze Klausur starten", cmdTask: "Einzelaufgabe starten",
    cmdResume: "Laufende Klausur öffnen", cmdAbort: "Laufende Klausur abbrechen (Versuch bleibt gespeichert)",
    noRunning: "Keine laufende Klausur.",
    abortTitle: "Klausur abbrechen?", abortText: "Der Versuch bleibt mit status: abgebrochen in der Versuchsnotiz und zählt nicht.", abortOk: "Abbrechen",
    expiredOnLoad: "Exam Simulator: Zeit war abgelaufen, Klausur automatisch abgegeben.",
    runningOnLoad: (t, l) => `Exam Simulator: Laufende Klausur „${t}“, Restzeit ${l}. Befehl „Laufende Klausur öffnen“.`,
    alreadyRunning: "Es läuft bereits eine Klausur. Erst abgeben oder abbrechen.",
    choosePool: "Pool wählen", chooseExam: "Klausur wählen", chooseTask: "Aufgabe wählen",
    noQuestions: "Der Pool enthält keine Fragen im Format ### Frage 1.1 [Punkte].",
    tasksPts: (n, p, m) => `${n} Aufgaben · ${p} P · ${m} Min.`,
    ptsMin: (p, m) => `${p} P · ${m} Min.`,
    noTasks: "Keine Aufgaben im Pool.", nothing: "Nichts auszuwählen.",
    reviewTitle: (d, n) => `Wiederholung ${d} (${n} fällig)`,
    startText: (n, p, m, a) => `${n} Aufgabe(n) · ${p} Punkte · Bearbeitungszeit ${m} Min.\n${a ? "Erlaubte Hilfsmittel: " + a : "Keine Hilfsmittel."} Die Zeit läuft weiter, auch wenn du den Tab oder Obsidian schließt.\nBei Ablauf wird automatisch abgegeben.`,
    startOk: "Klausur beginnen",
    submitted: p => `Abgegeben. Bewerten in ${p}: bei jeder Frage „Erreichte Punkte“ eintragen.`,
    writeErr: "Exam Simulator: Versuch konnte nicht gespeichert werden, siehe Entwicklerkonsole.",
    attemptTitle: "Versuch",
    gradingCallout: p => `Bei jeder Frage hinter „Erreichte Punkte:“ eine Zahl und hinter „Kommentar:“ den Grund eintragen, oben punkte, prozent und status: bewertet setzen. Selbst oder mit einem KI-Assistenten, z. B. „prüfen ${p}“.`,
    grading: "Bewertung",
    flagged: "*markiert*",
    unanswered: (o, t) => `Unbeantwortet: ${o} von ${t}`,
    defaultFolder: "Versuche",
    tags: "[klausur]"
  }
};
let LANG = "en";
function T(k, ...a) { const v = (STR[LANG] && STR[LANG][k] !== undefined) ? STR[LANG][k] : STR.en[k]; return typeof v === "function" ? v(...a) : v; }
function resolveLang(setting) {
  if (setting === "en" || setting === "de") return setting;
  let loc = "en";
  try { loc = (moment && moment.locale && moment.locale()) || window.localStorage.getItem("language") || "en"; } catch (e) { }
  return String(loc).toLowerCase().startsWith("de") ? "de" : "en";
}

/* Attempt-note vocabulary: written in the current language, read in both. */
const ATT = {
  en: { type: "exam-attempt", running: "running", submitted: "submitted", aborted: "aborted", graded: "graded", earned: "Points earned:", comment: "Comment:", pointsWord: "points",
    keys: { pool: "pool", exam: "exam", mode: "mode", start: "start", end: "submitted_at", auto: "auto_submitted", plan: "time_limit_min", used: "time_used_min", max: "points_max", got: "points", pct: "percent", module: "module" } },
  de: { type: "versuch", running: "laufend", submitted: "abgegeben", aborted: "abgebrochen", graded: "bewertet", earned: "Erreichte Punkte:", comment: "Kommentar:", pointsWord: "Punkte",
    keys: { pool: "pool", exam: "klausur", mode: "modus", start: "start", end: "abgabe", auto: "automatisch_abgegeben", plan: "zeit_soll_min", used: "zeit_ist_min", max: "punkte_max", got: "punkte", pct: "prozent", module: "modul" } }
};
const ATTEMPT_TYPES = ["exam-attempt", "versuch"];
const POOL_TYPES = ["exam-pool", "klausurpool"];
const SKIP_STATUS = ["running", "aborted", "laufend", "abgebrochen"];

/* ---------- helpers ---------- */
function pad(n) { return String(n).padStart(2, "0"); }
function fmtDate(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function fmtDay(ts) { const d = new Date(ts); return LANG === "de" ? `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.` : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function startOfDay(ts) { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }
function parseDate(s) {
  const m = String(s || "").match(/(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)).getTime() : null;
}
function fmtClock(ms) {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000);
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}
function stripComments(md) { return String(md || "").replace(/%%[\s\S]*?%%/g, "").trim(); }
function sanitize(s) { return s.replace(/[\\/:*?"<>|#^\[\]]/g, "").replace(/\s+/g, " ").trim(); }
function num(v, d) { const n = parseFloat(String(v ?? "").replace(",", ".")); return isNaN(n) ? d : n; }
/* Append text to el, turning http(s) URLs into clickable links. */
function linkify(el, text) {
  const parts = String(text || "").split(/(https?:\/\/[^\s)>\]]+)/);
  for (const part of parts) {
    if (/^https?:\/\//.test(part)) {
      const a = el.createEl("a", { text: part, href: part, cls: "external-link" });
      a.setAttr("target", "_blank"); a.setAttr("rel", "noopener");
    } else if (part) el.appendText(part);
  }
  return el;
}
function aidsOf(tasks, poolAids) {
  const set = [...new Set(tasks.map(t => t.examAids || poolAids || "").filter(Boolean))];
  return set.join(" / ");
}
function pick(fm, ...keys) { for (const k of keys) if (fm[k] !== undefined && fm[k] !== null && String(fm[k]) !== "") return fm[k]; return undefined; }

function parseFrontmatter(content) {
  const fm = {};
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { fm, body: content };
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i > 0) fm[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  }
  return { fm, body: content.slice(m[0].length) };
}

/* ---------- pool parser ---------- */
function parsePool(content, fallbackTitle) {
  const { fm, body } = parseFrontmatter(content);
  const exams = [];
  let exam = null, task = null, q = null, inComment = false;
  const codeDefault = String(pick(fm, "answer", "antwort") || "").toLowerCase() === "code";
  const pushText = line => { if (q) q.text.push(line); else if (task) task.stem.push(line); };
  for (const line of body.split(/\r?\n/)) {
    const toggles = (line.match(/%%/g) || []).length;
    if (inComment) { if (toggles % 2 === 1) inComment = false; pushText(line); continue; }
    let h;
    if ((h = line.match(/^#\s+(?:(?:Exam|Klausur):\s*)?(.+?)\s*$/i))) {
      exam = { title: h[1], tasks: [] }; exams.push(exam); task = null; q = null; continue;
    }
    if ((h = line.match(/^##\s+(.+?)\s*$/))) {
      if (!exam) { exam = { title: pick(fm, "title", "titel") || fallbackTitle, tasks: [] }; exams.push(exam); }
      task = { title: h[1], examTitle: exam.title, stem: [], questions: [] }; exam.tasks.push(task); q = null; continue;
    }
    if ((h = line.match(/^###\s+(.+?)\s*\[(\d+(?:[.,]\d+)?)\]\s*(\{code\})?\s*$/))) {
      if (!task) continue;
      q = { title: h[1], points: num(h[2], 0), code: !!h[3] || codeDefault, text: [] };
      task.questions.push(q); continue;
    }
    if (exam && !task && (h = line.match(/^(?:Aids|Hilfsmittel)\s*:\s*(.+?)\s*$/i))) { exam.aids = h[1]; continue; }
    if (toggles % 2 === 1) inComment = true;
    pushText(line);
  }
  for (const e of exams) {
    e.tasks = e.tasks.filter(t => t.questions.length);
    for (const t of e.tasks) {
      t.stem = t.stem.join("\n").trim();
      for (const qq of t.questions) qq.text = qq.text.join("\n").trim();
      t.points = t.questions.reduce((a, b) => a + b.points, 0);
      t.key = `${e.title}::${t.title}`;
      t.examAids = e.aids || "";
    }
    e.points = e.tasks.reduce((a, b) => a + b.points, 0);
  }
  return { fm, exams: exams.filter(e => e.tasks.length) };
}

/* ---------- attempt parser (both languages) ---------- */
function parseAttempt(content) {
  const { fm, body } = parseFrontmatter(content);
  const tasks = [];
  let cur = null;
  for (const line of body.split(/\r?\n/)) {
    let m;
    if ((m = line.match(/^##\s+(.+?)\s*\((\d+(?:[.,]\d+)?)\s*(?:Punkte|points?)\)\s*$/i))) {
      cur = { title: m[1], max: num(m[2], 0), got: 0, graded: 0, questions: 0, key: null }; tasks.push(cur); continue;
    }
    if (!cur) continue;
    if ((m = line.match(/(?:xs|eva)-id:\s*(.+?)\s*%%/))) { cur.key = m[1]; continue; }
    if (/^###\s+/.test(line)) { cur.questions++; continue; }
    if ((m = line.match(/^(?:Erreichte Punkte|Points earned):\s*(\d+(?:[.,]\d+)?)\s*$/i))) { cur.got += num(m[1], 0); cur.graded++; }
  }
  for (const t of tasks) {
    if (!t.key) t.key = `${pick(fm, "exam", "klausur") || ""}::${t.title}`;
    t.isGraded = t.questions > 0 && t.graded >= t.questions;
    t.pct = t.max ? Math.round((t.got / t.max) * 100) : 0;
  }
  return { fm, tasks };
}

function nextDue(history) {
  if (!history.length) return null;
  const last = history[history.length - 1], prev = history[history.length - 2];
  let days;
  if (last.pct < 70) days = 1;
  else if (last.pct < 90) days = 3;
  else if (last.pct >= 95 && prev && prev.pct >= 95) days = 14;
  else days = 7;
  return startOfDay(last.date) + days * DAY;
}

/* ---------- modals ---------- */
class PickModal extends FuzzySuggestModal {
  constructor(app, items, label, onPick, placeholder) {
    super(app); this.items = items; this.label = label; this.onPick = onPick;
    if (placeholder) this.setPlaceholder(placeholder);
  }
  getItems() { return this.items; }
  getItemText(i) { return this.label(i); }
  onChooseItem(i) { this.onPick(i); }
}

class ConfirmModal extends Modal {
  constructor(app, title, text, okLabel, onOk) { super(app); this.t = title; this.x = text; this.ok = okLabel; this.onOk = onOk; }
  onOpen() {
    const { contentEl } = this;
    contentEl.addClass("xs-modal");
    contentEl.createEl("h3", { text: this.t });
    for (const p of this.x.split("\n")) linkify(contentEl.createEl("p"), p);
    const row = contentEl.createDiv("xs-modal-buttons");
    row.createEl("button", { text: T("cancel") }).onclick = () => this.close();
    const b = row.createEl("button", { text: this.ok, cls: "mod-cta" });
    b.onclick = () => { this.close(); this.onOk(); };
  }
  onClose() { this.contentEl.empty(); }
}

/* ---------- exam view ---------- */
class ExamView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.saveTimer = null; }
  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return T("appName"); }
  getIcon() { return "timer"; }
  async onOpen() {
    this.containerEl.children[1].addClass("xs-root");
    this.registerInterval(window.setInterval(() => this.tick(), 1000));
    this.render();
  }
  async onClose() { await this.plugin.persist(true); }
  get st() { return this.plugin.state; }

  tick() {
    const st = this.st;
    if (!st || st.submitted) return;
    const left = st.endAt - Date.now();
    if (this.clockEl) {
      this.clockEl.setText(fmtClock(left));
      this.clockEl.toggleClass("xs-warn", left <= this.plugin.settings.warnMinutes * 60000);
    }
    if (left <= 0) {
      new Notice(T("timeUp"), 8000);
      this.plugin.submit(true);
    }
  }

  render() {
    const root = this.containerEl.children[1];
    root.empty();
    const st = this.st;
    if (!st) { root.createDiv({ cls: "xs-empty", text: T("noExam") }); return; }
    const top = root.createDiv("xs-top");
    const brand = top.createDiv("xs-brand");
    brand.createDiv({ cls: "xs-logo", text: T("appName") });
    brand.createDiv({ cls: "xs-title", text: `${st.module ? st.module + " · " : ""}${st.title}` });
    if (st.aids) linkify(brand.createDiv({ cls: "xs-aids" }), T("aidsLabel") + st.aids);
    top.createDiv("xs-mid").createDiv({ cls: "xs-page", text: T("page", st.current + 1, st.tasks.length) });
    const right = top.createDiv("xs-right");
    const timeBox = right.createDiv("xs-timebox");
    timeBox.createDiv({ cls: "xs-timelabel", text: T("timeLeft") });
    this.clockEl = timeBox.createDiv({ cls: "xs-clock", text: fmtClock(st.endAt - Date.now()) });
    right.createEl("button", { cls: "xs-submit", text: T("submitExam") }).onclick = () => this.confirmSubmit();

    const main = root.createDiv("xs-main");
    const nav = main.createDiv("xs-nav");
    nav.createDiv({ cls: "xs-navhead", text: T("overview") });
    st.tasks.forEach((t, ti) => {
      const answered = t.questions.filter((_, qi) => (st.answers[`${ti}.${qi}`] || "").trim()).length;
      const cls = ["xs-navitem"];
      if (ti === st.current) cls.push("is-current");
      if (answered === t.questions.length) cls.push("is-done"); else if (answered > 0) cls.push("is-partial");
      if (st.flags[ti]) cls.push("is-flagged");
      const it = nav.createDiv({ cls: cls.join(" ") });
      it.createSpan({ cls: "xs-navno", text: String(ti + 1) });
      it.createSpan({ cls: "xs-navtxt", text: t.title.replace(/^\d+\.\s*/, "") });
      it.createSpan({ cls: "xs-navpts", text: `${t.points} ${T("pointsShort")}` });
      it.onclick = () => this.go(ti);
    });
    nav.createDiv({ cls: "xs-legend", text: T("legend") });

    const page = main.createDiv("xs-page-body");
    const t = st.tasks[st.current];
    page.createDiv({ cls: "xs-taskhead", text: T("taskHead", t.title, t.points) });
    if (stripComments(t.stem)) this.md(stripComments(t.stem), page.createDiv("xs-stem"));
    t.questions.forEach((q, qi) => {
      const key = `${st.current}.${qi}`;
      const box = page.createDiv("xs-question");
      box.createDiv({ cls: "xs-qhead", text: T("qHead", q.title, q.points) });
      if (stripComments(q.text)) this.md(stripComments(q.text), box.createDiv("xs-qtext"));
      box.createDiv({ cls: "xs-alabel", text: T("answer") });
      const ta = box.createEl("textarea", { cls: "xs-answer" + (q.code ? " xs-code" : "") });
      ta.value = st.answers[key] || "";
      ta.spellcheck = false;
      const cnt = box.createDiv({ cls: "xs-count" });
      const upd = () => {
        const w = ta.value.trim() ? ta.value.trim().split(/\s+/).length : 0;
        cnt.setText(q.code ? T("lines", ta.value.split("\n").length) : T("words", w, ta.value.length));
        ta.setCssStyles({ height: "auto" });
        ta.setCssStyles({ height: Math.max(q.code ? 260 : 140, ta.scrollHeight + 4) + "px" });
      };
      if (q.code) ta.addEventListener("keydown", ev => {
        if (ev.key === "Tab") {
          ev.preventDefault();
          const s = ta.selectionStart, e = ta.selectionEnd;
          ta.value = ta.value.slice(0, s) + "    " + ta.value.slice(e);
          ta.selectionStart = ta.selectionEnd = s + 4;
          ta.dispatchEvent(new Event("input"));
        }
      });
      ta.addEventListener("input", () => { st.answers[key] = ta.value; upd(); this.scheduleSave(); });
      ta.addEventListener("blur", () => window.setTimeout(() => this.refreshNav(), 50));
      window.setTimeout(upd, 0);
    });

    const foot = page.createDiv("xs-foot");
    const flagLbl = foot.createEl("label", { cls: "xs-flag" });
    const cb = flagLbl.createEl("input", { type: "checkbox" });
    cb.checked = !!st.flags[st.current];
    flagLbl.appendText(T("flagTask"));
    cb.onchange = () => { st.flags[st.current] = cb.checked; this.scheduleSave(); this.refreshNav(); };
    const btns = foot.createDiv("xs-navbtns");
    const prev = btns.createEl("button", { text: T("back") });
    prev.disabled = st.current === 0;
    prev.onclick = () => this.go(st.current - 1);
    if (st.current < st.tasks.length - 1) btns.createEl("button", { text: T("next"), cls: "mod-cta" }).onclick = () => this.go(st.current + 1);
    else btns.createEl("button", { text: T("toSubmit"), cls: "mod-cta" }).onclick = () => this.confirmSubmit();
  }

  md(text, el) {
    const src = this.st.poolPath || "";
    if (MarkdownRenderer.render) MarkdownRenderer.render(this.app, text, el, src, this);
    else MarkdownRenderer.renderMarkdown(text, el, src, this);
  }
  refreshNav() {
    const a = document.activeElement;
    if (a && a.classList && a.classList.contains("xs-answer")) return;
    const pb0 = this.containerEl.querySelector(".xs-page-body");
    const scroll = pb0 ? pb0.scrollTop : 0;
    this.render();
    const pb = this.containerEl.querySelector(".xs-page-body");
    if (pb) pb.scrollTop = scroll;
  }
  go(i) {
    if (!this.st || i < 0 || i >= this.st.tasks.length) return;
    this.st.current = i; this.plugin.persist(true); this.render();
    const pb = this.containerEl.querySelector(".xs-page-body"); if (pb) pb.scrollTop = 0;
  }
  scheduleSave() {
    if (this.saveTimer) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.plugin.persist(true), 1500);
  }
  confirmSubmit() {
    const st = this.st; if (!st) return;
    let open = 0, total = 0;
    st.tasks.forEach((t, ti) => t.questions.forEach((_, qi) => { total++; if (!(st.answers[`${ti}.${qi}`] || "").trim()) open++; }));
    const flagged = Object.keys(st.flags).filter(k => st.flags[k]).length;
    new ConfirmModal(this.app, T("confirmSubmitTitle"), T("confirmSubmitText", open, total, flagged, fmtClock(st.endAt - Date.now())),
      T("confirmSubmitOk"), () => this.plugin.submit(false)).open();
  }
}

/* ---------- dashboard ---------- */
class DashboardView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; }
  getViewType() { return DASH_TYPE; }
  getDisplayText() { return T("dashTitle"); }
  getIcon() { return "graduation-cap"; }
  async onOpen() {
    this.containerEl.children[1].addClass("xs-dash");
    this.registerEvent(this.app.metadataCache.on("resolved", () => this.debounced()));
    await this.render();
  }
  debounced() { if (this.t) window.clearTimeout(this.t); this.t = window.setTimeout(() => this.render(), 1500); }

  async render() {
    const root = this.containerEl.children[1];
    const data = await this.plugin.collect();
    root.empty();
    const head = root.createDiv("xs-dash-head");
    head.createEl("h2", { text: T("dashTitle") });
    const hb = head.createDiv("xs-dash-actions");
    if (this.plugin.state) hb.createEl("button", { text: T("openRunning"), cls: "mod-cta" }).onclick = () => this.plugin.openView();
    hb.createEl("button", { text: T("refresh") }).onclick = () => this.render();
    root.createDiv({ cls: "xs-dash-rule", text: T("rule") });
    if (!data.length) { root.createDiv({ text: T("noPool") }); return; }
    const today = startOfDay(Date.now());
    for (const p of data) {
      const sec = root.createDiv("xs-dash-module");
      const h = sec.createDiv("xs-dash-mhead");
      h.createEl("h3", { text: p.module });
      const due = p.rows.filter(r => r.due !== null && r.due <= today).length;
      const never = p.rows.filter(r => !r.attempts).length;
      const sits = p.rows.filter(r => r.last !== null && r.last >= 95).length;
      h.createDiv({ cls: "xs-dash-kpi", text: T("kpi", p.rows.length, sits, due, never, p.ungraded.length) });
      const withAids = p.pool.exams.filter(e => e.aids || p.pool.aids);
      if (withAids.length) {
        const ul = sec.createEl("ul", { cls: "xs-dash-aids" });
        withAids.forEach(e => linkify(ul.createEl("li"), `${e.title}: ${T("aidsLabel")}${e.aids || p.pool.aids}`));
      }
      const acts = sec.createDiv("xs-dash-actions");
      acts.createEl("button", { text: T("startReview", p.target), cls: "mod-cta" }).onclick = () => this.plugin.startReview(p.file);
      acts.createEl("button", { text: T("startExam") }).onclick = () => this.plugin.chooseExam(p.file, "exam");
      acts.createEl("button", { text: T("singleTask") }).onclick = () => this.plugin.chooseExam(p.file, "task");
      acts.createEl("button", { text: T("openPool") }).onclick = () => this.app.workspace.getLeaf("tab").openFile(p.file);

      if (p.ungraded.length) {
        const u = sec.createDiv("xs-dash-ungraded");
        u.createSpan({ text: T("toGrade") });
        p.ungraded.slice(0, 8).forEach(f => {
          const a = u.createEl("a", { text: f.basename, cls: "xs-link" });
          a.onclick = () => this.app.workspace.getLeaf("tab").openFile(f);
          u.appendText("  ");
        });
      }
      const tbl = sec.createEl("table", { cls: "xs-dash-table" });
      const tr = tbl.createEl("thead").createEl("tr");
      T("cols").forEach(x => tr.createEl("th", { text: x }));
      const tb = tbl.createEl("tbody");
      const order = r => (r.due !== null && r.due <= today ? 0 : !r.attempts ? 1 : 2);
      [...p.rows].sort((a, b) => order(a) - order(b) || (a.last ?? -1) - (b.last ?? -1)).forEach(r => {
        const row = tb.createEl("tr");
        row.createEl("td", { text: r.exam });
        const tdA = row.createEl("td"); const a = tdA.createEl("a", { text: r.task, cls: "xs-link" });
        a.onclick = () => this.plugin.start(p.file, p.pool, `${r.exam} · ${r.task}`, [r.taskObj], p.mpp, "task");
        row.createEl("td", { text: String(r.points) });
        row.createEl("td", { text: String(r.attempts) });
        row.createEl("td", { text: r.last === null ? "–" : `${r.last} %`, cls: r.last === null ? "" : r.last >= 95 ? "xs-pct-ok" : r.last >= 70 ? "xs-pct-mid" : "xs-pct-bad" });
        row.createEl("td", { text: r.best === null ? "–" : `${r.best} %` });
        row.createEl("td", { text: r.due === null ? "–" : r.due <= today ? T("today") : fmtDay(r.due) });
        let st = "never";
        if (r.attempts && r.last === null) st = "ungraded";
        else if (r.last !== null) st = r.due <= today ? "due" : r.last >= 95 ? "mastered" : "practise";
        const label = { never: T("stNever"), ungraded: T("stUngraded"), due: T("stDue"), mastered: T("stMastered"), practise: T("stPractise") }[st];
        row.createEl("td", { text: label, cls: "xs-st-" + st });
      });
    }
  }
}

/* ---------- settings ---------- */
class XsSettingTab extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl } = this; containerEl.empty();
    new Setting(containerEl).setName(T("setLang")).setDesc(T("setLangDesc"))
      .addDropdown(d => d.addOption("auto", T("langAuto")).addOption("en", "English").addOption("de", "Deutsch")
        .setValue(this.plugin.settings.language).onChange(async v => {
          this.plugin.settings.language = v; LANG = resolveLang(v); await this.plugin.saveSettings(); this.display();
        }));
    new Setting(containerEl).setName(T("setMpp")).setDesc(T("setMppDesc"))
      .addText(t => t.setValue(String(this.plugin.settings.minPerPoint)).onChange(async v => {
        const n = num(v, 0); if (n > 0) { this.plugin.settings.minPerPoint = n; await this.plugin.saveSettings(); }
      }));
    new Setting(containerEl).setName(T("setWarn"))
      .addText(t => t.setValue(String(this.plugin.settings.warnMinutes)).onChange(async v => {
        const n = parseInt(v); if (n >= 0) { this.plugin.settings.warnMinutes = n; await this.plugin.saveSettings(); }
      }));
    new Setting(containerEl).setName(T("setCollapse"))
      .addToggle(t => t.setValue(this.plugin.settings.collapseSidebars).onChange(async v => { this.plugin.settings.collapseSidebars = v; await this.plugin.saveSettings(); }));
    new Setting(containerEl).setName(T("setOut")).setDesc(T("setOutDesc"))
      .addText(t => t.setValue(this.plugin.settings.outFolder).onChange(async v => { this.plugin.settings.outFolder = v.trim(); await this.plugin.saveSettings(); }));
  }
}

/* ---------- plugin ---------- */
module.exports = class ExamSimulatorPlugin extends Plugin {
  async onload() {
    const data = (await this.loadData()) || {};
    this.settings = Object.assign({}, DEFAULTS, data.settings || {});
    this.state = data.state || null;
    LANG = resolveLang(this.settings.language);

    this.registerView(VIEW_TYPE, leaf => new ExamView(leaf, this));
    this.registerView(DASH_TYPE, leaf => new DashboardView(leaf, this));
    this.addSettingTab(new XsSettingTab(this.app, this));

    this.addCommand({ id: "open-overview", name: T("cmdDash"), callback: () => this.openDashboard() });
    this.addCommand({ id: "start-review", name: T("cmdReview"), callback: () => this.choosePool("review") });
    this.addCommand({ id: "start-exam", name: T("cmdExam"), callback: () => this.choosePool("exam") });
    this.addCommand({ id: "start-task", name: T("cmdTask"), callback: () => this.choosePool("task") });
    this.addCommand({ id: "open-running-exam", name: T("cmdResume"), callback: () => this.openView() });
    this.addCommand({
      id: "abort-running-exam", name: T("cmdAbort"),
      callback: () => {
        if (!this.state) { new Notice(T("noRunning")); return; }
        new ConfirmModal(this.app, T("abortTitle"), T("abortText"), T("abortOk"),
          async () => { await this.writeAttempt("aborted"); this.state = null; await this.persist(); this.closeViews(); }).open();
      }
    });
    this.addRibbonIcon("timer", T("appName"), () => this.state ? this.openView() : this.openDashboard());

    this.app.workspace.onLayoutReady(() => {
      if (!this.state || this.state.submitted) return;
      if (Date.now() >= this.state.endAt) { new Notice(T("expiredOnLoad")); this.submit(true); }
      else new Notice(T("runningOnLoad", this.state.title, fmtClock(this.state.endAt - Date.now())), 10000);
    });
  }
  onunload() { this.persist(); }

  async saveSettings() { await this.saveData({ settings: this.settings, state: this.state }); }
  async persist(writeFile) {
    await this.saveData({ settings: this.settings, state: this.state });
    if (writeFile && this.state && !this.state.submitted) await this.writeAttempt("running");
  }

  fmOf(f) { return this.app.metadataCache.getFileCache(f)?.frontmatter || {}; }
  pools() {
    const ord = f => num(pick(this.fmOf(f), "order", "reihenfolge"), 999);
    return this.app.vault.getMarkdownFiles().filter(f => POOL_TYPES.includes(String(this.fmOf(f).type).toLowerCase()))
      .sort((a, b) => ord(a) - ord(b) || a.path.localeCompare(b.path));
  }
  moduleName(file, fm) { return pick(fm, "module", "modul", "course") || (file.parent && file.parent.path !== "/" ? file.parent.name : file.basename); }

  async loadPool(file) {
    const pool = parsePool(await this.app.vault.read(file), file.basename);
    pool.mpp = num(pick(pool.fm, "minutes_per_point", "min_pro_punkt"), this.settings.minPerPoint) || 1;
    pool.module = this.moduleName(file, pool.fm);
    pool.order = num(pick(pool.fm, "order", "reihenfolge"), 999);
    pool.aids = pick(pool.fm, "aids", "hilfsmittel") || "";
    const hide = String(pick(pool.fm, "hide_exams", "ausblenden") || "").split(/[;,]/).map(x => x.trim().toLowerCase()).filter(Boolean);
    if (hide.length) pool.exams = pool.exams.filter(e => !hide.some(h => e.title.toLowerCase().startsWith(h)));
    pool.target = num(pick(pool.fm, "exam_points", "klausur_punkte"), 0) || Math.max(0, ...pool.exams.map(e => e.points));
    return pool;
  }

  async collect() {
    const pools = this.pools();
    const attempts = this.app.vault.getMarkdownFiles().filter(f => ATTEMPT_TYPES.includes(String(this.fmOf(f).type).toLowerCase()));
    const byPool = {};
    for (const f of attempts) {
      const fm = this.fmOf(f);
      if (SKIP_STATUS.includes(String(fm.status || "").toLowerCase())) continue;
      const link = String(fm.pool || "").replace(/^\[\[|\]\]$/g, "").split("|")[0];
      const pf = this.app.metadataCache.getFirstLinkpathDest(link, f.path);
      if (!pf) continue;
      (byPool[pf.path] = byPool[pf.path] || []).push(f);
    }
    const out = [];
    for (const file of pools) {
      const pool = await this.loadPool(file);
      const hist = {}; const ungraded = []; const counts = {};
      for (const af of byPool[file.path] || []) {
        const parsed = parseAttempt(await this.app.vault.cachedRead(af));
        const date = parseDate(parsed.fm.start) || af.stat.ctime;
        let anyUngraded = false;
        for (const t of parsed.tasks) {
          counts[t.key] = (counts[t.key] || 0) + 1;
          if (t.isGraded) (hist[t.key] = hist[t.key] || []).push({ date, pct: t.pct });
          else anyUngraded = true;
        }
        if (anyUngraded) ungraded.push(af);
      }
      const rows = [];
      for (const e of pool.exams) for (const t of e.tasks) {
        const h = (hist[t.key] || []).sort((a, b) => a.date - b.date);
        rows.push({
          exam: e.title, task: t.title, points: t.points, taskObj: t, key: t.key,
          attempts: counts[t.key] || 0,
          last: h.length ? h[h.length - 1].pct : null,
          best: h.length ? Math.max(...h.map(x => x.pct)) : null,
          due: nextDue(h)
        });
      }
      ungraded.sort((a, b) => b.stat.ctime - a.stat.ctime);
      out.push({ file, pool, module: pool.module, mpp: pool.mpp, target: pool.target, rows, ungraded });
    }
    return out.sort((a, b) => a.pool.order - b.pool.order || String(a.module).localeCompare(String(b.module)));
  }

  async openDashboard() {
    let leaf = this.app.workspace.getLeavesOfType(DASH_TYPE)[0];
    if (!leaf) { leaf = this.app.workspace.getLeaf("tab"); await leaf.setViewState({ type: DASH_TYPE, active: true }); }
    this.app.workspace.revealLeaf(leaf);
    if (leaf.view && leaf.view.render) leaf.view.render();
  }
  refreshDashboards() { this.app.workspace.getLeavesOfType(DASH_TYPE).forEach(l => l.view && l.view.render && l.view.render()); }

  busy() {
    if (this.state && !this.state.submitted) { new Notice(T("alreadyRunning")); this.openView(); return true; }
    return false;
  }

  choosePool(mode) {
    if (this.busy()) return;
    const run = f => mode === "review" ? this.startReview(f) : this.chooseExam(f, mode);
    const active = this.app.workspace.getActiveFile();
    const pools = this.pools();
    if (active && pools.some(p => p.path === active.path)) return run(active);
    if (!pools.length) { new Notice(T("noPool")); return; }
    if (pools.length === 1) return run(pools[0]);
    new PickModal(this.app, pools, f => `${this.moduleName(f, this.fmOf(f))} · ${f.path}`, run, T("choosePool")).open();
  }

  async chooseExam(file, mode) {
    if (this.busy()) return;
    const pool = await this.loadPool(file);
    if (!pool.exams.length) { new Notice(T("noQuestions")); return; }
    if (mode === "exam") {
      const go = e => this.start(file, pool, e.title, e.tasks, pool.mpp, "exam");
      if (pool.exams.length === 1) return go(pool.exams[0]);
      new PickModal(this.app, pool.exams, e => `${e.title} · ${T("tasksPts", e.tasks.length, e.points, Math.round(e.points * pool.mpp))}${(e.aids || pool.aids) ? " · " + T("aidsLabel") + (e.aids || pool.aids) : ""}`, go, T("chooseExam")).open();
    } else {
      const items = [];
      pool.exams.forEach(e => e.tasks.forEach(t => items.push({ e, t })));
      new PickModal(this.app, items, i => `${i.e.title} · ${i.t.title} · ${T("ptsMin", i.t.points, Math.round(i.t.points * pool.mpp))}${(i.e.aids || pool.aids) ? " · " + T("aidsLabel") + (i.e.aids || pool.aids) : ""}`,
        i => this.start(file, pool, `${i.e.title} · ${i.t.title}`, [i.t], pool.mpp, "task"), T("chooseTask")).open();
    }
  }

  /* Review exam: due tasks (weakest first) -> never practised -> ungraded -> next due, until the exam size is reached. */
  async startReview(file) {
    if (this.busy()) return;
    const all = await this.collect();
    const p = all.find(x => x.file.path === file.path);
    if (!p || !p.rows.length) { new Notice(T("noTasks")); return; }
    const today = startOfDay(Date.now());
    const shuffle = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    const due = p.rows.filter(r => r.due !== null && r.due <= today).sort((a, b) => a.last - b.last);
    const never = shuffle(p.rows.filter(r => !r.attempts));
    const ungradedOnly = shuffle(p.rows.filter(r => r.attempts && r.last === null));
    const rest = p.rows.filter(r => r.due !== null && r.due > today).sort((a, b) => a.due - b.due);
    const picked = []; let sum = 0; const seen = new Set();
    for (const r of [...due, ...never, ...ungradedOnly, ...rest]) {
      if (seen.has(r.key)) continue;
      if (sum + r.points > p.target && sum > 0) continue;
      picked.push(r); seen.add(r.key); sum += r.points;
      if (sum >= p.target) break;
    }
    if (!picked.length) { new Notice(T("nothing")); return; }
    this.start(file, p.pool, T("reviewTitle", fmtDate(Date.now()).slice(0, 10), due.length), picked.map(r => r.taskObj), p.mpp, "review");
  }

  start(file, pool, title, tasks, mpp, mode) {
    if (this.busy()) return;
    const points = tasks.reduce((a, b) => a + b.points, 0);
    const minutes = Math.round(points * mpp * 10) / 10;
    const module = pool.module || this.moduleName(file, pool.fm || {});
    new ConfirmModal(this.app, `${module} · ${title}`, T("startText", tasks.length, points, minutes, aidsOf(tasks, pool.aids)), T("startOk"), async () => {
      const now = Date.now();
      const base = file.parent && file.parent.path !== "/" ? file.parent.path + "/" : "";
      const fm = pool.fm || {};
      const folder = normalizePath(this.settings.outFolder || pick(fm, "output", "ausgabe") || (base + T("defaultFolder")));
      const name = `${fmtDate(now).replace(":", "")} ${sanitize(title)}`.slice(0, 120);
      this.state = {
        poolPath: file.path, module, aids: aidsOf(tasks, pool.aids), codeLang: pick(fm, "code_language", "code_sprache") || "", title, mode,
        lang: LANG, tasks: JSON.parse(JSON.stringify(tasks)), points, minutes,
        startedAt: now, endAt: now + minutes * 60000, answers: {}, flags: {}, current: 0,
        outPath: normalizePath(`${folder}/${name}.md`), submitted: false
      };
      await this.ensureFolder(folder);
      await this.persist(true);
      if (this.settings.collapseSidebars) { try { this.app.workspace.leftSplit.collapse(); this.app.workspace.rightSplit.collapse(); } catch (e) { } }
      await this.openView();
    }).open();
  }

  async ensureFolder(path) {
    let cur = "";
    for (const p of path.split("/")) {
      cur = cur ? `${cur}/${p}` : p;
      if (!this.app.vault.getAbstractFileByPath(cur)) { try { await this.app.vault.createFolder(cur); } catch (e) { } }
    }
  }
  async openView() {
    if (!this.state) { new Notice(T("noRunning")); return; }
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) { leaf = this.app.workspace.getLeaf("tab"); await leaf.setViewState({ type: VIEW_TYPE, active: true }); }
    this.app.workspace.revealLeaf(leaf);
    if (leaf.view && leaf.view.render) leaf.view.render();
  }
  closeViews() { this.app.workspace.getLeavesOfType(VIEW_TYPE).forEach(l => l.detach()); }

  async submit(auto) {
    const st = this.state;
    if (!st || st.submitted) return;
    st.submitted = true; st.submittedAt = Date.now(); st.autoSubmitted = !!auto;
    await this.writeAttempt("submitted");
    const path = st.outPath;
    this.state = null;
    await this.persist();
    this.closeViews();
    new Notice(T("submitted", path), 12000);
    const f = this.app.vault.getAbstractFileByPath(path);
    if (f instanceof TFile) await this.app.workspace.getLeaf("tab").openFile(f);
    window.setTimeout(() => this.refreshDashboards(), 2000);
  }

  /* status: running | submitted | aborted (written in the language the exam was started in) */
  async writeAttempt(status) {
    const st = this.state; if (!st) return;
    const lang = st.lang === "de" ? "de" : "en";
    const A = ATT[lang], K = A.keys;
    const prevLang = LANG; LANG = lang;
    const end = st.submittedAt || Date.now();
    const used = Math.round((end - st.startedAt) / 60000);
    let open = 0, total = 0;
    const L = [];
    L.push("---", `type: ${A.type}`, `status: ${A[status]}`, `tags: ${T("tags")}`,
      `${K.module}: ${st.module || ""}`,
      `${K.pool}: "[[${st.poolPath.replace(/\.md$/, "")}]]"`, `${K.exam}: "${st.title.replace(/"/g, "'")}"`, `${K.mode}: ${st.mode}`,
      `${K.start}: ${fmtDate(st.startedAt)}`, `${K.end}: ${status === "running" ? "" : fmtDate(end)}`,
      `${K.auto}: ${st.autoSubmitted ? "true" : "false"}`,
      `${K.plan}: ${st.minutes}`, `${K.used}: ${used}`, `${K.max}: ${st.points}`, `${K.got}: `, `${K.pct}: `, "---", "");
    L.push(`# ${st.module ? st.module + " · " : ""}${st.title} · ${T("attemptTitle")} ${fmtDate(st.startedAt)}`, "");
    L.push(`> [!info] ${T("grading")}`, `> ${T("gradingCallout", st.outPath)}`, "");
    st.tasks.forEach((t, ti) => {
      L.push(`## ${t.title} (${t.points} ${A.pointsWord})`, `%% xs-id: ${t.key || (t.examTitle || "") + "::" + t.title} %%`, "");
      if (st.flags[ti]) L.push(T("flagged"), "");
      if (stripComments(t.stem)) L.push(stripComments(t.stem), "");
      t.questions.forEach((q, qi) => {
        total++;
        const a = (st.answers[`${ti}.${qi}`] || "").replace(/\s+$/, "");
        if (!a.trim()) open++;
        L.push(`### ${T("qHead", q.title, q.points)}`, "");
        if (stripComments(q.text)) L.push(stripComments(q.text), "");
        L.push(`**${T("answer")}**`, "");
        if (q.code && a.trim()) L.push("```" + (st.codeLang || ""), a, "```", "");
        else L.push(a.trim() ? a.split(/\r?\n/).map(x => "> " + x).join("\n") : "> -", "");
        L.push(`${A.earned} `, `${A.comment} `, "");
      });
    });
    L.push("---", T("unanswered", open, total), "");
    LANG = prevLang;
    const text = L.join("\n");
    const f = this.app.vault.getAbstractFileByPath(st.outPath);
    try {
      if (f instanceof TFile) await this.app.vault.modify(f, text);
      else await this.app.vault.create(st.outPath, text);
    } catch (e) { console.error("exam-simulator: write attempt", e); new Notice(T("writeErr")); }
  }
};
