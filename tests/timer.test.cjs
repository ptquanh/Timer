const { test } = require('node:test');
const assert = require('node:assert/strict');
const T = require('../timer.js');

test('exact section limits and target pace', () => {
  assert.deepEqual(T.SECTIONS.map(s => s.questions), [12, 15, 50, 16]);
  assert.deepEqual(T.SECTIONS.map(s => s.seconds), [600, 600, 600, 720]);
  assert.deepEqual(T.SECTIONS.map(s => s.seconds / s.questions), [50, 40, 12, 45]);
  assert.equal(T.totals(T.createSession()).questions, 93);
  assert.equal(T.totals(T.createSession()).seconds, 42 * 60);
});
test('starts only on user action, exact boundaries', () => {
  const ready = T.createSession();
  assert.equal(T.sync(ready, 5000000), ready);
  const running = T.start(ready, 1000);
  assert.equal(running.deadline, 601000);
  assert.equal(T.formatTime(T.remaining(running, 600999)), '00:01');
  assert.equal(T.sync(running, 600999), running);
  const next = T.sync(running, 601000);
  assert.equal(T.currentIndex(next), 1);
  assert.equal(next.phase, 'running');
  assert.equal(next.deadline, 1201000);
  assert.equal(next.results[0].usedMs, 600000);
});
test('background time carries across multiple sections, not into extra time', () => {
  const running = T.start(T.createSession(), 0);
  const abstract = T.sync(running, 1350000);
  assert.equal(T.currentIndex(abstract), 2);
  assert.equal(T.remaining(abstract, 1350000), 450000);
  const critical = T.sync(running, 1800000);
  assert.equal(T.currentIndex(critical), 3);
  assert.equal(critical.deadline, 2520000);
  const finished = T.sync(running, 2520000);
  assert.equal(finished.phase, 'finished');
  assert.equal(T.remaining(finished), 0);
  assert.equal(T.totals(finished).usedMs, 2520000);
  assert.equal(T.totals(finished).completed, 4);
});
test('optional explicit break, no time passes until next start', () => {
  const running = T.start(T.createSession('all', true), 0);
  const waiting = T.sync(running, 9999999);
  assert.equal(waiting.phase, 'waiting');
  assert.equal(T.currentIndex(waiting), 1);
  assert.equal(T.remaining(waiting, 9999999), 600000);
  assert.equal(T.sync(waiting, 99999999), waiting);
  const next = T.start(waiting, 99999999);
  assert.equal(next.deadline, 100599999);
});
test('single-section practice ends instead of starting another', () => {
  const running = T.start(T.createSession('section-2', true), 100);
  assert.equal(running.waitBetween, false);
  assert.equal(T.currentIndex(running), 2);
  assert.equal(T.totals(running).questions, 50);
  const ended = T.sync(running, 600100);
  assert.equal(ended.phase, 'finished');
  assert.equal(T.totals(ended).completed, 1);
});
test('manual early finish discards unused time', () => {
  const running = T.start(T.createSession(), 0);
  const next = T.finish(running, 100000);
  assert.equal(next.results[0].usedMs, 100000);
  assert.equal(next.results[0].reason, 'manual');
  assert.equal(next.deadline, 700000);
  const expired = T.finish(running, 600000);
  assert.equal(expired.position, 1);
  assert.equal(expired.results[1], null);
});
test('question counts are bounded and independent', () => {
  const running = T.start(T.createSession(), 0);
  assert.equal(T.mark(running, -1, 1).answers[0], 0);
  assert.equal(T.mark(running, 99, 1).answers[0], 12);
  const marked = T.mark(running, 1, 1);
  assert.equal(marked.answers[0], 1);
  assert.equal(T.mark(marked, -1, 1).answers[0], 0);
  const next = T.mark(marked, 1, 600000);
  assert.equal(next.answers[1], 0);
  assert.equal(next.answers[0], 1);
  assert.equal(T.mark(next, 1, 600001).answers[1], 1);
});
test('reload restores deadline, validates malformed data', () => {
  const running = T.mark(T.start(T.createSession(), 0), 3, 1);
  const restored = T.restore(JSON.stringify(running), 605000);
  assert.equal(restored.position, 1);
  assert.equal(restored.answers[0], 3);
  assert.equal(T.remaining(restored, 605000), 595000);
  assert.equal(T.restore('bad'), null);
  assert.equal(T.restore({ ...running, deadline: null }), null);
  assert.equal(T.restore({ ...running, answers: [100,0,0,0] }), null);
  assert.equal(T.restore({ ...running, phase: 'finished' }), null);
});

test('passive pacing targets at exact boundaries for every section', () => {
  T.SECTIONS.forEach((section, i) => {
    const perQuestion = section.seconds * 1000 / section.questions;
    assert.equal(T.targetQuestions(i, -1), 0);
    assert.equal(T.targetQuestions(i, 0), 0);
    assert.equal(T.targetQuestions(i, perQuestion - 1), 0);
    assert.equal(T.targetQuestions(i, perQuestion), 1);
    assert.equal(T.targetQuestions(i, section.seconds * 1000 - 1), section.questions - 1);
    assert.equal(T.targetQuestions(i, section.seconds * 1000), section.questions);
    assert.equal(T.targetQuestions(i, section.seconds * 1000 + 1000), section.questions);
  });
  assert.equal(T.targetQuestions(2, 144000), 12);
});

test('passive pacing milestones match all section limits and target question counts', () => {
  const expected = [
    [3, 6, 9, 12],
    [3, 6, 9, 12, 15],
    [10, 20, 30, 40, 50],
    [4, 8, 12, 16]
  ];
  T.SECTIONS.forEach((section, i) => {
    const points = T.milestones(i);
    assert.deepEqual(points.map(p => p.question), expected[i]);
    for (const p of points) {
      assert.equal(T.targetQuestions(i, p.elapsedMs), p.question);
      assert.equal(T.targetQuestions(i, p.elapsedMs - 1), p.question - 1);
    }
    assert.equal(points.at(-1).elapsedMs, section.seconds * 1000);
  });
});

test('passive view persists, does not record answers, and is backward compatible', () => {
  const ready = T.createSession('all', false, 'passive');
  assert.equal(ready.view, 'passive');
  const running = T.start(ready, 0);
  assert.equal(T.mark(running, 1, 1), running);
  assert.deepEqual(running.answers, [0, 0, 0, 0]);
  const next = T.restore(JSON.stringify(running), 601000);
  assert.equal(next.position, 1);
  assert.equal(next.view, 'passive');
  const old = T.createSession();
  delete old.view;
  assert.equal(T.restore(old, 0).view, 'manual');
  assert.equal(T.restore({ ...ready, view: 'invalid' }, 0), null);
});
