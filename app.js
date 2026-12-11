'use strict';
/* ---------- Content ---------- */
const { domains: DOMAINS, modules, flashcards: FLASHCARDS, resources, questions: ALL_QUESTIONS, links } = window.SAA_DATA;
const LETTERS = 'ABCDE';
const ENOUGH = 5; // answers needed before a task is ranked, or all of them when a task has fewer
const PASS = 72; // study benchmark used by this app, not an AWS scaled score
const HISTORY_LIMIT = 20;
/* How many questions each exam takes from each domain. The full exam follows the official weights. */
const EXAMS = {
  short: { name: 'Short exam', min: 20, mix: { 1: 3, 2: 3, 3: 2, 4: 2 } },
  full: { name: 'Full exam', min: 130, mix: { 1: 20, 2: 17, 3: 15, 4: 13 } }
};
for (const e of Object.values(EXAMS)) e.n = Object.values(e.mix).reduce((a, b) => a + b);
const OLD_NAMES = { 'Quick sprint': EXAMS.short.name, 'Exam simulation': EXAMS.full.name };

const $ = id => document.getElementById(id);
const view = $('view'), dlg = $('dlg');
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
const icon = d => '<svg class="icon" viewBox="0 0 18 18" aria-hidden="true"><path d="' + d + '"/></svg>';
const ICON = { yes: 'M3 9.5l4 4 8-9', no: 'M4 4l10 10M14 4L4 14', flag: 'M4 16V2.5h10L11.5 6 14 9.5H4', go: 'M6.5 3.5L12 9l-5.5 5.5', down: 'M3.5 6.5L9 12l5.5-5.5', none: '' };
const COUNT = ['', 'one', 'two', 'three', 'four'];
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const moduleById = id => modules.find(m => m.id === id);
const taskTitle = id => id + ' ' + (moduleById(id) || {}).title;
const inDomain = d => ALL_QUESTIONS.filter(q => q.d === +d);
const questionById = new Map(ALL_QUESTIONS.map(q => [q.id, q]));
function shuffle(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const clock = s => {
  const h = Math.floor(s / 3600), two = n => String(n).padStart(2, '0');
  return (h ? h + ':' : '') + two(Math.floor(s % 3600 / 60)) + ':' + two(s % 60);
};
const took = s => s < 60 ? plural(s, 'second') : plural(Math.round(s / 60), 'minute');

/* ---------- Answers ---------- */
const many = q => q.c.length > 1;
const isAnswered = (q, a) => a?.length === q.c.length;
const isRight = (q, a) => isAnswered(q, a) && q.c.every(i => a.includes(i));
function answerState(q, a) {
  if (!a?.length) return 'blank';
  return !isAnswered(q, a) ? 'partial' : isRight(q, a) ? 'right' : 'wrong';
}

/* ---------- Saved data ----------
   One key holds everything. Every change reads the saved copy first and writes it
   back inside a lock, so two open tabs cannot overwrite each other. */
const KEY = 'architectReviewSaaC03V1';
function legacyExamId(record) {
  // Older results have no ID. The same record always gets the same one.
  let hash = 2166136261;
  const data = JSON.stringify(record);
  for (let i = 0; i < data.length; i++) hash = Math.imul(hash ^ data.charCodeAt(i), 16777619);
  return 'legacy-' + (Date.parse(record.date) || 0) + '-' + (hash >>> 0).toString(36);
}
function readSaved() {
  const raw = localStorage.getItem(KEY);
  let saved = null;
  try { saved = JSON.parse(raw); } catch (e) { /* unreadable data counts as empty */ }
  const list = x => Array.isArray(x) ? x : [];
  return {
    completedModules: list(saved?.completedModules),
    masteredCards: list(saved?.masteredCards),
    history: list(saved?.history).filter(r => r && Number(r.total) > 0).map(r => r.id ? r : { ...r, id: legacyExamId(r) })
      .sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || 0), // newest first
    lastModule: saved?.lastModule || null
  };
}
function getSaved() {
  try { return readSaved(); } catch (e) { return { completedModules: [], masteredCards: [], history: [], lastModule: null }; }
}
async function changeSaved(edit) {
  const write = () => {
    try {
      const saved = readSaved();
      edit(saved);
      localStorage.setItem(KEY, JSON.stringify(saved));
      return true;
    } catch (e) {
      return false; // storage is full or turned off
    }
  };
  try {
    if (!navigator.locks) return write();
    return await navigator.locks.request(KEY, async () => {
      const done = write();
      // Firefox and Safari show a save to other tabs a moment later. Keep the lock until they can read it.
      await new Promise(next => setTimeout(next, 50));
      return done;
    });
  } catch (e) {
    return write(); // locks are not allowed here
  }
}
const saveExamResult = record => changeSaved(saved => {
  if (!saved.history.some(r => r.id === record.id)) saved.history = [record, ...saved.history].slice(0, HISTORY_LIMIT);
});
/* Put an item in or take it out of a saved list, whatever another tab did meanwhile. */
const setListed = (list, id, on) => changeSaved(saved => {
  saved[list] = saved[list].filter(x => x !== id).concat(on ? [id] : []);
});
function cannotSave() {
  ask('<h2 id="dlg-title">Could not save</h2><p>This browser did not allow the change. Its storage may be full or turned off.</p>' +
    '<form method="dialog" class="acts"><button class="btn btn-ink">Close</button></form>', () => {});
}

