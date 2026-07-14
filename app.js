(() => {
  "use strict";

  const DATA = window.SAA_DATA;
  const STORAGE_KEY = "architectReviewSaaC03V1";
  const views = ["dashboard", "study", "practice", "flashcards", "resources"];
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const safe = value => String(value ?? "").replace(/[&<>'"]/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[ch]));
  const externalIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3h7v7M10 14 21 3M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6"/></svg>';
  const checkIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';
  const arrowIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
  const clockIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const questionIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.7 9a2.4 2.4 0 1 1 3.6 2.1c-.8.5-1.3.9-1.3 1.9M12 17h.01"/></svg>';
  const bookIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H11v17H6.5A2.5 2.5 0 0 0 4 22V5.5ZM20 5.5A2.5 2.5 0 0 0 17.5 3H13v17h4.5A2.5 2.5 0 0 1 20 22V5.5Z"/></svg>';
  const cardsIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="15" height="14" rx="2"/><path d="m7 5 .6-1.5A2 2 0 0 1 10 2.3l9.4 3.4A2 2 0 0 1 20.6 8L18 15"/></svg>';
  const targetIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></svg>';

  let state = loadState();
  let currentView = "dashboard";
  let currentModule = state.lastModule || "1.1";
  let resultReviewFilter = "all";
  let flashFilter = "All";
  let flashIndex = 0;
  let flashFlipped = false;
  let exam = null;
  let timerHandle = null;
  let toastHandle = null;

  function loadState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
      return {
        completedModules: Array.isArray(parsed?.completedModules) ? parsed.completedModules : [],
        masteredCards: Array.isArray(parsed?.masteredCards) ? parsed.masteredCards : [],
        history: Array.isArray(parsed?.history) ? parsed.history.slice(0, 20) : [],
        lastModule: parsed?.lastModule || "1.1"
      };
    } catch (_) {
      return { completedModules: [], masteredCards: [], history: [], lastModule: "1.1" };
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function toast(message) {
    const el = $("#toast");
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastHandle);
    toastHandle = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function setView(view, updateHash = true) {
    if (!views.includes(view)) view = "dashboard";
    currentView = view;
    $$(".view").forEach(el => {
      const active = el.id === `${view}-view`;
      el.classList.toggle("active", active);
      el.hidden = !active;
      el.setAttribute("aria-hidden", String(!active));
    });
    $$(".nav-button").forEach(el => {
      const active = el.dataset.view === view;
      el.classList.toggle("active", active);
      if (active) el.setAttribute("aria-current", "page");
      else el.removeAttribute("aria-current");
    });
    if (updateHash && location.hash !== `#${view}`) history.replaceState(null, "", `#${view}`);
    renderView(view);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderView(view) {
    if (view === "dashboard") renderDashboard();
    if (view === "study") renderStudy();
    if (view === "practice") renderPractice();
    if (view === "flashcards") renderFlashcards();
    if (view === "resources") renderResources();
  }

  function historyDomainStats(domain) {
    let correct = 0, total = 0;
    state.history.forEach(item => {
      const row = item.breakdown?.[domain];
      if (row) { correct += row.correct; total += row.total; }
    });
    return { correct, total, percent: total ? Math.round(correct / total * 100) : 0 };
  }

  function renderDashboard() {
    const completed = state.completedModules.length;
    const mastered = state.masteredCards.length;
    const answered = state.history.reduce((sum, item) => sum + item.total, 0);
    const best = state.history.length ? Math.max(...state.history.map(item => item.score)) : 0;
    const domainRows = Object.entries(DATA.domains).map(([id, domain]) => {
      const stat = historyDomainStats(id);
      return `<div class="domain-row" style="--domain-color:${domain.color}">
        <div class="domain-label"><span class="domain-dot"></span><span>${safe(domain.name)} <small>(${domain.weight}%)</small></span></div>
        <div class="progress-track" aria-label="${safe(domain.name)} accuracy ${stat.percent}%"><div class="progress-bar" style="width:${stat.percent}%"></div></div>
        <span class="domain-score">${stat.total ? `${stat.percent}%` : "—"}</span>
      </div>`;
    }).join("");
    const historyRows = state.history.slice(0, 4).map(item => `<div class="history-row">
      <div class="history-score ${item.score < 72 ? "fail" : ""}">${item.score}%</div>
      <div class="history-copy"><strong>${safe(item.label)}</strong><small>${item.correct}/${item.total} correct · ${safe(formatDate(item.date))}</small></div>
      <span class="history-time">${safe(formatDuration(item.duration))}</span>
    </div>`).join("");

    $("#dashboard-view").innerHTML = `
      <div class="hero">
        <div>
          <p class="eyebrow">Official blueprint aligned</p>
          <h1 id="dashboard-title"><span class="hero-title-accent">AWS</span> Solution Architect Associate Reviewer</h1>
          <p class="hero-copy">Build the decision-making skills behind secure, resilient, high-performing, and cost-optimized designs—mapped directly to the SAA-C03 exam domains.</p>
          <div class="hero-actions">
            <button class="button" data-go="practice">${targetIcon} Start practice</button>
            <button class="button secondary" data-go="study">${bookIcon} Continue studying</button>
          </div>
          <div class="exam-facts" aria-label="Exam facts">
            <div class="exam-fact"><strong>65</strong><span>questions</span></div>
            <div class="exam-fact"><strong>130 min</strong><span>exam duration</span></div>
            <div class="exam-fact"><strong>720</strong><span>scaled pass score</span></div>
            <div class="exam-fact"><strong>4</strong><span>content domains</span></div>
          </div>
        </div>
        <div class="hero-visual" aria-hidden="true">
          <div class="blueprint-ring"></div>
          <div class="score-orbit"><div><strong>${best || "—"}${best ? "%" : ""}</strong><span>${best ? "best practice score" : "practice to calibrate"}</span></div></div>
          <span class="orbit-label one">SECURE · 30%</span><span class="orbit-label two">RESILIENT · 26%</span>
        </div>
      </div>
      <div class="grid stats-grid">
        ${statCard("Study coverage", `${completed}/14`, `${Math.round(completed / 14 * 100)}% of blueprint tasks`, bookIcon, "var(--secure)")}
        ${statCard("Cards mastered", `${mastered}/42`, "service decisions retained", cardsIcon, "var(--performance)")}
        ${statCard("Questions answered", answered, `${state.history.length} completed session${state.history.length === 1 ? "" : "s"}`, questionIcon, "var(--resilient)")}
        ${statCard("Best practice score", best ? `${best}%` : "—", "72% study benchmark", targetIcon, "var(--cost)")}
      </div>
      <div class="grid two-column">
        <section class="card card-pad">
          <div class="card-heading"><h2>Domain performance</h2><button class="text-button" data-go="practice">Practice now</button></div>
          <div class="domain-list">${domainRows}</div>
        </section>
        <section class="card card-pad">
          <div class="card-heading"><h2>Recent sessions</h2><button class="text-button" data-go="practice">View practice</button></div>
          <div class="activity-list">${historyRows || `<div class="empty-state">${targetIcon}<div><strong>No sessions yet</strong><br><small>Your practice history will appear here.</small></div></div>`}</div>
        </section>
      </div>`;
    $$('[data-go]', $("#dashboard-view")).forEach(btn => btn.addEventListener("click", () => setView(btn.dataset.go)));
  }

  function statCard(label, value, detail, icon, color) {
    return `<article class="card stat-card" style="--stat-color:${color}"><div class="stat-top"><span>${safe(label)}</span><span class="stat-icon">${icon}</span></div><strong class="stat-value">${safe(value)}</strong><span class="stat-detail">${safe(detail)}</span></article>`;
  }

  function renderStudy() {
    const module = DATA.modules.find(item => item.id === currentModule) || DATA.modules[0];
    const domain = DATA.domains[module.domain];
    const completed = state.completedModules.includes(module.id);
    const index = DATA.modules.indexOf(module);
    const nav = DATA.modules.map(item => {
      const d = DATA.domains[item.domain];
      return `<button class="module-nav-button ${item.id === module.id ? "active" : ""}" data-module="${item.id}" style="--domain-color:${d.color}">
        <span class="module-num">${item.id}</span><span><strong>${safe(item.title)}</strong><small>${safe(d.name)}</small></span>
        ${state.completedModules.includes(item.id) ? `<span class="complete-check">${checkIcon}</span>` : ""}
      </button>`;
    }).join("");
    const concepts = module.concepts.map(item => `<div class="concept"><strong>${safe(item[0])}</strong><p>${safe(item[1])}</p></div>`).join("");
    const decisions = module.decisions.map(item => `<li>${safe(item)}</li>`).join("");
    const sources = module.sources.map(item => `<a class="source-link" href="${safe(item[1])}" target="_blank" rel="noopener">${externalIcon}${safe(item[0])}</a>`).join("");

    $("#study-view").innerHTML = `
      <div class="page-header"><div><p class="eyebrow">14 official task statements</p><h1 id="study-title">Study the blueprint</h1><p>Each module translates one SAA-C03 task into architecture choices, exam signals, and AWS documentation.</p></div><span class="exam-chip"><span class="status-dot"></span>${state.completedModules.length}/14 complete</span></div>
      <div class="study-layout">
        <aside class="card study-sidebar"><div class="study-sidebar-title">Exam tasks</div><nav class="module-nav" aria-label="Study modules">${nav}</nav></aside>
        <article class="card module-article" style="--domain-color:${domain.color}">
          <header class="module-hero"><span class="domain-tag">Domain ${module.domain} · Task ${module.id} · ${domain.weight}% domain</span><h2>${safe(module.title)}</h2><p>${safe(module.summary)}</p></header>
          <div class="module-body">
            <section class="module-section"><h3>Core architecture concepts</h3><div class="concept-grid">${concepts}</div></section>
            <section class="module-section"><h3>Decision patterns</h3><ul class="decision-list">${decisions}</ul></section>
            <section class="module-section"><div class="exam-tip"><strong>Exam lens:</strong> ${safe(module.tip)}</div></section>
            <section class="module-section"><h3>Official AWS sources</h3><div class="source-list">${sources}</div></section>
            <footer class="module-footer">
              <button class="button secondary" id="previous-module" ${index === 0 ? "disabled" : ""}>Previous task</button>
              <button class="button ${completed ? "secondary" : ""}" id="complete-module">${completed ? `${checkIcon} Completed` : `${checkIcon} Mark complete`}</button>
              <button class="button secondary" id="next-module" ${index === DATA.modules.length - 1 ? "disabled" : ""}>Next task ${arrowIcon}</button>
            </footer>
          </div>
        </article>
      </div>`;
    $$('[data-module]', $("#study-view")).forEach(btn => btn.addEventListener("click", () => selectModule(btn.dataset.module)));
    $("#previous-module").addEventListener("click", () => index > 0 && selectModule(DATA.modules[index - 1].id));
    $("#next-module").addEventListener("click", () => index < DATA.modules.length - 1 && selectModule(DATA.modules[index + 1].id));
    $("#complete-module").addEventListener("click", toggleModuleComplete);
  }

  function selectModule(id) {
    currentModule = id;
    state.lastModule = id;
    saveState();
    renderStudy();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggleModuleComplete() {
    const i = state.completedModules.indexOf(currentModule);
    if (i >= 0) { state.completedModules.splice(i, 1); toast("Module marked incomplete."); }
    else { state.completedModules.push(currentModule); toast("Module completed."); }
    saveState();
    renderStudy();
  }

  function renderPractice() {
    if (exam?.finished) return renderResults();
    if (exam) return renderQuestion();
    const domainButtons = Object.entries(DATA.domains).map(([id, d]) => `<button class="button secondary domain-start" data-domain="${id}" style="border-color:color-mix(in srgb, ${d.color} 35%, var(--border))">${safe(d.name)}</button>`).join("");
    $("#practice-view").innerHTML = `
      <div class="page-header"><div><p class="eyebrow">65 original questions</p><h1 id="practice-title">Practice architecture decisions</h1><p>Questions mirror the official response types and domain mix. They are original study items—not official AWS exam questions.</p></div></div>
      <div class="mode-grid">
        <article class="card mode-card recommended" style="--mode-color:var(--orange)"><span class="ribbon">START HERE</span><div class="mode-icon">${targetIcon}</div><h2>Quick sprint</h2><p>A weighted 10-question set for a focused daily review across all four domains.</p><div class="mode-meta"><span>${questionIcon}10 questions</span><span>${clockIcon}20 min</span></div><button class="button start-mode" data-mode="quick">Start sprint</button></article>
        <article class="card mode-card" style="--mode-color:var(--resilient)"><div class="mode-icon">${clockIcon}</div><h2>Exam simulation</h2><p>The full 65-question, 130-minute format with the official SAA-C03 domain weighting.</p><div class="mode-meta"><span>${questionIcon}65 questions</span><span>${clockIcon}130 min</span></div><button class="button secondary start-mode" data-mode="full">Start simulation</button></article>
        <article class="card mode-card" style="--mode-color:var(--performance)"><div class="mode-icon">${bookIcon}</div><h2>Domain drill</h2><p>Work through every practice question in one exam domain without a timer.</p><div class="mode-meta"><span>${questionIcon}13–20 questions</span><span>${clockIcon}Untimed</span></div><div class="card-actions">${domainButtons}</div></article>
      </div>
      <div class="disclaimer"><strong>Scoring note:</strong> AWS reports a scaled score from 100–1,000 with 720 as the minimum passing score. The 72% marker in this app is only a convenient study benchmark; it does not convert raw practice accuracy into an AWS scaled score.</div>`;
    $$(".start-mode", $("#practice-view")).forEach(btn => btn.addEventListener("click", () => startExam(btn.dataset.mode)));
    $$(".domain-start", $("#practice-view")).forEach(btn => btn.addEventListener("click", () => startExam("domain", Number(btn.dataset.domain))));
  }

  function shuffle(items) {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function startExam(mode, domain = null) {
    resultReviewFilter = "all";
    let questions;
    if (mode === "full") questions = shuffle(DATA.questions);
    else if (mode === "domain") questions = shuffle(DATA.questions.filter(q => q.d === domain));
    else {
      const counts = {1:3,2:3,3:2,4:2};
      questions = shuffle(Object.entries(counts).flatMap(([d, count]) => shuffle(DATA.questions.filter(q => q.d === Number(d))).slice(0, count)));
    }
    exam = {
      mode, domain, questions, current:0, answers:{}, flags:[],
      remaining: mode === "full" ? 130 * 60 : mode === "quick" ? 20 * 60 : null,
      initialSeconds: mode === "full" ? 130 * 60 : mode === "quick" ? 20 * 60 : null,
      startedAt: Date.now(), paused:false, finished:false
    };
    startTimer();
    renderPractice();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startTimer() {
    clearInterval(timerHandle);
    if (!exam || exam.remaining == null || exam.finished) return;
    timerHandle = setInterval(() => {
      if (!exam || exam.paused || exam.finished) return;
      exam.remaining -= 1;
      const timer = $("#exam-timer");
      if (timer) {
        timer.querySelector("span").textContent = formatTime(exam.remaining);
        timer.classList.toggle("warning", exam.remaining <= 300);
      }
      if (exam.remaining <= 0) submitExam(true);
    }, 1000);
  }

  function renderQuestion() {
    const q = exam.questions[exam.current];
    const selected = exam.answers[q.id] || [];
    const domain = DATA.domains[q.d];
    const answered = Object.keys(exam.answers).filter(id => exam.answers[id]?.length).length;
    const progress = Math.round((exam.current + 1) / exam.questions.length * 100);
    const options = q.o.map((option, i) => `<label class="option ${selected.includes(i) ? "selected" : ""}">
      <input type="${q.multi ? "checkbox" : "radio"}" name="answer" value="${i}" ${selected.includes(i) ? "checked" : ""}>
      <span class="option-marker">${String.fromCharCode(65 + i)}</span><span class="option-text">${safe(option)}</span>
    </label>`).join("");
    const jumps = exam.questions.map((item, i) => `<button class="question-jump ${i === exam.current ? "current" : ""} ${exam.answers[item.id]?.length ? "answered" : ""} ${exam.flags.includes(item.id) ? "flagged" : ""}" data-jump="${i}" aria-label="Question ${i + 1}${exam.answers[item.id]?.length ? ", answered" : ""}${exam.flags.includes(item.id) ? ", flagged" : ""}">${i + 1}</button>`).join("");
    const label = exam.mode === "full" ? "Exam simulation" : exam.mode === "quick" ? "Quick sprint" : `${DATA.domains[exam.domain].name} drill`;

    $("#practice-view").innerHTML = `
      <div class="quiz-top">
        <div class="quiz-progress"><div class="quiz-progress-row"><span>${safe(label)}</span><span>${exam.current + 1} / ${exam.questions.length}</span></div><div class="progress-track"><div class="progress-bar" style="--domain-color:var(--orange);width:${progress}%"></div></div></div>
        ${exam.remaining == null ? "" : `<div class="timer ${exam.remaining <= 300 ? "warning" : ""}" id="exam-timer">${clockIcon}<span>${formatTime(exam.remaining)}</span></div>`}
      </div>
      <div class="quiz-shell">
        <section class="card question-card" style="--domain-color:${domain.color}">
          <div class="question-meta"><span class="domain-tag">Domain ${q.d} · ${safe(domain.name)}</span><span class="selection-hint">${q.multi ? `Select ${q.c.length} responses` : "Select one response"}</span></div>
          <h2>${safe(q.q)}</h2>
          <div class="options">${options}</div>
          <footer class="question-footer">
            <button class="button secondary flag-button ${exam.flags.includes(q.id) ? "active" : ""}" id="flag-question">${exam.flags.includes(q.id) ? "Flagged" : "Flag for review"}</button>
            <div><button class="button secondary" id="previous-question" ${exam.current === 0 ? "disabled" : ""}>Previous</button><button class="button" id="next-question">${exam.current === exam.questions.length - 1 ? "Review" : `Next ${arrowIcon}`}</button></div>
          </footer>
        </section>
        <aside class="card quiz-sidebar">
          <div class="card-heading"><h3>Question map</h3><span class="selection-hint">${answered}/${exam.questions.length}</span></div>
          <div class="question-grid">${jumps}</div>
          <div class="quiz-legend"><span class="legend-key"><span class="legend-swatch" style="background:var(--orange)"></span>Current</span><span class="legend-key"><span class="legend-swatch" style="background:rgba(65,214,163,.2)"></span>Answered</span><span class="legend-key"><span class="legend-swatch" style="background:var(--yellow)"></span>Flagged</span></div>
          <div class="card-actions">
            ${exam.remaining == null ? "" : `<button class="button secondary" id="pause-exam">${exam.paused ? "Resume" : "Pause"}</button>`}
            <button class="button secondary" id="finish-exam">Finish & score</button>
            <button class="button ghost" id="exit-exam">Exit session</button>
          </div>
        </aside>
      </div>`;
    $$(".option input", $("#practice-view")).forEach(input => input.addEventListener("change", () => selectAnswer(q, Number(input.value))));
    $$("[data-jump]", $("#practice-view")).forEach(btn => btn.addEventListener("click", () => { exam.current = Number(btn.dataset.jump); renderQuestion(); }));
    $("#previous-question").addEventListener("click", () => { exam.current -= 1; renderQuestion(); });
    $("#next-question").addEventListener("click", () => { if (exam.current < exam.questions.length - 1) { exam.current += 1; renderQuestion(); } else showReviewSummary(); });
    $("#flag-question").addEventListener("click", () => toggleFlag(q.id));
    $("#finish-exam").addEventListener("click", showReviewSummary);
    $("#exit-exam").addEventListener("click", () => { clearInterval(timerHandle); exam = null; renderPractice(); toast("Practice session closed."); });
    if ($("#pause-exam")) $("#pause-exam").addEventListener("click", togglePause);
    if (exam.paused) showPauseOverlay();
  }

  function selectAnswer(q, index) {
    const selected = exam.answers[q.id] || [];
    if (!q.multi) exam.answers[q.id] = [index];
    else if (selected.includes(index)) exam.answers[q.id] = selected.filter(i => i !== index);
    else if (selected.length < q.c.length) exam.answers[q.id] = [...selected, index];
    else { toast(`Select exactly ${q.c.length} responses.`); return; }
    renderQuestion();
  }

  function toggleFlag(id) {
    exam.flags = exam.flags.includes(id) ? exam.flags.filter(item => item !== id) : [...exam.flags, id];
    renderQuestion();
  }

  function togglePause() {
    exam.paused = !exam.paused;
    renderQuestion();
  }

  function showPauseOverlay() {
    const shell = $(".quiz-shell");
    if (!shell) return;
    shell.style.filter = "blur(5px)";
    shell.style.pointerEvents = "none";
    const overlay = document.createElement("div");
    overlay.className = "modal-backdrop";
    overlay.innerHTML = `<section class="modal" role="dialog" aria-modal="true" aria-label="Exam paused"><span class="modal-icon">${clockIcon}</span><h2>Session paused</h2><p>The timer is stopped. Resume when you are ready.</p><button class="button" id="resume-overlay">Resume session</button></section>`;
    $("#practice-view").appendChild(overlay);
    $("#resume-overlay").addEventListener("click", togglePause);
  }

  function showReviewSummary() {
    const unanswered = exam.questions.filter(q => !exam.answers[q.id]?.length).length;
    const flagged = exam.flags.length;
    $("#practice-view").innerHTML = `<section class="card card-pad" style="max-width:720px;margin:auto;text-align:center"><span class="modal-icon" style="margin-inline:auto">${questionIcon}</span><p class="eyebrow">Before scoring</p><h1 id="practice-title" style="font-size:2.4rem;margin-inline:auto">Review your session</h1><p class="hero-copy" style="margin-inline:auto">${unanswered ? `${unanswered} question${unanswered === 1 ? " is" : "s are"} unanswered.` : "Every question has a response."} ${flagged ? `${flagged} question${flagged === 1 ? " is" : "s are"} flagged.` : "No questions are flagged."}</p><div class="hero-actions" style="justify-content:center"><button class="button secondary" id="return-exam">Return to questions</button><button class="button" id="confirm-submit">Submit and score</button></div></section>`;
    $("#return-exam").addEventListener("click", renderQuestion);
    $("#confirm-submit").addEventListener("click", () => submitExam(false));
  }

  function sameAnswers(a = [], b = []) {
    return a.length === b.length && [...a].sort().every((value, i) => value === [...b].sort()[i]);
  }

  function submitExam(timedOut) {
    if (!exam || exam.finished) return;
    clearInterval(timerHandle);
    let correct = 0;
    const breakdown = {};
    exam.questions.forEach(q => {
      const right = sameAnswers(exam.answers[q.id] || [], q.c);
      if (right) correct += 1;
      breakdown[q.d] ||= { correct:0, total:0 };
      breakdown[q.d].total += 1;
      if (right) breakdown[q.d].correct += 1;
    });
    const score = Math.round(correct / exam.questions.length * 100);
    const elapsed = exam.initialSeconds == null ? Math.round((Date.now() - exam.startedAt) / 1000) : exam.initialSeconds - Math.max(0, exam.remaining);
    const label = exam.mode === "full" ? "Exam simulation" : exam.mode === "quick" ? "Quick sprint" : `${DATA.domains[exam.domain].name} drill`;
    const result = { date:new Date().toISOString(), score, correct, total:exam.questions.length, duration:elapsed, label, breakdown };
    state.history.unshift(result);
    state.history = state.history.slice(0, 20);
    saveState();
    exam.finished = true;
    exam.result = result;
    exam.timedOut = timedOut;
    renderResults();
  }

  function renderResults() {
    const r = exam.result;
    const met = r.score >= 72;
    const rows = Object.entries(r.breakdown).map(([d, item]) => {
      const domain = DATA.domains[d];
      const p = Math.round(item.correct / item.total * 100);
      return `<div class="domain-row" style="--domain-color:${domain.color}"><div class="domain-label"><span class="domain-dot"></span>${safe(domain.name)}</div><div class="progress-track"><div class="progress-bar" style="width:${p}%"></div></div><span class="domain-score">${p}%</span></div>`;
    }).join("");
    const reviewItems = exam.questions.map((q, index) => {
      const selected = exam.answers[q.id] || [];
      const answered = selected.length > 0;
      const isCorrect = sameAnswers(selected, q.c);
      return { q, index, selected, status: !answered ? "unanswered" : isCorrect ? "correct" : "wrong" };
    });
    const reviewCounts = reviewItems.reduce((counts, item) => {
      counts[item.status] += 1;
      return counts;
    }, { correct:0, wrong:0, unanswered:0 });
    const filterLabels = { all:"All", correct:"Correct", wrong:"Wrong", unanswered:"Unanswered" };
    const filterCounts = { all:reviewItems.length, ...reviewCounts };
    const reviewFilters = Object.entries(filterLabels).map(([value, label]) => `<button class="review-filter ${resultReviewFilter === value ? "active" : ""}" data-result-filter="${value}" aria-pressed="${resultReviewFilter === value}"><span>${label}</span><strong>${filterCounts[value]}</strong></button>`).join("");
    const filteredReview = resultReviewFilter === "all" ? reviewItems : reviewItems.filter(item => item.status === resultReviewFilter);
    const review = filteredReview.map(item => {
      const { q, index, selected, status } = item;
      const chosen = selected.map(n => q.o[n]).join("; ") || "No response";
      const correct = q.c.map(n => q.o[n]).join("; ");
      return `<details class="card review-item review-${status}"><summary><span>${index + 1}. ${safe(q.q)}</span><span class="review-status status-${status}">${filterLabels[status]}</span></summary><div class="review-answer"><p><strong>Your response:</strong> ${safe(chosen)}</p><p><strong>Correct response:</strong> ${safe(correct)}</p><p>${safe(q.ex)}</p><a class="source-link" href="${safe(q.src)}" target="_blank" rel="noopener">${externalIcon}Review official AWS source</a></div></details>`;
    }).join("");
    const needsReview = reviewCounts.wrong + reviewCounts.unanswered;
    $("#practice-view").innerHTML = `
      <div class="page-header"><div><p class="eyebrow">Session complete</p><h1 id="practice-title">Practice results</h1><p>${exam.timedOut ? "Time expired, so the session was scored automatically." : "Use the breakdown to choose your next study task."}</p></div></div>
      <section class="card results-hero">
        <div class="result-ring" style="--result:${r.score};--ring-color:${met ? "var(--green)" : "var(--red)"}"><span>${r.score}%</span></div>
        <div class="result-summary"><span class="tag" style="--domain-color:${met ? "var(--green)" : "var(--yellow)"}">${met ? "Study benchmark met" : "Keep building"}</span><h2>${r.correct} of ${r.total} correct</h2><p>${met ? "Strong practice result. Review misses and keep testing architecture tradeoffs." : "Focus on the weakest domain below, then retake a fresh question set."} This is raw practice accuracy, not an AWS scaled score.</p><div class="hero-actions"><button class="button" id="new-session">New session</button><button class="button secondary" id="study-weak">Study weakest domain</button></div></div>
      </section>
      <div class="grid two-column" style="margin-top:18px">
        <section class="card card-pad"><div class="card-heading"><h2>Domain breakdown</h2><span class="selection-hint">${formatDuration(r.duration)}</span></div><div class="domain-list">${rows}</div></section>
        <section class="card card-pad"><div class="card-heading"><h2>Answer review</h2><span class="selection-hint">${needsReview} to review</span></div><p style="color:var(--muted)">Filter the complete answer set by result. Open any question to review its reasoning and official AWS source.</p><div class="review-filter-bar" aria-label="Filter answer review">${reviewFilters}</div></section>
      </div>
      <div class="review-list">${review || `<div class="empty-state">${checkIcon}<div><strong>No ${filterLabels[resultReviewFilter].toLowerCase()} answers</strong><br><small>Choose another filter to continue reviewing.</small></div></div>`}</div>`;
    $("#new-session").addEventListener("click", () => { exam = null; renderPractice(); });
    $("#study-weak").addEventListener("click", () => {
      const weakest = Object.entries(r.breakdown).sort((a,b) => (a[1].correct/a[1].total) - (b[1].correct/b[1].total))[0][0];
      currentModule = DATA.modules.find(m => String(m.domain) === weakest).id;
      exam = null;
      setView("study");
    });
    $$('[data-result-filter]', $("#practice-view")).forEach(button => button.addEventListener("click", () => {
      resultReviewFilter = button.dataset.resultFilter;
      renderResults();
    }));
  }

  function renderFlashcards() {
    const categories = ["All", ...new Set(DATA.flashcards.map(card => card.category))];
    const filtered = DATA.flashcards.filter(card => flashFilter === "All" || card.category === flashFilter);
    if (flashIndex >= filtered.length) flashIndex = 0;
    const card = filtered[flashIndex];
    const mastered = state.masteredCards.includes(card.id);
    const filters = categories.map(cat => `<button class="filter-button ${cat === flashFilter ? "active" : ""}" data-filter="${safe(cat)}">${safe(cat)}</button>`).join("");
    $("#flashcards-view").innerHTML = `
      <div class="page-header"><div><p class="eyebrow">42 architecture cards</p><h1 id="flashcards-title">Build service recall</h1><p>Learn what each service does, when to choose it, and the distinction that commonly matters in architecture scenarios.</p></div><span class="exam-chip"><span class="status-dot"></span>${state.masteredCards.length}/42 mastered</span></div>
      <div class="flash-toolbar"><div class="filter-group" aria-label="Flashcard categories">${filters}</div><button class="button secondary" id="shuffle-cards">Shuffle cards</button></div>
      <div class="flash-stage">
        <div class="flashcard ${flashFlipped ? "flipped" : ""}" id="flashcard" tabindex="0" role="button" aria-label="Flashcard: ${safe(card.term)}. Press Enter to flip.">
          <div class="flashcard-inner">
            <section class="flash-face flash-front" aria-hidden="${flashFlipped}" ${flashFlipped ? "inert" : ""}><div class="flash-index"><span>${safe(card.category)}</span><span>${flashIndex + 1} / ${filtered.length}</span></div><div class="flash-content"><span class="domain-tag" style="--domain-color:var(--orange)">Identify the service</span><h2>${safe(card.term)}</h2><p>What does it do, when would an architect choose it, and what distinction should you remember?</p></div><div class="flip-hint">Click or press Enter to reveal</div></section>
            <section class="flash-face flash-back" aria-hidden="${!flashFlipped}" ${!flashFlipped ? "inert" : ""}><div class="flash-index"><span>${safe(card.category)}</span><span>${mastered ? "Mastered" : "Learning"}</span></div><div class="flash-content"><h2>${safe(card.term)}</h2><p>${safe(card.definition)}</p><div class="flash-detail"><div><strong>CHOOSE IT FOR</strong><span>${safe(card.use)}</span></div><div><strong>WATCH FOR</strong><span>${safe(card.watch)}</span></div></div></div><div class="flip-hint">Click or press Enter to see the prompt</div></section>
          </div>
        </div>
        <div class="flash-nav"><button class="button secondary" id="previous-card" aria-label="Previous flashcard">Previous</button><button class="button secondary mastered-button ${mastered ? "active" : ""}" id="master-card">${checkIcon}${mastered ? "Mastered" : "Mark mastered"}</button><button class="button secondary" id="next-card" aria-label="Next flashcard">Next ${arrowIcon}</button></div>
      </div>`;
    $$("[data-filter]", $("#flashcards-view")).forEach(btn => btn.addEventListener("click", () => { flashFilter = btn.dataset.filter; flashIndex = 0; flashFlipped = false; renderFlashcards(); }));
    const flash = $("#flashcard");
    flash.addEventListener("click", () => {
      flashFlipped = !flashFlipped;
      flash.classList.toggle("flipped", flashFlipped);
      const front = $(".flash-front", flash);
      const back = $(".flash-back", flash);
      front.setAttribute("aria-hidden", String(flashFlipped));
      back.setAttribute("aria-hidden", String(!flashFlipped));
      front.inert = flashFlipped;
      back.inert = !flashFlipped;
    });
    flash.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flash.click(); } });
    $("#previous-card").addEventListener("click", () => moveCard(-1, filtered.length));
    $("#next-card").addEventListener("click", () => moveCard(1, filtered.length));
    $("#master-card").addEventListener("click", () => toggleMastered(card.id));
    $("#shuffle-cards").addEventListener("click", () => { flashIndex = Math.floor(Math.random() * filtered.length); flashFlipped = false; renderFlashcards(); toast("Cards shuffled."); });
  }

  function moveCard(delta, count) {
    flashIndex = (flashIndex + delta + count) % count;
    flashFlipped = false;
    renderFlashcards();
  }

  function toggleMastered(id) {
    const index = state.masteredCards.indexOf(id);
    if (index >= 0) state.masteredCards.splice(index, 1); else state.masteredCards.push(id);
    saveState();
    renderFlashcards();
    toast(index >= 0 ? "Card returned to learning." : "Card marked mastered.");
  }

  function renderResources() {
    const cards = DATA.resources.map(resource => `<article class="card resource-card" style="--resource-color:${resource.color}"><div class="resource-card-head"><span class="resource-card-icon">${externalIcon}</span><div><span class="tag" style="--domain-color:${resource.color}">${safe(resource.type)}</span><h3>${safe(resource.title)}</h3></div></div><p>${safe(resource.desc)}</p><a class="source-link" href="${safe(resource.url)}" target="_blank" rel="noopener">Open official resource ${externalIcon}</a></article>`).join("");
    $("#resources-view").innerHTML = `
      <div class="page-header"><div><p class="eyebrow">AWS-owned sources only</p><h1 id="resources-title">Official preparation library</h1><p>Start with the exam guide, fill knowledge gaps in AWS documentation, and verify readiness using AWS Skill Builder's official practice materials.</p></div></div>
      <section class="card resource-feature"><div><span class="tag" style="--domain-color:var(--orange)">Start here</span><h2>Read the SAA-C03 exam guide first</h2><p>The guide defines the target candidate, response types, scoring model, four weighted domains, every task statement, and the current in-scope service list.</p></div><a class="button" href="${DATA.links.exam}" target="_blank" rel="noopener">Open exam guide ${externalIcon}</a></section>
      <div class="resource-grid">${cards}</div>
      <div class="disclaimer"><strong>Independent project:</strong> This reviewer is not affiliated with or endorsed by AWS. It links to AWS-owned sources and uses original summaries and practice questions. Service behavior and exam scope can change, so the official exam guide and AWS documentation take precedence.</div>`;
  }

  function formatTime(seconds) {
    const s = Math.max(0, seconds);
    const minutes = Math.floor(s / 60);
    return `${String(minutes).padStart(2,"0")}:${String(s % 60).padStart(2,"0")}`;
  }

  function formatDuration(seconds) {
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.floor(seconds / 60);
    return `${mins}m ${seconds % 60}s`;
  }

  function formatDate(iso) {
    return new Intl.DateTimeFormat(undefined, { month:"short", day:"numeric", year:"numeric" }).format(new Date(iso));
  }

  function init() {
    $$(".nav-button").forEach(btn => btn.addEventListener("click", () => setView(btn.dataset.view)));
    $$("[data-route]").forEach(link => link.addEventListener("click", e => { e.preventDefault(); setView(link.dataset.route); }));
    $("#reset-progress").addEventListener("click", () => { $("#confirm-modal").hidden = false; $("#cancel-reset").focus(); });
    $("#cancel-reset").addEventListener("click", () => { $("#confirm-modal").hidden = true; $("#reset-progress").focus(); });
    $("#confirm-reset").addEventListener("click", () => {
      state = { completedModules: [], masteredCards: [], history: [], lastModule:"1.1" };
      currentModule = "1.1";
      exam = null;
      clearInterval(timerHandle);
      saveState();
      $("#confirm-modal").hidden = true;
      renderView(currentView);
      toast("All local progress was reset.");
    });
    $("#confirm-modal").addEventListener("click", e => { if (e.target.id === "confirm-modal") $("#cancel-reset").click(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#confirm-modal").hidden) $("#cancel-reset").click(); });
    window.addEventListener("hashchange", () => setView(location.hash.slice(1), false));
    setView(location.hash.slice(1) || "dashboard", false);
  }

  init();
})();
