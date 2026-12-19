const { test } = require('node:test');
const assert = require('node:assert/strict');
const T = require('../timer.js');

test('exact section lengths, question counts, and total time', () => {
  assert.deepEqual(T.SECTIONS.map(s => s.questions), [12, 15, 50, 16]);
  assert.deepEqual(T.SECTIONS.map(s => s.seconds), [600, 600, 600, 720]);
  assert.deepEqual(T.SECTIONS.map(s => s.seconds / s.questions), [50, 40, 12, 45]);
  assert.equal(T.TOTAL_QUESTIONS, 93);
  assert.equal(T.TOTAL_MS, 2520000);
});

test('ready clocks stay at 00:50 and 42:00 until start', () => {
  const ready = T.createSession();
  assert.equal(T.sync(ready, 9999999), ready);
  const readout = T.readout(ready, 9999999);
  assert.equal(T.formatTime(readout.questionRemainingMs), '00:50');
  assert.equal(T.formatTime(readout.totalRemainingMs), '42:00');
  assert.equal(readout.questionNumber, 1);
  assert.equal(readout.globalQuestion, 1);
});

test('question clock rolls forward at each exact question boundary in every section', () => {
  const running = T.start(T.createSession(), 1000);
  let base = 1000;
  let global = 1;
  for (const s of T.SECTIONS) {
    const pace = s.seconds * 1000 / s.questions;
    for (let q = 1; q <= s.questions; q++) {
      const deadline = base + q * pace;
      const start = T.readout(running, deadline - pace);
      const before = T.readout(running, deadline - 1);
      assert.equal(start.questionNumber, q);
      assert.equal(start.globalQuestion, global);
      assert.equal(start.questionRemainingMs, pace);
      assert.equal(before.questionNumber, q);
      assert.equal(before.questionRemainingMs, 1);
      assert.equal(before.totalRemainingMs, T.TOTAL_MS - (deadline - 1 - 1000));
      global++;
    }
    base += s.seconds * 1000;
  }
  assert.equal(global, 94);
});

test('section transitions change question lengths and preserve global time', () => {
  const running = T.start(T.createSession(), 0);
  const milestones = [
    [600000, 1, 40, 13, '32:00'],
    [1200000, 2, 12, 28, '22:00'],
    [1800000, 3, 45, 78, '12:00']
  ];
  for (const [now, idx, pace, global, time] of milestones) {
    const next = T.sync(running, now);
    const data = T.readout(next, now);
    assert.equal(next.position, idx);
    assert.equal(data.questionNumber, 1);
    assert.equal(data.globalQuestion, global);
    assert.equal(data.questionRemainingMs, pace * 1000);
    assert.equal(T.formatTime(data.totalRemainingMs), time);
  }
});

test('both clocks finish at zero without overdue extra time', () => {
  const running = T.start(T.createSession(), 0);
  const late = T.sync(running, 2520000);
  assert.equal(late.phase, 'finished');
  const data = T.readout(late, 9999999);
  assert.equal(data.questionNumber, null);
  assert.equal(T.formatTime(data.questionRemainingMs), '00:00');
  assert.equal(T.formatTime(data.totalRemainingMs), '00:00');
  assert.equal(data.totalElapsedMs, T.TOTAL_MS);
});

test('explicit break freezes question and whole-exam clocks', () => {
  const running = T.start(T.createSession(true), 0);
  const waiting = T.sync(running, 900000);
  assert.equal(waiting.phase, 'waiting');
  assert.equal(waiting.position, 1);
  assert.equal(T.readout(waiting, 2000000).questionRemainingMs, 40000);
  assert.equal(T.formatTime(T.readout(waiting, 2000000).totalRemainingMs), '32:00');
  assert.equal(T.sync(waiting, 2000000), waiting);
  const next = T.start(waiting, 2000000);
  assert.equal(next.deadline, 2600000);
  assert.equal(T.formatTime(T.readout(next, 2010000).questionRemainingMs), '00:30');
  assert.equal(T.formatTime(T.readout(next, 2010000).totalRemainingMs), '31:50');
});