/* ---------- Scores ---------- */
const examName = r => OLD_NAMES[r.label] || r.label || 'Exam';
const isDrill = r => r.mode ? r.mode === 'domain' : ![EXAMS.short.n, EXAMS.full.n].includes(r.total);
const when = r => new Date(r.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
/* Saved results, oldest first. Results from before questions were saved only have
   totals, so their wrong and blank answers cannot be told apart. */
function results(history = getSaved().history) {
  return history.map(r => {
    const states = (r.questions || []).map(q => answerState(q, q.a));
    const count = s => states.filter(x => x === s).length;
    const open = states.length > 0, right = open ? count('right') : Number(r.correct) || 0, blank = count('blank');
    return { r, open, right, blank, partial: count('partial'), wrong: r.total - right - blank };
  }).reverse();
}
const share = list => list.length ? Math.round(sum(list, x => x.right) / sum(list, x => x.r.total) * 100) : 0;
/* Task totals. Weakest first. Tasks with too few answers to judge go after the rest. */
const judged = t => t.n > 0 && t.n >= Math.min(ENOUGH, t.n + t.open);
const weakest = (a, b) => {
  const group = t => judged(t) ? 0 : t.n ? 1 : 2;
  return group(a) - group(b) || (a.n && a.pct - b.pct) || a.t.localeCompare(b.t);
};
function tally(entries) { // [task, true | false | null for no complete answer]
  const byTask = {};
  for (const [t, ok] of entries) {
    const x = byTask[t] = byTask[t] || { t, right: 0, wrong: 0, open: 0 };
    x[ok == null ? 'open' : ok ? 'right' : 'wrong']++;
  }
  return Object.values(byTask).map(x => ({ ...x, n: x.right + x.wrong, pct: Math.round(x.right / (x.right + x.wrong) * 100) })).sort(weakest);
}
/* Use the latest complete answer for each question when measuring progress. */
function progress(history) {
  const last = new Map();
  history.slice().reverse().forEach(r => (r.questions || []).forEach(q => {
    const s = answerState(q, q.a);
    if ((s === 'right' || s === 'wrong') && questionById.has(q.id)) last.set(q.id, s === 'right');
  }));
  return { last, tasks: tally(ALL_QUESTIONS.map(q => [q.t, last.get(q.id)])) };
}

/* ---------- Overview ---------- */
const savedNote = 'Results stay in this browser. Only the last twenty are kept.';
const row = (side, work, cls) => '<section class="row' + (cls ? ' ' + cls : '') + '"><div class="side"><div class="stick">' + side + '</div></div>' + work + '</section>';
/* The exam drawn as empty answers: one circle per question, filled once answered. */
function bubbles(n, done) {
  return '<span class="bubbles" aria-hidden="true" style="--cols:' + (n === 100 ? 10 : n > 20 ? 13 : 5) + '">' + Array.from({ length: n }, (_, i) => '<i' + (done && done(i) ? ' class="on"' : '') + ' style="--i:' + i + '"></i>').join('') + '</span>';
}
function starts() {
  const block = (tag, cls, n, extra, name, text, act) => '<' + tag + ' class="start' + cls + '"><span class="n"' + n + '</span>' + extra + '<span class="foot"><span><b>' + name + '</b>' + text + '</span><span class="go">' + act + icon(ICON.go) + '</span></span></' + tag.split(' ')[0] + '>';
  if (exam) {
    const total = exam.qs.length, f = exam.flags.size;
    return '<div class="starts live">' + block('a href="#exam"', '', ' data-clock>', '', esc(exam.name), 'On question ' + (exam.i + 1), 'Return to exam') +
      block('button type="button" id="pause"', ' dark', '>' + answered(), bubbles(total, i => isAnswered(exam.qs[i], exam.a[i])), 'of ' + total + ' answered', f ? f + ' flagged' : 'Nothing flagged', exam.paused == null ? 'Pause' : 'Paused') + '</div>';
  }
  return '<div class="starts">' + Object.entries(EXAMS).map(([k, e]) =>
    block('button type="button" data-start="' + k + '"', k === 'full' ? ' dark' : '', '>' + e.n, bubbles(e.n), e.name, e.n + ' questions, ' + e.min + ' minutes', 'Start')).join('') + '</div>';
}
/* One row per exam task, one mark per question, under a heading for each domain. */
const marks = (n, c) => ('<i class="' + c + '"></i>').repeat(Math.max(0, n));
function figures(t) {
  return t.n ? '<span class="num of">' + t.right + ' of ' + t.n + '</span><span class="num pct' + (t.pct < PASS ? ' low' : '') + '">' + t.pct + '%</span>' : '<span class="num none">' + t.open + '<span> question' + (t.open === 1 ? '' : 's') + '</span></span>';
}
const domainHead = (d, extra = '', h = 'h3') => '<div class="group"><' + h + '>' + esc(DOMAINS[d].full) + '<small>Domain ' + d + ', ' + DOMAINS[d].weight + '% of the exam</small></' + h + '>' + extra + '</div>';
function sheet(tasks) {
  return '<div class="sheet">' + Object.keys(DOMAINS).map(d => {
    const mine = tasks.filter(t => t.t[0] === d);
    if (!mine.length) return '';
    const all = { right: sum(mine, t => t.right), n: sum(mine, t => t.n), open: sum(mine, t => t.open) };
    all.pct = Math.round(all.right / all.n * 100);
    return domainHead(d, figures(all)) + mine.map(t =>
      '<a class="topic" href="#study/' + t.t + '"><b>' + esc(taskTitle(t.t)) + '</b><span class="marks" aria-hidden="true">' + marks(t.right, 'r') + marks(t.wrong, 'w') + marks(t.open, 'o') + '</span>' + figures(t) + '</a>').join('');
  }).join('') + '</div>';
}
/* Domain drills are untimed and cover one domain, so these figures leave them out. */
const LATEST = 3; // exams that count towards current readiness
function dashboard(everything) {
  const all = everything.filter(x => !isDrill(x.r)), n = all.length, latest = all.slice(-LATEST), ready = share(latest), accuracy = share(all);
  const known = all.filter(x => x.open), asked = sum(known, x => x.r.total), old = n - known.length;
  const best = all.reduce((b, x) => !b || x.r.score >= b.score ? x.r : b, null);
  const short = all.filter(x => x.r.total === EXAMS.short.n).length, full = n - short;
  const note = !n ? 'Finish your first exam to set a baseline.'
    : ready >= PASS ? 'You are at or above the ' + PASS + '% study benchmark. Keep going over your weaker tasks.'
    : plural(PASS - ready, 'point') + ' to go to the ' + PASS + '% study benchmark.';
  const without = text => !known.length ? 'Older results did not save answers' : text + (old ? '. ' + plural(old, 'older result') + ' not counted' : '');
  const line = (label, text, value, low) => '<div><dt>' + label + '<small>' + (n ? text : 'No exams yet') + '</small></dt><dd' + (n && low ? ' class="low"' : '') + '>' + value + '</dd></div>';
  return row('<h2>Your results</h2><p>' + note + '</p><p class="soft">' + PASS + '% is a study benchmark, not an AWS scaled score. The real exam needs 720 out of 1,000. Domain drills are not counted here.</p>',
    '<div class="dash"><div class="ready"><h3>Current readiness</h3><p class="n' + (n && ready < PASS ? ' low' : '') + '">' + ready + '<span>/ 100</span></p><div class="gauge">' + bubbles(100, i => i < ready) + '<span class="goal num" aria-hidden="true">' + PASS + '</span></div><p class="from">' +
    (n > 1 ? 'From your last ' + COUNT[latest.length] + ' exams' : n ? 'From your first exam' : 'Fills in after your first exam') + '</p></div><dl class="figures">' +
    line('Best score', best && examName(best) + ', ' + when(best), (best ? best.score : 0) + '%', best && best.score < PASS) +
    line('Overall accuracy', sum(all, x => x.right) + ' of ' + sum(all, x => x.r.total) + ' right', accuracy + '%', accuracy < PASS) +
    line('Questions answered', without('Fully answered out of ' + asked + ' asked'), asked - sum(known, x => x.blank + x.partial)) +
    line('Exams taken', [short && short + ' short', full && full + ' full'].filter(Boolean).join(', '), n) +
    line('Exams completed', without('With every question answered'), known.filter(x => !x.blank && !x.partial).length) + '</dl></div>');
}
/* Every saved exam as its own marked sheet, newest first. */
let allShown = false;
const RECENT = 5;
function examHistory(all) {
  const items = all.slice().reverse().slice(0, allShown ? HISTORY_LIMIT : RECENT).map(({ r, right, wrong, blank, open }) => {
    const time = new Date(r.date).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    const body = '<span class="what"><b>' + esc(examName(r)) + '</b><small>' + when(r) + ', ' + time + '</small></span><span class="marks" aria-hidden="true">' + marks(right, 'r') + marks(wrong, 'w') + marks(blank, 'o') + '</span>' +
      '<span class="sums"><b>' + right + ' of ' + r.total + ' right</b><small>' + wrong + (open ? ' wrong' : ' wrong or blank') + (blank ? ', ' + blank + ' blank' : '') + '</small></span><span class="score' + (r.score < PASS ? ' low' : '') + '">' + r.score + '%</span>';
    return '<li>' + (open ? '<button type="button" data-review="' + esc(r.id) + '">' + body + '<span class="go">Review' + icon(ICON.go) + '</span></button>' : '<div>' + body + '</div>') + '</li>';
  }).join('');
  const older = all.some(x => !x.open) ? 'Results without a Review button are from before answers were saved. ' : '';
  const more = all.length > RECENT ? '<button class="older" type="button" id="older" aria-expanded="' + allShown + '">' + (allShown ? 'Show the latest ' + RECENT : 'Show all ' + all.length + ' results') + icon(ICON.down) + '</button>' : '';
  return row('<h2>Recent exam history</h2><p>' + (all.length ? 'One mark for each question. Open an exam to go through your answers. ' : '') + older + savedNote + '</p>' + (all.length ? '<button class="link" type="button" id="clear">Clear saved progress</button>' : ''),
    all.length ? '<div><ul class="hist">' + items + '</ul>' + more + '</div>' : '<div class="empty"><strong>No exams yet</strong>Each exam you finish is listed here with its score, its marks and every question ready to review.</div>');
}
/* Two cards are dealt once per visit, so the page stays still while you use it. */
const dealt = shuffle(FLASHCARDS).slice(0, 2);
const doneCount = saved => modules.filter(m => saved.completedModules.includes(m.id)).length;
const masteredCount = saved => FLASHCARDS.filter(c => saved.masteredCards.includes(c.id)).length;
function between(weak, saved) {
  const m = moduleById(weak ? weak.t : saved.lastModule) || modules[0], done = doneCount(saved), known = masteredCount(saved);
  return row('<h2>Between exams</h2><p>Read one module or turn a card.' + (done || known ? ' So far: ' + plural(done, 'module') + ' completed, ' + plural(known, 'card') + ' mastered.' : '') + '</p><div class="links"><a href="#study">All ' + modules.length + ' modules</a><a href="#cards">All ' + FLASHCARDS.length + ' flashcards</a></div>',
    '<div class="between"><a class="card" href="#study/' + m.id + '"><span class="front">' + esc(m.title) + '<small>' + (weak ? 'Your weakest task, ' + weak.pct + '%' : 'Module ' + m.id) + '<b>Read the notes' + icon(ICON.go) + '</b></small></span></a>' +
    dealt.map(c => cardHtml(c, false, true)).join('') + '</div>');
}
function showOverview() {
  const saved = getSaved(), all = results(saved.history), { last, tasks } = progress(saved.history), answeredCount = last.size, right = [...last.values()].filter(Boolean).length;
  const weak = tasks.find(t => judged(t) && t.pct < PASS);
  const lede = exam ? (exam.paused != null ? 'The exam is paused. Return to it when you are ready.' : exam.min ? 'The clock keeps running while you look around. Go back to it, or pause.' : 'This drill has no clock. Go back to it when you are ready.')
    : weak ? 'You miss <a href="#study/' + weak.t + '">' + esc(moduleById(weak.t).title) + '</a> most. Read those notes first, or go straight in.'
    : answeredCount ? 'No task with enough answers to judge is below ' + PASS + '%. Keep going until the sheet is full.'
    : 'New here? Take the short one. In ' + EXAMS.short.min + ' minutes you will know which tasks need work.';
  const pending = finished?.status === 'failed' ? '<p class="soft">Your latest result still needs to be saved. <a href="#exam">Return to result</a></p>' : '';
  const key = (c, label, n) => '<li><i class="' + c + '"></i>' + label + '<span class="num">' + n + '</span></li>';
  view.innerHTML = row('<h1>' + (exam ? 'Your exam is still open' : 'Which exam today?') + '</h1><p>' + lede + '</p>' + pending, starts(), 'hero') + dashboard(all) + examHistory(all) +
    row('<h2>' + ALL_QUESTIONS.length + ' questions, one mark each</h2><ul class="legend">' + key('r', 'Right last time', right) + key('w', 'Wrong last time', answeredCount - right) + key('o', 'Still unanswered', ALL_QUESTIONS.length - answeredCount) + '</ul>' +
      '<p class="soft">' + (answeredCount ? 'One row for each exam task, weakest first in each domain, based on your latest complete answers. A red percentage is under the ' + PASS + '% study benchmark.' : 'One row for each exam task. Marks fill in as you submit complete answers.') + '</p>', sheet(tasks)) +
    between(weak, saved);
}

/* ---------- Exam ----------
   The clock compares the time now with the time the exam started, so it stays right
   when the computer sleeps. While paused, `paused` holds the time used so far.
   Questions are copied into the exam with their options already shuffled. */
const DRAFT_KEY = 'architectReviewAttempt';
const newExamId = kind => kind + '-' + crypto.getRandomValues(new Uint32Array(4)).join('-');
let exam = null, finished = null, ticker = null, canRecover = true;
const wide = matchMedia('(min-width:901px)');
let mapOpen = wide.matches;
const used = () => Math.max(0, exam.paused ?? Date.now() - exam.start);
const left = () => exam.min ? Math.max(0, Math.ceil((exam.min * 60000 - used()) / 1000)) : Infinity;
const clockText = () => exam.min ? clock(left()) : 'Untimed';
const answered = () => exam.qs.filter((q, i) => isAnswered(q, exam.a[i])).length;

/* Keep the open exam, or a result that is not saved yet, for a reload of this tab. */
function rememberAttempt() {
  try {
    if (exam) sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...exam, flags: [...exam.flags] }));
    else if (finished && finished.status !== 'saved') sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ record: finished.record, timeUp: finished.timeUp }));
    else sessionStorage.removeItem(DRAFT_KEY);
    canRecover = true;
  } catch (e) {
    canRecover = false;
  }
}
const isQuestion = q => q && typeof q.q === 'string' && Array.isArray(q.o) && Array.isArray(q.c) && q.c.length > 0 && q.c.every(i => i in q.o);
function restoreAttempt() {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY));
    if (!draft) return;
    if (draft.record?.questions?.length) {
      if (!getSaved().history.some(r => r.id === draft.record.id)) finished = { record: draft.record, timeUp: !!draft.timeUp, status: 'failed' };
    } else if (Array.isArray(draft.qs) && draft.qs.length && draft.qs.every(isQuestion) && Array.isArray(draft.a) && Array.isArray(draft.flags) &&
        draft.i >= 0 && draft.i < draft.qs.length && Number.isFinite(draft.start) && (draft.paused == null || Number.isFinite(draft.paused))) {
      exam = { ...draft, a: draft.a.map(x => Array.isArray(x) ? x : []), flags: new Set(draft.flags) };
      ticker = setInterval(tick, 500);
    }
    if (!exam && !finished) sessionStorage.removeItem(DRAFT_KEY);
  } catch (e) {
    // An unreadable draft does not stop a new exam.
  }
}
function discardUnsaved(next) {
  if (!finished || finished.status === 'saved') return next();
  if (finished.status === 'saving') return go('#exam');
  ask('<h2 id="dlg-title">Discard this unsaved result?</h2><p>You can return to the result to try saving it again.</p>' +
    '<form method="dialog" class="acts"><button class="btn btn-ink" value="keep">Keep result</button><button class="btn" value="discard">Discard result</button></form>',
    value => { if (value === 'discard') next(); else go('#exam'); });
}
/* Copy a question with its options in a new order. `c` follows the options. */
function deal({ id, t, q, o, c, ex, src }) {
  const order = shuffle(o.map((_, i) => i));
  return { id, t, q, o: order.map(i => o[i]), c: order.flatMap((from, to) => c.includes(from) ? [to] : []), ex, src };
}
function startExam(type) {
  if (exam) return go('#exam');
  discardUnsaved(() => {
    const e = EXAMS[type], domain = e ? null : +type;
    const picked = e ? Object.entries(e.mix).flatMap(([d, n]) => shuffle(inDomain(d)).slice(0, n)) : inDomain(domain);
    exam = { id: newExamId('draft'), mode: e ? type : 'domain', domain, name: e ? e.name : DOMAINS[domain].name + ' drill', min: e ? e.min : 0,
      qs: shuffle(picked).map(deal), i: 0, a: [], flags: new Set(), start: Date.now(), paused: null };
    finished = null;
    mapOpen = wide.matches;
    rememberAttempt();
    clearInterval(ticker);
    ticker = setInterval(tick, 500);
    go('#exam');
  });
}
function tick() {
  $('nav-live').textContent = exam?.min ? clockText() : '';
  if (!exam) return clearInterval(ticker);
  document.querySelectorAll('[data-clock]').forEach(el => {
    el.textContent = clockText();
    el.classList.toggle('low', left() < 300);
  });
  if (left() <= 0) finishExam(true);
}
function cells(qs, cls, attrs) {
  const two = qs.length > 33;
  return '<div class="cells' + (two ? ' two' : '') + '" style="--across:' + (two ? 33 : qs.length) + '">' + qs.map((q, i) => '<button type="button" class="cell' + cls(q, i) + '" ' + attrs(q, i) + '>' + (i + 1) + '</button>').join('') + '</div>';
}
function drills() {
  return row('<h2>Domain drills</h2><p>Every question from one domain, with no clock. A drill fills in your question sheet but does not change your readiness.</p>',
    '<div class="mods plain">' + Object.keys(DOMAINS).map(d => '<button type="button" data-start="' + d + '"><span><span class="t">' + esc(DOMAINS[d].full) + '</span><small>' + plural(inDomain(d).length, 'question') + ', untimed</small></span>' + icon(ICON.go) + '</button>').join('') + '</div>');
}
function showExam() {
  if (finished) return showResult();
  if (!exam) {
    view.innerHTML = row('<h1>Practice exam</h1><p>Answer in any order, flag what you are unsure of, and pause when you need to. You see the answers after you finish.</p>', starts()) + drills() + examHistory(results());
    return;
  }
  const i = exam.i, q = exam.qs[i], a = exam.a[i] || [], total = exam.qs.length;
  const options = q.o.map((o, k) => '<label class="opt"><input type="' + (many(q) ? 'checkbox' : 'radio') + '" name="opt" value="' + k + '"' + (a.includes(k) ? ' checked' : '') + '><span class="let" aria-hidden="true">' + LETTERS[k] + '</span><span>' + esc(o) + '</span></label>').join('');
  view.innerHTML = '<div class="run"><div class="stat"><span class="time" data-clock' + (exam.min ? ' role="timer" aria-label="Time left"' : '') + '></span><span id="n-done"></span><span class="fl" id="n-flag"></span><span class="right"><button class="btn" type="button" id="pause">Pause</button><button class="btn" type="button" id="finish">Finish exam</button></span></div>' +
    '<details class="map" id="map"' + (mapOpen ? ' open' : '') + '><summary>All questions' + icon(ICON.down) + '</summary>' + cells(exam.qs, () => '', (_, k) => 'data-go="' + k + '"') + '</details></div>' +
    '<div class="ask"><div class="q-side"><p class="q-no">Question ' + (i + 1) + ' of ' + total + (many(q) ? ' <b>Choose ' + COUNT[q.c.length] + '</b>' : '') + '</p><h1 class="q" id="q" tabindex="-1">' + esc(q.q) + '</h1>' +
    '<p class="keys"><span><kbd>A</kbd> to <kbd>' + LETTERS[q.o.length - 1] + '</kbd> answer</span><span><kbd>N</kbd> next</span><span><kbd>P</kbd> previous</span><span><kbd>F</kbd> flag</span></p></div>' +
    '<div class="a-side"><div role="' + (many(q) ? 'group' : 'radiogroup') + '" aria-labelledby="q">' + options + '</div><p class="note" id="note" aria-live="polite"></p>' +
    '<div class="acts"><button class="btn" type="button" id="prev"' + (i ? '' : ' disabled') + '>Back</button><button class="btn btn-ink next" type="button" id="next">' + (i === total - 1 ? 'Finish exam' : 'Next question') + '</button>' +
    '<button class="btn flag" type="button" id="flag" aria-pressed="' + exam.flags.has(i) + '">' + icon(ICON.flag) + '<span>Flag</span></button></div></div></div>';
  $('map').addEventListener('toggle', e => { mapOpen = e.target.open; });
  paintExam();
}
function paintExam() {
  const n = answered(), total = exam.qs.length, f = exam.flags.size;
  $('n-done').innerHTML = n + ' of ' + total + '<span> answered</span>';
  $('n-flag').textContent = f ? f + ' flagged' : '';
  document.querySelectorAll('[data-go]').forEach((el, k) => {
    const done = isAnswered(exam.qs[k], exam.a[k]), flag = exam.flags.has(k), now = k === exam.i;
    const status = done ? 'answered' : exam.a[k]?.length ? 'partly answered' : 'open';
    el.className = 'cell' + (done ? ' done' : '') + (flag ? ' flagged' : '') + (now ? ' now' : '');
    el.setAttribute('aria-label', 'Question ' + (k + 1) + ', ' + status + (flag ? ', flagged' : ''));
    if (now) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
  });
}
function choose(k, input) {
  const q = exam.qs[exam.i], a = exam.a[exam.i] || [];
  $('note').textContent = '';
  if (!many(q)) exam.a[exam.i] = [k];
  else if (a.includes(k)) exam.a[exam.i] = a.filter(x => x !== k);
  else if (a.length < q.c.length) exam.a[exam.i] = a.concat(k);
  else $('note').textContent = 'This question takes ' + COUNT[q.c.length] + ' answers. Clear one before choosing another.';
  rememberAttempt();
  input.checked = (exam.a[exam.i] || []).includes(k);
  paintExam();
}
function moveTo(k) {
  if (k < 0 || k >= exam.qs.length) return;
  exam.i = k;
  rememberAttempt();
  showExam();
  tick();
  scrollTo(0, 0);
  $('q')?.focus({ preventScroll: true });
}
const next = () => exam.i === exam.qs.length - 1 ? askFinish() : moveTo(exam.i + 1);
function toggleFlag() {
  const on = !exam.flags.has(exam.i);
  if (on) exam.flags.add(exam.i); else exam.flags.delete(exam.i);
  rememberAttempt();
  $('flag').setAttribute('aria-pressed', on);
  paintExam();
}
function ask(html, onClose) {
  dlg.innerHTML = html;
  dlg.returnValue = '';
  dlg.className = exam && exam.paused != null ? 'cover' : '';
  dlg.onclose = () => onClose(dlg.returnValue);
  dlg.showModal();
}
/* The clock stays in view while a dialog is open, running or stopped. */
const dialogClock = () => exam.min ? '<p class="time" data-clock>' + clockText() + '</p>' : '';
function pause() {
  if (!left()) return finishExam(true);
  exam.paused ??= used();
  rememberAttempt();
  ask('<h2 id="dlg-title">Paused</h2><p>The question is hidden' + (exam.min ? ' and the clock is stopped.' : '. Your answers are kept.') + '</p>' + dialogClock() +
    '<form method="dialog" class="acts"><button class="btn btn-ink" value="go">Resume exam</button><button class="btn" value="finish">Finish exam</button><button class="btn" value="discard">Discard exam</button></form>', v => {
    if (v === 'finish') return askFinish();
    if (v === 'discard') return askDiscardExam();
    exam.start = Date.now() - exam.paused;
    exam.paused = null;
    rememberAttempt();
    if ($('q')) tick(); else route();
  });
}
function askDiscardExam() {
  ask('<h2 id="dlg-title">Discard this exam?</h2><p>Discarding removes this attempt, including its answers and flags, without recording a score.</p>' +
    '<form method="dialog" class="acts"><button class="btn btn-ink" value="keep">Back to pause</button><button class="btn" value="discard">Discard exam</button></form>',
    v => {
      if (v !== 'discard') return pause();
      exam = null;
      tick();
      rememberAttempt();
      go('#exam');
      view.focus({ preventScroll: true });
    });
}
function askFinish() {
  const open = exam.qs.length - answered(), f = exam.flags.size, paused = exam.paused != null;
  if (!open) return finishExam();
  ask('<h2 id="dlg-title">' + plural(open, 'question') + ' still open</h2><p>Blank and partial answers receive no credit.' + (f ? ' You also flagged ' + f + '.' : '') + (exam.min ? paused ? ' The clock is stopped.' : ' The clock is still running.' : '') + '</p>' + dialogClock() +
    '<form method="dialog" class="acts"><button class="btn btn-ink" value="back">' + (paused ? 'Back to pause' : 'Keep going') + '</button><button class="btn" value="finish">Finish anyway</button></form>',
    v => {
      if (!exam) return;
      if (v === 'finish') finishExam();
      else if (paused) pause();
    });
}
function finishExam(timeUp) {
  const { qs, a, flags, mode, domain, name, min } = exam, total = qs.length;
  const correct = qs.filter((q, i) => isRight(q, a[i])).length, breakdown = {};
  qs.forEach((q, i) => {
    const b = breakdown[q.t[0]] = breakdown[q.t[0]] || { correct: 0, total: 0 };
    b.total++;
    if (isRight(q, a[i])) b.correct++;
  });
  // A draft can be copied to another tab. Each submission gets its own result ID.
  const record = { id: newExamId('result'), date: new Date().toISOString(), score: Math.round(correct / total * 100), correct, total,
    duration: Math.round(min ? Math.min(used() / 1000, min * 60) : used() / 1000), label: name, mode, domain, breakdown,
    questions: qs.map((q, i) => ({ ...q, a: a[i] || [], flagged: flags.has(i) })) };
  exam = null;
  tick();
  if (dlg.open) { dlg.onclose = null; dlg.close(); }
  finished = { record, timeUp: !!timeUp, status: 'ready' };
  saveFinished();
  go('#exam');
}
async function saveFinished() {
  const f = finished;
  if (!f || f.status === 'saving' || f.status === 'saved') return;
  f.retried = f.status === 'failed';
  f.status = 'saving';
  rememberAttempt();
  paintSaveStatus();
  f.status = await saveExamResult(f.record) ? 'saved' : 'failed';
  if (finished === f) {
    rememberAttempt();
    if (page() === 'overview') repaint(); else paintSaveStatus();
  }
}
function paintSaveStatus() {
  const status = $('save-status'), retry = $('retry-save');
  if (!status || !finished) return;
  const { status: state, retried } = finished;
  status.textContent = state === 'failed' ? 'This browser could not save your result. You can review it here or try saving again.'
    : state === 'saving' ? 'Saving result…' : retried ? 'Result saved.' : '';
  status.hidden = !status.textContent;
  status.classList.toggle('low', state === 'failed');
  if (state === 'saved' && document.activeElement === retry) status.focus();
  retry.hidden = state !== 'failed' && !(state === 'saving' && retried);
  retry.setAttribute('aria-disabled', state === 'saving');
  $('again').disabled = state === 'saving';
}
function showResult() {
  const { record, timeUp } = finished, { correct, total, score, questions } = record, wrong = total - correct, reviewId = esc(record.id);
  const state = q => answerState(q, q.a);
  const tasks = tally(questions.map(q => [q.t, state(q) === 'right' ? true : state(q) === 'wrong' ? false : null]));
  const title = score >= PASS ? 'At or above the ' + PASS + '% benchmark' : plural(PASS - score, 'point') + ' under the ' + PASS + '% benchmark';
  const text = (timeUp ? 'Time ran out. ' : '') + correct + ' of ' + total + ' right. ' + (wrong ? 'Go through the ' + plural(wrong, 'question') + ' you missed while they are fresh, or select any number above.' : 'Nothing to correct.');
  view.innerHTML = '<div class="map reveal">' + cells(questions, q => (state(q) === 'right' ? ' done' : ' wrong') + (q.flagged ? ' flagged' : ''),
    (q, i) => 'style="--i:' + i + '" data-review="' + reviewId + '" data-at="' + i + '" aria-label="Review question ' + (i + 1) + ', ' + state(q) + (q.flagged ? ', flagged' : '') + '"') + '</div>' +
    row('<p class="big">' + score + '<span>%</span></p>', '<div class="verdict"><h1>' + title + '</h1><p>' + text + '</p><p id="save-status" role="status" tabindex="-1" hidden></p><div class="acts">' +
      (wrong ? '<button class="btn btn-red" type="button" data-review="' + reviewId + '" data-filter="wrong">Review missed</button>' : '') +
      '<button class="btn" type="button" id="retry-save" hidden>Retry save</button><button class="btn" type="button" id="again">New exam</button></div></div>') +
    row('<h2>Tasks in this exam</h2><p class="soft">Task scores use complete answers. Each row opens the notes for that task.</p>', sheet(tasks));
  paintSaveStatus();
}

