(function () {
  'use strict';
  const T = window.ExamTimer;
  const $ = id => document.getElementById(id);
  const KEY = 'test-timer-session-v2';
  const SOUND_KEY = 'test-timer-passive-sound';
  const TICK_KEY = 'test-timer-tick-sound';
  const get = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const put = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Works without storage. */ } };
  const saved = get(KEY);
  let state = T.restore(saved) || (!saved && T.migrateLegacy(get('test-timer-session-v1'))) || T.createSession();
  let sound = get(SOUND_KEY) === 'on';
  let tickSound = get(TICK_KEY) !== 'off';
  let audio = null;
  let audioError = false;
  let testingAudio = false;
  let testNoticeUntil = 0;
  const activeTones = new Map();
  let previousAudio = T.audioSnapshot(state);
  // Small, distinct synthesized tones. Ticks are intentionally much quieter.
  const SOUNDS = {
    preview: [[760, .22, .16]],
    start: [[520, .07, .065], [780, .11, .085]],
    tick: [[1350, .075, .065, 'triangle']],
    warning: [[500, .10, .07]],
    question: [[900, .12, .095]],
    section: [[660, .14, .12], [880, .17, .12]],
    finished: [[880, .15, .12], [660, .15, .12], [440, .26, .12]]
  };
  let theme = get('test-timer-theme') === 'light' ? 'light' : 'dark';

  function setText(el, value) {
    if (el.textContent !== value) el.textContent = value;
  }
  function persist() { put(KEY, JSON.stringify(state)); }

  function applyTheme() {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#f3f5f4' : '#101214';
    $('theme').textContent = theme === 'light' ? 'Giao diện tối' : 'Giao diện sáng';
    $('theme').setAttribute('aria-pressed', String(theme === 'light'));
  }
  function audioReady() {
    return Boolean(sound && audio && audio.state === 'running');
  }

  function renderSound() {
    const ready = audioReady();
    setText($('sound'), 'Âm thanh: ' + (!sound ? 'tắt' : ready ? 'bật' : 'chờ bật'));
    $('sound').setAttribute('aria-pressed', String(ready));
    $('tick-sound').hidden = !sound;
    $('test-sound').hidden = !sound;
    setText($('tick-sound'), 'Tích tắc: ' + (tickSound ? 'bật' : 'tắt'));
    $('tick-sound').setAttribute('aria-pressed', String(tickSound));

    // Some browsers (notably Safari on iPad) interrupt audio when backgrounded.
    // Running AudioContext does not guarantee that device volume is audible.
    const status = $('audio-status');
    status.hidden = !sound || (ready && !testingAudio);
    setText(status, audioError
      ? 'Không thể phát âm thanh. Hãy chạm Nghe thử để thử lại.'
      : !ready ? 'Âm thanh chưa hoạt động. Chạm Nghe thử để bật lại.'
      : testingAudio ? 'Nếu không nghe tiếng thử, kiểm tra âm lượng, chế độ im lặng và thiết bị đầu ra.' : '');
  }

  async function unlockAudio() {
    if (!sound) return false;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error('Web Audio unavailable');
      if (!audio || audio.state === 'closed') {
        audio = new Audio();
        audio.onstatechange = () => {
          if (audioReady()) audioError = false;
          else stopTones();
          renderSound();
        };
      }
      audioError = false;
      // Invoked from the actual button gesture when Safari requires user activation.
      if (audio.state !== 'running') await audio.resume();
      renderSound();
      return audioReady();
    } catch {
      // Preserve the user's preference and allow a retry. A temporary iOS
      // interruption is not equivalent to the user turning off audio.
      audioError = true;
      renderSound();
      return false;
    }
  }

  function stopTones(onlyTick = false) {
    for (const [oscillator, cue] of activeTones) {
      if (onlyTick && cue !== 'tick') continue;
      try { oscillator.stop(); } catch { /* Already ended. */ }
      activeTones.delete(oscillator);
    }
  }

  function playCue(cue) {
    if (!audioReady() || !SOUNDS[cue] || (cue === 'tick' && !tickSound)) return;
    // A higher-priority cue replaces any pending tick/pattern.
    stopTones(cue === 'tick');
    try {
      let at = audio.currentTime + .005;
      for (const [frequency, duration, volume, type = 'sine'] of SOUNDS[cue]) {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.type = type;
        oscillator.frequency.value = frequency;
        const attack = Math.min(.012, duration / 4);
        gain.gain.setValueAtTime(.0001, at);
        gain.gain.exponentialRampToValueAtTime(volume, at + attack);
        gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        activeTones.set(oscillator, cue);
        oscillator.onended = () => {
          activeTones.delete(oscillator);
          oscillator.disconnect();
          gain.disconnect();
        };
        oscillator.start(at);
        oscillator.stop(at + duration + .005);
        at += duration + .065;
      }
    } catch { /* Visual timers continue if audio is unavailable. */ }
  }

  function renderSections() {
    const list = $('sections');
    list.replaceChildren();
    const finished = state.phase === 'finished';
    T.SECTIONS.forEach((section, index) => {
      const active = !finished && index === state.position;
      const ended = finished || index < state.position;
      const li = document.createElement('li');
      li.className = 'section-item' + (active ? ' active' : ended ? ' completed' : '');
      if (active) li.setAttribute('aria-current', 'step');
      const top = document.createElement('div');
      top.className = 'section-top';
      const number = document.createElement('span');
      number.className = 'section-number';
      number.textContent = 'Phần ' + (index + 1);
      const status = document.createElement('span');
      status.className = 'section-status';
      status.textContent = ended ? 'Hết giờ' : active ? 'Hiện tại' : '';
      top.append(number, status);
      const title = document.createElement('div');
      title.className = 'section-title';
      title.textContent = section.name;
      const info = document.createElement('div');
      info.className = 'section-meta';
      info.textContent = section.questions + ' câu · ' + (section.seconds / 60) + ' phút · ' + (section.seconds / section.questions) + 's/câu';
      li.append(top, title, info);
      list.append(li);
    });
    setText($('overall'), (finished ? T.SECTIONS.length : state.position) + ' / ' + T.SECTIONS.length + ' đã kết thúc');
  }

  function renderState(now = Date.now()) {
    const section = T.SECTIONS[state.position];
    const phase = state.phase;
    const finished = phase === 'finished';
    $('main').dataset.phase = phase;
    renderSections();
    setText($('phase-label'), {
      ready: 'Sẵn sàng', running: 'Đang tính giờ', waiting: 'Chờ bắt đầu phần tiếp theo', finished: 'Hết giờ'
    }[phase]);
    setText($('part-label'), finished ? 'Đã kết thúc 4 phần' : 'Phần ' + (state.position + 1) + ' / ' + T.SECTIONS.length);
    setText($('section-name'), finished ? 'Hết thời gian toàn bài' : section.name);
    setText($('section-detail'), finished ? '93 câu · 42 phút' : section.vi + ' · ' + section.questions + ' câu · ' + (section.seconds / 60) + ' phút');
    $('primary').hidden = phase === 'running';
    $('primary').textContent = finished ? 'Bắt đầu lại' : phase === 'waiting' ? 'Bắt đầu phần tiếp theo' : 'Bắt đầu';
    $('reset').hidden = phase === 'ready' || finished;
    $('settings').hidden = phase !== 'ready';
    $('wait-between').checked = state.waitBetween;
    renderClocks(now);
  }

  function progress(id, fillId, elapsed, duration) {
    const percent = Math.max(0, Math.min(100, elapsed / duration * 100));
    $(fillId).style.width = percent + '%';
    $(id).setAttribute('aria-valuenow', String(Math.floor(percent)));
  }

  function renderClocks(now) {
    const data = T.readout(state, now);
    const section = T.SECTIONS[state.position];
    const running = state.phase === 'running';
    const finished = state.phase === 'finished';
    const questionTime = T.formatTime(data.questionRemainingMs);
    const totalTime = T.formatTime(data.totalRemainingMs);
    setText($('question-clock'), questionTime);
    setText($('total-clock'), totalTime);
    setText($('question-number'), finished ? 'Hết thời gian' : 'Câu mục tiêu ' + data.questionNumber + ' / ' + section.questions);
    setText($('global-question'), finished ? 'Đã kết thúc toàn bài' : 'Câu mục tiêu ' + data.globalQuestion + ' / ' + T.TOTAL_QUESTIONS);
    setText($('question-pace'), (data.questionMs / 1000) + ' giây/câu');
    progress('question-progress', 'question-fill', data.questionElapsedMs, data.questionMs);
    progress('total-progress', 'total-fill', data.totalElapsedMs, T.TOTAL_MS);
    const questionWarning = running && data.questionRemainingMs <= 5000 && data.questionRemainingMs > 3000;
    const questionDanger = running && data.questionRemainingMs <= 3000;
    const totalWarning = running && data.totalRemainingMs <= 60000 && data.totalRemainingMs > 10000;
    const totalDanger = running && data.totalRemainingMs <= 10000;
    $('question-card').classList.toggle('warning', questionWarning);
    $('question-card').classList.toggle('danger', questionDanger);
    $('total-card').classList.toggle('warning', totalWarning);
    $('total-card').classList.toggle('danger', totalDanger);
    const idleLabel = finished ? 'Hết giờ' : state.phase === 'waiting' ? 'Đang chờ' : 'Còn lại';
    setText($('question-alert'), questionDanger ? '3 giây cuối' : questionWarning ? '5 giây cuối' : idleLabel);
    setText($('total-alert'), totalDanger ? '10 giây cuối' : totalWarning ? '1 phút cuối' : idleLabel);
    const title = running ? questionTime + ' / ' + totalTime + ' · Test Timer' : 'Test Timer';
    if (document.title !== title) document.title = title;
  }

  function update(next, now = Date.now()) {
    const snapshot = T.audioSnapshot(next, now);
    const cue = T.audioCue(previousAudio, snapshot);
    previousAudio = snapshot;
    if (next !== state) {
      if (next.phase === 'ready') stopTones();
      state = next;
      persist();
      renderState(now);
    } else {
      renderClocks(now);
    }
    if (cue) playCue(cue);
  }

  function tick() {
    const now = Date.now();
    if (testingAudio && now >= testNoticeUntil) { testingAudio = false; renderSound(); }
    update(T.sync(state, now), now);
  }

  $('primary').addEventListener('click', async () => {
    const now = Date.now();
    if (state.phase === 'ready' || state.phase === 'waiting') {
      const next = T.start(state, now);
      testingAudio = false;
      renderSound();
      update(next, now);
      if (await unlockAudio() && state === next) playCue('start');
    } else if (state.phase === 'finished') update(T.createSession(state.waitBetween), now);
  });
  $('reset').addEventListener('click', () => {
    if (window.confirm('Đặt lại đồng hồ về đầu bài? Tiến trình thời gian sẽ bị xóa.')) update(T.createSession(state.waitBetween));
  });
  $('wait-between').addEventListener('change', () => {
    if (state.phase === 'ready') update(T.createSession($('wait-between').checked));
  });
  $('theme').addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    put('test-timer-theme', theme);
    applyTheme();
  });
  $('sound').addEventListener('click', async () => {
    if (audioReady()) {
      sound = false;
      testingAudio = false;
      audioError = false;
      stopTones();
      put(SOUND_KEY, 'off');
      renderSound();
    } else {
      // A saved preference on a reloaded tab still needs a user gesture.
      sound = true;
      testingAudio = false;
      put(SOUND_KEY, 'on');
      renderSound();
      if (await unlockAudio()) playCue('preview');
    }
  });
  $('test-sound').addEventListener('click', async () => {
    if (!sound) return;
    testingAudio = true;
    testNoticeUntil = Date.now() + 6000;
    renderSound();
    if (await unlockAudio()) {
      if (sound) { testingAudio = true; testNoticeUntil = Date.now() + 6000; }
      playCue('preview');
    }
    renderSound();
  });
  $('tick-sound').addEventListener('click', () => {
    tickSound = !tickSound;
    put(TICK_KEY, tickSound ? 'on' : 'off');
    if (!tickSound) stopTones(true);
    renderSound();
  });

  applyTheme();
  renderSound();
  persist();
  renderState();
  setInterval(tick, 100);
  function foreground() {
    tick();
    // Try resuming an already authorized, interrupted context on return.
    // If the browser blocks it, the status and Nghe thử button remain available.
    if (document.visibilityState !== 'hidden' && sound && audio && !audioReady()) void unlockAudio();
  }
  document.addEventListener('visibilitychange', foreground);
  window.addEventListener('focus', foreground);
  window.addEventListener('pageshow', foreground);
})();
