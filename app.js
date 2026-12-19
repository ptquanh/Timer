(function () {
  'use strict';
  const T = window.ExamTimer;
  const $ = id => document.getElementById(id);
  const KEY = 'test-timer-session-v2';
  const SOUND_KEY = 'test-timer-passive-sound';
  const get = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const put = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Works without storage. */ } };
  const saved = get(KEY);
  let state = T.restore(saved) || (!saved && T.migrateLegacy(get('test-timer-session-v1'))) || T.createSession();
  let sound = get(SOUND_KEY) === 'on';
  let audio = null;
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
  function renderSound() {
    $('sound').textContent = 'Âm thanh: ' + (sound ? 'bật' : 'tắt');
    $('sound').setAttribute('aria-pressed', String(sound));
  }
  async function unlockAudio() {
    if (!sound) return;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error('Web Audio unavailable');
      if (!audio) audio = new Audio();
      if (audio.state !== 'running') await audio.resume();
    } catch {
      sound = false;
      put(SOUND_KEY, 'off');
      renderSound();
    }
  }
  function beep(transition = false) {
    if (!sound || !audio || audio.state !== 'running') return;
    try {
      const tones = transition ? [660, 880] : [720];
      tones.forEach((freq, i) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        const at = audio.currentTime + i * .19;
        oscillator.frequency.value = freq;
        gain.gain.setValueAtTime(.0001, at);
        gain.gain.exponentialRampToValueAtTime(.13, at + .02);
        gain.gain.exponentialRampToValueAtTime(.0001, at + .15);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start(at);
        oscillator.stop(at + .16);
      });
    } catch { /* Visual state remains available. */ }
  }

  function renderSections() {
    const list = $('sections');
    list.replaceChildren();
    const finished = state.phase === 'finished';
    T.SECTIONS.forEach((section, index) => {
      const active = !finished && index === state.position;
      const ended = finished || index < state.position;
      const li = document.createElement('li');
      li.className = 'section-item' + (active ? ' active' : '');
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
    $('question-card').classList.toggle('warning', running && data.questionRemainingMs <= 5000 && data.questionRemainingMs > 3000);
    $('question-card').classList.toggle('danger', running && data.questionRemainingMs <= 3000);
    $('total-card').classList.toggle('warning', running && data.totalRemainingMs <= 60000 && data.totalRemainingMs > 10000);
    $('total-card').classList.toggle('danger', running && data.totalRemainingMs <= 10000);
    const title = running ? questionTime + ' / ' + totalTime + ' · Test Timer' : 'Test Timer';
    if (document.title !== title) document.title = title;
  }

  function update(next, now = Date.now()) {
    if (next !== state) {
      const changedSection = state.phase === 'running' && (next.position !== state.position || next.phase === 'finished');
      state = next;
      if (changedSection) beep(true);
      persist();
      renderState(now);
    } else {
      renderClocks(now);
    }
  }

  function tick() {
    const now = Date.now();
    update(T.sync(state, now), now);
  }

  $('primary').addEventListener('click', () => {
    void unlockAudio();
    const now = Date.now();
    if (state.phase === 'ready' || state.phase === 'waiting') update(T.start(state, now), now);
    else if (state.phase === 'finished') update(T.createSession(state.waitBetween), now);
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
    sound = !sound;
    put(SOUND_KEY, sound ? 'on' : 'off');
    renderSound();
    if (sound) { await unlockAudio(); beep(); }
  });

  applyTheme();
  renderSound();
  persist();
  renderState();
  setInterval(tick, 100);
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('focus', tick);
})();