/* ---------- Review ---------- */
let filter = 'all', jumpTo = null;
const outside = (url, text) => '<a class="src" href="' + esc(url) + '" target="_blank" rel="noopener">' + text + '<span class="sr"> (opens in a new tab)</span></a>';
function showReview(id = '') {
  const r = finished?.record.id === id ? finished.record : getSaved().history.find(x => x.id === id);
  if (!r?.questions?.length) {
    view.innerHTML = row('<h1>Exam unavailable</h1>', '<div class="empty">This attempt is no longer in your saved history. <a href="#overview">Return to overview</a></div>');
    return;
  }
  const states = r.questions.map(q => answerState(q, q.a));
  const right = states.filter(s => s === 'right').length, flagged = r.questions.filter(q => q.flagged).length;
  const tabs = [['all', 'All', r.questions.length], ['wrong', 'Missed', r.questions.length - right], ['correct', 'Right', right]];
  if (flagged) tabs.push(['flagged', 'Flagged', flagged]);
  else if (filter === 'flagged') filter = 'all';
  const shown = r.questions.map((q, n) => ({ q, n, state: states[n] })).filter(({ q, state }) =>
    filter === 'all' || (filter === 'flagged' ? q.flagged : (filter === 'correct') === (state === 'right')));
  const answer = (o, k, m) => '<div class="ans' + (k ? ' ok' : m ? ' no' : '') + '">' + icon(k ? ICON.yes : m ? ICON.no : ICON.none) + '<span>' + esc(o) + '</span>' +
    (k ? '<small>' + (m ? 'Correct, your answer' : 'Correct answer') + '</small>' : m ? '<small>Your answer</small>' : '') + '</div>';
  const side = '<h1>' + esc(examName(r)) + ', ' + r.score + '%</h1><p>' + when(r) + '. ' + r.correct + ' of ' + r.total + ' right in ' + took(r.duration) + '.</p><div class="filters' + (flagged ? ' has-flags' : '') + '" role="group" aria-label="Show questions">' +
    tabs.map(t => '<button type="button" data-filter-set="' + t[0] + '" aria-pressed="' + (filter === t[0]) + '">' + t[1] + '<span class="num">' + t[2] + '</span></button>').join('') + '</div>';
  view.innerHTML = row(side, '<div class="rev">' + (shown.map(({ q, n, state }) => {
    const label = { right: 'Right', wrong: 'Wrong', blank: 'Skipped', partial: 'Partial answer' }[state];
    const flag = q.flagged ? '<small class="review-flag">' + icon(ICON.flag) + 'Flagged</small>' : '';
    return '<article id="r' + n + '"><p class="mark ' + (state === 'right' ? 'ok' : 'no') + '"><span><span class="sr">Question </span>' + (n + 1) + '</span><small>' + label + '</small>' + flag + '</p><div><h2>' + esc(q.q) + '</h2>' + q.o.map((o, k) => answer(o, q.c.includes(k), q.a.includes(k))).join('') +
      '<p class="why">' + esc(q.ex) + '</p><p class="srcs">' + (moduleById(q.t) ? '<a class="src" href="#study/' + q.t + '">Notes: ' + esc(taskTitle(q.t)) + '</a>' : '') + outside(questionById.get(q.id)?.src || q.src, 'AWS source') + '</p></div></article>';
  }).join('') || '<p class="empty">' + (filter === 'wrong' ? 'You did not miss any in this exam.' : 'You did not get any right in this exam.') + '</p>') + '</div>', 'full');
}