test('reload catches up using absolute deadlines and rejects malformed state', () => {
  const running = T.start(T.createSession(), 0);
  const restored = T.restore(JSON.stringify(running), 1215000);
  assert.equal(restored.position, 2);
  const data = T.readout(restored, 1215000);
  assert.equal(data.questionNumber, 2);
  assert.equal(data.globalQuestion, 29);
  assert.equal(T.formatTime(data.questionRemainingMs), '00:09');
  assert.equal(T.formatTime(data.totalRemainingMs), '21:45');
  assert.equal(T.restore('bad'), null);
  assert.equal(T.restore({ ...running, deadline: null }), null);
  assert.equal(T.restore({ ...running, position: 4 }), null);
  assert.equal(T.restore({ ...running, phase: 'finished' }), null);
});

test('compatible old observation session migrates, other modes do not', () => {
  const legacy = {
    version: 1, view: 'passive', mode: 'all', order: [0,1,2,3],
    waitBetween: false, position: 1, phase: 'running', deadline: 1200000,
    results: [{ reason: 'timeout', usedMs: 600000 }, null, null, null]
  };
  const migrated = T.migrateLegacy(JSON.stringify(legacy), 650000);
  assert.equal(migrated.version, 2);
  assert.equal(migrated.position, 1);
  assert.equal(T.readout(migrated, 650000).questionNumber, 2);
  assert.equal(T.formatTime(T.readout(migrated, 650000).totalRemainingMs), '31:10');
  assert.equal(T.migrateLegacy({ ...legacy, view: 'manual' }), null);
  assert.equal(T.migrateLegacy({ ...legacy, results: [{ reason:'manual', usedMs:1 }, null,null,null] }), null);
  assert.equal(T.migrateLegacy({ ...legacy, mode:'section-1', order:[1] }), null);
});

test('audio cues follow individual seconds and give warning/boundaries priority', () => {
  const state = T.start(T.createSession(), 0);
  const snapshot = time => T.audioSnapshot(state, time);
  assert.equal(T.audioCue(snapshot(0), snapshot(100)), null);
  assert.equal(T.audioCue(snapshot(900), snapshot(1000)), 'tick');
  assert.equal(T.audioCue(snapshot(1000), snapshot(1100)), null);
  assert.equal(T.audioCue(snapshot(46999), snapshot(47000)), 'warning');
  assert.equal(T.audioCue(snapshot(47000), snapshot(47100)), null);
  assert.equal(T.audioCue(snapshot(49999), snapshot(50000)), 'question');
  assert.equal(T.audioCue(snapshot(599999), snapshot(600000)), 'section');
  assert.equal(T.audioCue(snapshot(2519999), snapshot(2520000)), 'finished');
  assert.equal(T.audioCue(snapshot(2520000), snapshot(2521000)), null);
});

test('late updates emit one relevant cue, never replay missed seconds', () => {
  const state = T.start(T.createSession(), 0);
  assert.equal(T.audioCue(T.audioSnapshot(state, 1000), T.audioSnapshot(state, 9000)), 'tick');
  assert.equal(T.audioCue(T.audioSnapshot(state, 1000), T.audioSnapshot(state, 151000)), 'question');
  assert.equal(T.audioCue(T.audioSnapshot(state, 1000), T.audioSnapshot(state, 1200000)), 'section');
  assert.equal(T.audioCue(T.audioSnapshot(state, 1000), T.audioSnapshot(state, 2520000)), 'finished');
});

test('ready and paused timers do not tick; section transition to a pause still sounds', () => {
  const ready = T.createSession(true);
  const state = T.start(ready, 0);
  const paused = T.sync(state, 600000);
  assert.equal(T.audioCue(T.audioSnapshot(ready, 0), T.audioSnapshot(ready, 1000)), null);
  assert.equal(T.audioCue(T.audioSnapshot(state, 599999), T.audioSnapshot(paused, 600000)), 'section');
  assert.equal(T.audioCue(T.audioSnapshot(paused, 600000), T.audioSnapshot(paused, 900000)), null);
  assert.equal(T.audioCue(T.audioSnapshot(paused, 900000), T.audioSnapshot(T.start(paused, 900000), 900000)), null);
});
