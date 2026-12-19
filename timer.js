/* Pure exam-timer state machine. Works in a browser and in Node tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ExamTimer = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SECTIONS = Object.freeze([
    { name: 'Numerical Reasoning', vi: 'Tư duy số học', questions: 12, seconds: 600 },
    { name: 'Verbal Reasoning', vi: 'Tư duy ngôn ngữ', questions: 15, seconds: 600 },
    { name: 'Abstract Reasoning', vi: 'Tư duy trừu tượng', questions: 50, seconds: 600 },
    { name: 'Critical Thinking', vi: 'Tư duy phản biện', questions: 16, seconds: 720 }
  ].map(Object.freeze));
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const currentIndex = s => s.order[s.position];
  const duration = s => SECTIONS[currentIndex(s)].seconds * 1000;

  function createSession(mode = 'all', waitBetween = false, view = 'manual') {
    const single = /^section-[0-3]$/.test(mode);
    return {
      version: 1,
      view: view === 'passive' ? 'passive' : 'manual',
      mode: single ? mode : 'all',
      order: single ? [Number(mode.slice(-1))] : [0, 1, 2, 3],
      waitBetween: !single && Boolean(waitBetween),
      position: 0,
      phase: 'ready',
      deadline: null,
      answers: [0, 0, 0, 0],
      results: [null, null, null, null]
    };
  }

  function remaining(s, now = Date.now()) {
    if (s.phase === 'running') return clamp(s.deadline - now, 0, duration(s));
    if (s.phase === 'finished') return 0;
    return duration(s);
  }

  function start(s, now = Date.now()) {
    if (s.phase !== 'ready' && s.phase !== 'waiting') return s;
    return { ...s, phase: 'running', deadline: now + duration(s) };
  }

  function advance(s, at, reason) {
    const results = s.results.slice();
    results[currentIndex(s)] = {
      usedMs: duration(s) - remaining(s, at),
      reason
    };
    if (s.position === s.order.length - 1) {
      return { ...s, results, phase: 'finished', deadline: null };
    }
    const next = { ...s, results, position: s.position + 1, phase: 'waiting', deadline: null };
    // In strict mode time is continuous, including when the tab is backgrounded.
    return s.waitBetween ? next : start(next, at);
  }

  function sync(s, now = Date.now()) {
    while (s.phase === 'running' && now >= s.deadline) {
      s = advance(s, s.deadline, 'timeout');
    }
    return s;
  }

  function finish(s, now = Date.now()) {
    const next = sync(s, now);
    // Do not finish a new section if the old one expired while confirming.
    return next === s && s.phase === 'running' ? advance(s, now, 'manual') : next;
  }

  function mark(s, delta, now = Date.now()) {
    const next = sync(s, now);
    if (next !== s || s.phase !== 'running' || s.view === 'passive' || !Number.isInteger(delta)) return next;
    const i = currentIndex(s);
    const answers = s.answers.slice();
    answers[i] = clamp(answers[i] + delta, 0, SECTIONS[i].questions);
    return { ...s, answers };
  }

  function restore(raw, now = Date.now()) {
    try {
      const stored = typeof raw === 'string' ? JSON.parse(raw) : raw;
      // Old version-1 sessions did not store a display mode. Keep them manual.
      const s = stored && { ...stored, view: stored.view === undefined ? 'manual' : stored.view };
      if (!s || s.version !== 1 || typeof s.waitBetween !== 'boolean') return null;
      const expected = createSession(s.mode, s.waitBetween, s.view);
      if (s.view !== expected.view || s.mode !== expected.mode || s.waitBetween !== expected.waitBetween ||
          !Array.isArray(s.order) || s.order.join() !== expected.order.join() ||
          !Number.isInteger(s.position) || s.position < 0 || s.position >= expected.order.length ||
          !['ready', 'waiting', 'running', 'finished'].includes(s.phase) ||
          (s.phase === 'running' ? !Number.isFinite(s.deadline) : s.deadline !== null) ||
          (s.phase === 'ready' && s.position !== 0) ||
          (s.phase === 'waiting' && (!s.waitBetween || s.position === 0)) ||
          (s.phase === 'finished' && s.position !== expected.order.length - 1) ||
          !Array.isArray(s.answers) || s.answers.length !== SECTIONS.length ||
          !s.answers.every((n, i) => Number.isInteger(n) && n >= 0 && n <= SECTIONS[i].questions) ||
          !Array.isArray(s.results) || s.results.length !== SECTIONS.length ||
          !s.results.every((r, i) => {
            const p = expected.order.indexOf(i);
            const complete = p >= 0 && (p < s.position || (s.phase === 'finished' && p === s.position));
            return complete
              ? r && ['timeout', 'manual'].includes(r.reason) &&
                Number.isFinite(r.usedMs) && r.usedMs >= 0 && r.usedMs <= SECTIONS[i].seconds * 1000
              : r === null;
          })) return null;
      return sync(s, now);
    } catch { return null; }
  }

  function formatTime(milliseconds) {
    const sec = Math.max(0, Math.ceil(milliseconds / 1000));
    return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  }

  // A target is a pacing estimate, never a count of actual answers.
  function targetQuestions(index, elapsedMs) {
    const section = SECTIONS[index];
    const elapsed = clamp(elapsedMs, 0, section.seconds * 1000);
    return Math.floor(elapsed * section.questions / (section.seconds * 1000));
  }

  function milestones(index) {
    const section = SECTIONS[index];
    const step = [3, 3, 10, 4][index];
    const points = [];
    for (let question = step; question <= section.questions; question += step) {
      points.push({ question, elapsedMs: question * section.seconds * 1000 / section.questions });
    }
    return points;
  }

  function totals(s) {
    return s.order.reduce((acc, i) => {
      acc.questions += SECTIONS[i].questions;
      acc.seconds += SECTIONS[i].seconds;
      acc.marked += s.answers[i];
      if (s.results[i]) {
        acc.completed++;
        acc.usedMs += s.results[i].usedMs;
      }
      return acc;
    }, { questions: 0, seconds: 0, marked: 0, completed: 0, usedMs: 0 });
  }

  return { SECTIONS, createSession, currentIndex, duration, remaining, start, sync, finish, mark, restore, formatTime, targetQuestions, milestones, totals };
});