/* ---------- Study guide ---------- */
function showStudy(id) {
  const saved = getSaved(), at = modules.findIndex(m => m.id === id), m = modules[at], isDone = x => saved.completedModules.includes(x.id);
  if (!m) {
    const score = {}, back = moduleById(saved.lastModule), done = doneCount(saved);
    progress(saved.history).tasks.forEach(t => { if (t.n) score[t.t] = t.pct; });
    view.innerHTML = row('<h1>Study guide</h1><p>One module for each official exam task. The percentage is how you do on that task.</p><p class="soft">' + done + ' of ' + modules.length + ' modules completed.</p>' + (back ? '<div class="acts"><a class="btn btn-ink" href="#study/' + back.id + '">Continue module ' + back.id + '</a></div>' : ''),
      '<nav class="mods" aria-label="Modules">' + Object.keys(DOMAINS).map(d => domainHead(d, '', 'h2') + modules.filter(x => x.domain === +d).map(x =>
        '<a href="#study/' + x.id + '"><span class="num">' + x.id + '</span><span><span class="t">' + esc(x.title) + '</span>' + (isDone(x) ? '<small class="done">' + icon(ICON.yes) + 'Completed</small>' : '') + '</span><span class="num' + (score[x.id] < PASS ? ' low' : '') + '">' + (score[x.id] != null ? score[x.id] + '%' : '') + '</span></a>').join('')).join('') + '</nav>', 'full');
    return;
  }
  if (saved.lastModule !== m.id) changeSaved(s => { s.lastModule = m.id; }); // the reading place is optional
  const prev = modules[at - 1], nxt = modules[at + 1], d = DOMAINS[m.domain];
  const parts = [
    ['Core architecture concepts', m.concepts.map(c => '<h3>' + esc(c[0]) + '</h3><p>' + esc(c[1]) + '</p>').join('')],
    ['Decision patterns', '<ul>' + m.decisions.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>'],
    ['Exam lens', '<p>' + esc(m.tip) + '</p>'],
    ['Official AWS sources', '<ul>' + m.sources.map(s => '<li>' + outside(s[1], esc(s[0])) + '</li>').join('') + '</ul>']
  ];
  view.innerHTML = row('<label class="sr" for="mod">Module</label><select class="field" id="mod">' + modules.map(x => '<option value="' + x.id + '"' + (x === m ? ' selected' : '') + '>' + x.id + ' ' + esc(x.title) + '</option>').join('') + '</select>' +
    '<nav class="toc" aria-label="On this page"><h2>On this page</h2>' + parts.map((p, i) => '<a href="#s' + i + '" data-jump="s' + i + '">' + p[0] + '</a>').join('') + '</nav>',
    '<div class="read"><article><h1>' + esc(m.title) + '</h1><div class="prose"><p class="soft">Task ' + m.id + '. ' + esc(d.full) + ', ' + d.weight + '% of the exam.</p><p>' + esc(m.summary) + '</p>' +
    parts.map((p, i) => '<h2 id="s' + i + '">' + p[0] + '</h2>' + p[1]).join('') + '</div>' +
    '<div class="acts"><button class="btn' + (isDone(m) ? '' : ' btn-ink') + '" type="button" id="done" data-module="' + m.id + '" aria-pressed="' + isDone(m) + '">' + doneLabel(isDone(m)) + '</button></div><div class="turn">' +
    (prev ? '<a href="#study/' + prev.id + '">Previous: ' + esc(prev.title) + '</a>' : '') + (nxt ? '<a class="fwd" href="#study/' + nxt.id + '">Next: ' + esc(nxt.title) + '</a>' : '') + '</div></article></div>', 'full');
}
const doneLabel = on => on ? icon(ICON.yes) + 'Completed' : 'Mark as completed';
async function toggleDone() {
  const b = $('done'), on = b.getAttribute('aria-pressed') !== 'true';
  if (!await setListed('completedModules', b.dataset.module, on)) return cannotSave();
  b.setAttribute('aria-pressed', on);
  b.classList.toggle('btn-ink', !on);
  b.innerHTML = doneLabel(on);
}

/* ---------- Flashcards ---------- */
const deck = { cards: FLASHCARDS, q: '', cat: 'all', open: false };
function showCards() {
  const cats = [...new Set(FLASHCARDS.map(c => c.category))].sort();
  view.innerHTML = row('<h1>Flashcards</h1><p>Say what it does and when to choose it before you turn the card.</p><div class="tools">' +
    '<label class="search"><span class="sr">Search cards</span><input class="field" type="search" id="find" placeholder="Search cards" value="' + esc(deck.q) + '"></label>' +
    '<label class="cat"><span class="sr">Category</span><select class="field" id="cat"><option value="all">All categories</option>' + cats.map(c => '<option' + (deck.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></label>' +
    '<button class="btn" type="button" id="turn"></button><button class="btn" type="button" id="shuffle">Shuffle cards</button></div><p class="soft" id="n-cards" aria-live="polite"></p>', '<div class="cards" id="cards"></div>', 'full');
  paintCards();
}
function cardHtml(c, open, hint) {
  return '<button type="button" class="card" aria-pressed="' + open + '"><span class="front">' + esc(c.term) + '<small>' + esc(c.category) + (hint ? '<b>Turn the card</b>' : '') + '</small></span>' +
    '<span class="back"><span><b>' + esc(c.term) + '</b>' + esc(c.definition) + '</span><span>Choose it for: ' + esc(c.use) + '</span><span>Watch for: ' + esc(c.watch) + '</span></span></button>';
}
const masterLabel = (on, c) => icon(ICON.yes) + (on ? 'Mastered' : 'Mark as mastered') + '<span class="sr">: ' + esc(c.term) + '</span>';
function countCards(n, note = '') {
  $('n-cards').textContent = note + plural(n, 'card') + ' shown. ' + masteredCount(getSaved()) + ' of ' + FLASHCARDS.length + ' mastered.';
}
function paintCards(note) {
  const q = deck.q.trim().toLowerCase(), known = getSaved().masteredCards;
  const list = deck.cards.filter(c => (deck.cat === 'all' || c.category === deck.cat) && (!q || [c.term, c.definition, c.use, c.watch].join(' ').toLowerCase().includes(q)));
  $('turn').textContent = deck.open ? 'Hide answers' : 'Show answers';
  countCards(list.length, note);
  $('cards').innerHTML = list.map(c => '<div class="deck">' + cardHtml(c, deck.open) + '<button type="button" class="master" data-card="' + c.id + '" aria-pressed="' + known.includes(c.id) + '">' + masterLabel(known.includes(c.id), c) + '</button></div>').join('') ||
    '<div class="empty"><strong>No card matches</strong>Try part of the service name, or choose all categories.</div>';
}
async function toggleMastered(b) {
  const on = b.getAttribute('aria-pressed') !== 'true';
  if (!await setListed('masteredCards', +b.dataset.card, on)) return cannotSave();
  b.setAttribute('aria-pressed', on);
  b.innerHTML = masterLabel(on, FLASHCARDS.find(c => c.id === +b.dataset.card));
  if ($('n-cards')) countCards(document.querySelectorAll('.deck').length);
}

/* ---------- Resources ---------- */
function showResources() {
  view.innerHTML = row('<h1>Resources</h1><p>Pages owned by AWS. Start with the exam guide, then use the documentation to fill the gaps.</p><div class="acts"><a class="btn btn-ink" href="' + links.exam + '" target="_blank" rel="noopener">Open the exam guide<span class="sr"> (opens in a new tab)</span></a></div>' +
    '<p class="soft">This is an independent project. It is not made or endorsed by AWS. Services and the exam can change, so the AWS pages always come first.</p>',
    '<div class="mods plain">' + resources.map(x => '<a href="' + esc(x.url) + '" target="_blank" rel="noopener"><span><span class="t">' + esc(x.title) + '</span><small>' + esc(x.desc) + '</small></span>' + icon(ICON.go) + '<span class="sr">(opens in a new tab)</span></a>').join('') + '</div>', 'full');
}

/* ---------- Routing and events ---------- */
function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
const pages = { overview: showOverview, exam: showExam, study: showStudy, cards: showCards, resources: showResources, review: showReview };
const OLD_PAGES = { dashboard: 'overview', practice: 'exam', flashcards: 'cards' }; // links from before the redesign
const page = () => {
  const name = location.hash.slice(1).split('/')[0];
  return pages[name] ? name : OLD_PAGES[name] || 'overview';
};
function route() {
  const name = page();
  document.body.classList.toggle('in-exam', name === 'exam' && !!exam);
  pages[name](location.hash.split('/')[1]);
  document.querySelectorAll('[data-nav]').forEach(a => {
    if (a.dataset.nav === (name === 'review' ? 'exam' : name)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  scrollTo(0, 0);
  if (jumpTo && $(jumpTo)) $(jumpTo).scrollIntoView();
  jumpTo = null;
  if (exam) tick();
  if (name === 'exam' && exam?.paused != null && !dlg.open) pause();
}
function repaint() { const y = scrollY; route(); scrollTo(0, y); }
function askClear() {
  ask('<h2 id="dlg-title">Clear saved progress?</h2><p>Clearing removes your saved exams and task scores from this browser. Clearing everything also removes completed modules and mastered cards. It cannot be undone.</p>' +
    '<form method="dialog" class="acts"><button class="btn btn-ink" value="keep">Keep it</button><button class="btn" value="exams">Clear exams</button><button class="btn" value="all">Clear everything</button></form>',
    async v => {
      if (v !== 'exams' && v !== 'all') return;
      const cleared = await changeSaved(saved => {
        saved.history = [];
        if (v === 'all') Object.assign(saved, { completedModules: [], masteredCards: [], lastModule: null });
      });
      if (!cleared) return cannotSave();
      if (finished?.status === 'saved') finished = null;
      route();
    });
}
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('theme', t); } catch (e) { /* choice lasts for this visit */ }
  document.querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-pressed', b.dataset.themeSet === t));
}
const buttons = {
  pause, next, flag: toggleFlag, finish: askFinish, clear: askClear, done: toggleDone,
  prev: () => moveTo(exam.i - 1),
  again: () => discardUnsaved(() => { finished = null; rememberAttempt(); go('#exam'); }),
  'retry-save': saveFinished,
  older: () => { allShown = !allShown; repaint(); $('older')?.focus({ preventScroll: true }); },
  turn: () => { deck.open = !deck.open; paintCards(); },
  shuffle: () => { deck.cards = shuffle(deck.cards); deck.open = false; paintCards('Deck shuffled. '); }
};
addEventListener('hashchange', () => { route(); if (!document.activeElement || document.activeElement === document.body) view.focus({ preventScroll: true }); });
/* Another tab saved something. Show it here too, unless an exam or a dialog is open. */
addEventListener('storage', e => {
  if (e.key === KEY && !dlg.open && (page() === 'overview' || (page() === 'exam' && !exam && !finished))) repaint();
});
document.addEventListener('input', e => {
  if (e.target.name === 'opt') choose(+e.target.value, e.target);
  if (e.target.id === 'find') { deck.q = e.target.value; paintCards(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'cat') { deck.cat = e.target.value; paintCards(); }
  if (e.target.id === 'mod') go('#study/' + e.target.value);
});
document.addEventListener('click', e => {
  const el = e.target.closest('button,a');
  if (!el) return;
  const d = el.dataset;
  if (buttons[el.id]) buttons[el.id]();
  else if (d.start) startExam(d.start);
  else if (d.go) { mapOpen = wide.matches; moveTo(+d.go); }
  else if (d.review) { filter = d.filter || 'all'; jumpTo = d.at ? 'r' + d.at : null; go('#review/' + d.review); }
  else if (d.filterSet) { filter = d.filterSet; route(); document.querySelector('[data-filter-set="' + filter + '"]').focus(); }
  else if (d.themeSet) setTheme(d.themeSet);
  else if (d.card) toggleMastered(el);
  else if (d.jump) { e.preventDefault(); $(d.jump).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
  else if (el.matches('button.card')) el.setAttribute('aria-pressed', el.getAttribute('aria-pressed') !== 'true');
  else if (el.classList.contains('skip')) { e.preventDefault(); view.focus(); }
});
/* Safari does not draw its focus ring when the arrow keys move between answers. */
for (const type of ['keydown', 'pointerdown']) addEventListener(type, () => document.body.classList.toggle('by-key', type === 'keydown'), true);
addEventListener('keydown', e => {
  if (dlg.open) {
    // Keep Tab inside the dialog, so a paused question can never be reached.
    const all = [...dlg.querySelectorAll('button')], end = e.shiftKey ? all[0] : all[all.length - 1];
    if (e.key === 'Tab' && (document.activeElement === end || !dlg.contains(document.activeElement))) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); }
    return;
  }
  if (!exam || e.ctrlKey || e.metaKey || e.altKey || !$('q')) return;
  const k = e.key.toLowerCase(), i = k.length === 1 ? LETTERS.toLowerCase().indexOf(k) : -1;
  if (k === 'n') next();
  else if (k === 'p') moveTo(exam.i - 1);
  else if (k === 'f') toggleFlag();
  else if (i > -1 && i < exam.qs[exam.i].o.length) {
    const input = document.querySelectorAll('[name=opt]')[i];
    input.focus();
    choose(i, input);
  }
});
addEventListener('beforeunload', e => {
  if (!canRecover && (exam || (finished && finished.status !== 'saved'))) e.preventDefault();
});
let savedTheme = null;
try { savedTheme = localStorage.getItem('theme'); } catch (e) { /* use the system theme */ }
setTheme(savedTheme || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'));
restoreAttempt();
route();
