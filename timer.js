/* Observation-only exam clock. Pure time calculations for the browser and tests. */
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
  const TOTAL_QUESTIONS = SECTIONS.reduce((sum, s) => sum + s.questions, 0);
  const TOTAL_MS = SECTIONS.reduce((sum, s) => sum + s.seconds * 1000, 0);
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  function createSession(waitBetween = false) {
    return { version: 2, position: 0, phase: 'ready', deadline: null, waitBetween: Boolean(waitBetween) };
  }

  function start(s, now = Date.now()) {
    if (s.phase !== 'ready' && s.phase !== 'waiting') return s;
    return { ...s, phase: 'running', deadline: now + SECTIONS[s.position].seconds * 1000 };
  }

  function sync(s, now = Date.now()) {
    // Absolute deadlines ensure that backgrounding/reloading cannot extend a section.
    while (s.phase === 'running' && now >= s.deadline) {
      if (s.position === SECTIONS.length - 1) {
        return { ...s, phase: 'finished', deadline: null };
      }
      const boundary = s.deadline;
      const next = { ...s, position: s.position + 1, phase: 'waiting', deadline: null };
      s = s.waitBetween ? next : start(next, boundary);
    }
    return s;
  }

  function readout(s, now = Date.now()) {
    s = sync(s, now);
    const section = SECTIONS[s.position];
    const sectionMs = section.seconds * 1000;
    const questionMs = sectionMs / section.questions;

    if (s.phase === 'finished') {
      return { sectionMs, questionMs, questionNumber: null, globalQuestion: null,
        questionRemainingMs: 0, questionElapsedMs: questionMs, totalRemainingMs: 0, totalElapsedMs: TOTAL_MS };
    }

    const sectionRemaining = s.phase === 'running' ? clamp(s.deadline - now, 0, sectionMs) : sectionMs;
    const sectionElapsed = sectionMs - sectionRemaining;
    const questionIndex = clamp(Math.floor(sectionElapsed / questionMs), 0, section.questions - 1);
    const questionElapsedMs = sectionElapsed - questionIndex * questionMs;
    const previousQuestions = SECTIONS.slice(0, s.position).reduce((sum, x) => sum + x.questions, 0);
    const futureMs = SECTIONS.slice(s.position + 1).reduce((sum, x) => sum + x.seconds * 1000, 0);
    const totalRemainingMs = sectionRemaining + futureMs;

    return {
      sectionMs, questionMs, questionNumber: questionIndex + 1,
      globalQuestion: previousQuestions + questionIndex + 1,
      questionRemainingMs: questionMs - questionElapsedMs,
      questionElapsedMs, totalRemainingMs, totalElapsedMs: TOTAL_MS - totalRemainingMs
    };
  }

  function restore(raw, now = Date.now()) {
    try {
      const s = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!s || s.version !== 2 || typeof s.waitBetween !== 'boolean' ||
          !Number.isInteger(s.position) || s.position < 0 || s.position >= SECTIONS.length ||
          !['ready', 'running', 'waiting', 'finished'].includes(s.phase) ||
          (s.phase === 'running' ? !Number.isFinite(s.deadline) : s.deadline !== null) ||
          (s.phase === 'ready' && s.position !== 0) ||
          (s.phase === 'waiting' && (!s.waitBetween || s.position === 0)) ||
          (s.phase === 'finished' && s.position !== SECTIONS.length - 1)) return null;
      return sync({ version: 2, phase: s.phase, position: s.position, deadline: s.deadline, waitBetween: s.waitBetween }, now);
    } catch { return null; }
  }

  function migrateLegacy(raw, now = Date.now()) {
    // Only full-length observation sessions with no manually shortened sections
    // have the same timing semantics as this two-clock version.
    try {
      const s = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!s || s.version !== 1 || s.mode !== 'all' || s.view !== 'passive' ||
          !Array.isArray(s.order) || s.order.join() !== '0,1,2,3' ||
          !Array.isArray(s.results) || s.results.length !== SECTIONS.length ||
          !s.results.every((r, i) => {
            const ended = i < s.position || (s.phase === 'finished' && i === s.position);
            return ended ? r && r.reason === 'timeout' && r.usedMs === SECTIONS[i].seconds * 1000 : r === null;
          })) return null;
      return restore({ version: 2, phase: s.phase, position: s.position, deadline: s.deadline, waitBetween: s.waitBetween }, now);
    } catch { return null; }
  }

  // Track timing transitions separately from playback. At most one cue per
  // update, so a backgrounded tab never plays a backlog of old ticks.
  function audioSnapshot(state, now = Date.now()) {
    const s = sync(state, now);
    const data = readout(s, now);
    return {
      phase: s.phase, position: s.position, globalQuestion: data.globalQuestion,
      questionRemainingMs: data.questionRemainingMs, totalRemainingMs: data.totalRemainingMs
    };
  }

  function audioCue(previous, current) {
    if (!previous || previous.phase !== 'running') return null;
    if (current.phase === 'finished') return 'finished';
    if ((current.phase === 'running' || current.phase === 'waiting') &&
        current.position > previous.position) return 'section';
    if (current.phase !== 'running' || current.totalRemainingMs >= previous.totalRemainingMs) return null;
    if (current.globalQuestion > previous.globalQuestion) return 'question';
    if (current.globalQuestion === previous.globalQuestion &&
        previous.questionRemainingMs > 3000 && current.questionRemainingMs <= 3000) return 'warning';
    if (Math.ceil(current.totalRemainingMs / 1000) < Math.ceil(previous.totalRemainingMs / 1000)) return 'tick';
    return null;
  }

  function formatTime(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  }

  return { SECTIONS, TOTAL_QUESTIONS, TOTAL_MS, createSession, start, sync, readout, restore, migrateLegacy, audioSnapshot, audioCue, formatTime };
});
