(function () {
  'use strict';
  const T = window.ExamTimer;
  const $ = id => document.getElementById(id);
  const KEY = 'test-timer-session-v1';
  const get = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const put = (key, value) => { try { localStorage.setItem(key, value); } catch { /* Timer still works without storage. */ } };
  let state = T.restore(get(KEY)) || T.createSession();
  const soundKey = view => view === 'passive' ? 'test-timer-passive-sound' : 'test-timer-sound';
  let sound = get(soundKey(state.view)) === 'on';
  let milestoneNodes = [];
  let audio = null;
  let lastWarning = null;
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
    const view = state.view;
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) throw new Error('Web Audio unavailable');
      if (!audio) audio = new Audio();
      if (audio.state !== 'running') await audio.resume();
    } catch {
      put(soundKey(view), 'off');
      if (state.view === view) {
        sound = false;
        renderSound();
      }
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
    } catch { /* Visual warnings remain available. */ }
  }

  function paceInto(el, seconds) {
    const value = seconds === null ? '—' : String(Math.max(0, Math.floor(seconds)));
    if (el.dataset.value === value) return;
    el.dataset.value = value;
    el.replaceChildren(document.createTextNode(value));
    if (seconds !== null) {
      const unit = document.createElement('span');
      unit.className = 'stat-unit muted';
      unit.textContent = ' giây/câu';
      el.append(unit);
    }
  }

  function renderSections() {
    const index = T.currentIndex(state);
    const list = $('sections');
    list.replaceChildren();
    T.SECTIONS.forEach((s, i) => {
      const li = document.createElement('li');
      const active = state.phase !== 'finished' && i === index;
      const excluded = !state.order.includes(i);
      li.className = 'section-item' + (active ? ' active' : '') + (excluded ? ' excluded' : '');
      if (active) li.setAttribute('aria-current', 'step');
      const top = document.createElement('div');
      top.className = 'section-top';
      const number = document.createElement('span');
      number.className = 'section-number';
      number.textContent = 'Phần ' + (i + 1);
      const status = document.createElement('span');
      status.className = 'section-status';
      status.textContent = state.results[i] ? 'Xong' : active ? 'Hiện tại' : '';
      top.append(number, status);
      const title = document.createElement('div');
      title.className = 'section-title';
      title.textContent = s.name;
      const meta = document.createElement('div');
      meta.className = 'section-meta';
      meta.textContent = s.questions + ' câu · ' + (s.seconds / 60) + ' phút · ' + (s.seconds / s.questions) + 's/câu';
      li.append(top, title, meta);
      list.append(li);
    });
    const totals = T.totals(state);
    $('overall').textContent = totals.completed + '/' + state.order.length + ' hoàn thành';
  }

  function renderSummary() {
    const finished = state.phase === 'finished';
    $('summary').hidden = !finished;
    if (!finished) return;
    const list = $('result-list');
    list.replaceChildren();
    state.order.forEach(i => {
      const s = T.SECTIONS[i];
      const r = state.results[i];
      const row = document.createElement('div');
      row.className = 'result-row';
      const name = document.createElement('span');
      const nameText = document.createElement('strong');
      nameText.textContent = s.name;
      const detail = document.createElement('small');
      detail.textContent = r.reason === 'timeout' ? 'Hết giờ' : 'Kết thúc sớm';
      name.append(nameText, detail);
      const result = document.createElement('span');
      const count = document.createElement('strong');
      const time = document.createElement('small');
      if (state.view === 'passive') {
        count.textContent = T.formatTime(r.usedMs) + ' đã dùng';
        time.textContent = 'Giới hạn ' + T.formatTime(s.seconds * 1000);
      } else {
        count.textContent = state.answers[i] + '/' + s.questions + ' câu';
        time.textContent = T.formatTime(r.usedMs) + ' / ' + T.formatTime(s.seconds * 1000);
      }
      result.append(count, time);
      row.append(name, result);
      list.append(row);
    });
  }

  function renderMilestones(index) {
    const list = $('milestone-list');
    list.replaceChildren();
    milestoneNodes = T.milestones(index).map(point => {
      const item = document.createElement('li');
      item.className = 'milestone-item';
      const time = document.createElement('strong');
      time.textContent = T.formatTime(point.elapsedMs);
      const question = document.createElement('span');
      question.textContent = point.question + ' câu';
      item.append(time, question);
      list.append(item);
      return { ...point, item };
    });
  }

  function updateMilestones(used) {
    const next = milestoneNodes.findIndex(point => used < point.elapsedMs);
    milestoneNodes.forEach((point, i) => {
      const reached = used >= point.elapsedMs;
      point.item.classList.toggle('reached', reached);
      point.item.classList.toggle('next', i === next);
      point.item.setAttribute('aria-current', i === next ? 'step' : 'false');
    });
  }

  function renderState(now = Date.now()) {
    const index = T.currentIndex(state);
    const section = T.SECTIONS[index];
    const { phase } = state;
    const ready = phase === 'ready';
    const waiting = phase === 'waiting';
    const running = phase === 'running';
    const finished = phase === 'finished';
    const totals = T.totals(state);
    const passive = state.view === 'passive';

    renderSections();
    $('part-label').textContent = finished ? totals.completed + ' phần đã kết thúc' : (state.position + 1) + ' / ' + state.order.length + ' phần';
    $('section-name').textContent = finished ? 'Hoàn thành phiên luyện' : section.name;
    $('section-vi').textContent = finished ? (passive ? 'Quan sát thụ động · không ghi số câu thực tế' : totals.marked + '/' + totals.questions + ' câu đã đánh dấu') : section.vi;
    $('clock-caption').textContent = finished ? 'Phiên luyện đã kết thúc' : waiting ? 'Sẵn sàng cho phần tiếp theo' : 'Thời gian còn lại';
    $('stats').hidden = finished || passive;
    $('passive-stats').hidden = finished || !passive;
    $('milestones').hidden = finished || !passive;
    if (passive && !finished) {
      $('target-total').textContent = ' / ' + section.questions + ' câu';
      paceInto($('passive-pace'), section.seconds / section.questions);
      renderMilestones(index);
    }
    $('answered').textContent = String(state.answers[index]);
    $('answer-total').textContent = ' / ' + section.questions + ' câu';
    paceInto($('pace'), section.seconds / section.questions);

    $('primary').hidden = passive && running;
    $('primary').disabled = running && (passive || state.answers[index] === section.questions);
    $('primary').textContent = ready ? 'Bắt đầu' : waiting ? 'Bắt đầu phần tiếp theo' : running ? '+1 câu đã làm' : 'Luyện lại';
    $('undo').hidden = !running || passive;
    $('undo').disabled = passive || state.answers[index] === 0;
    $('finish').hidden = !running;
    $('reset').hidden = ready || finished;
    $('hint').textContent = passive
      ? ready
        ? state.waitBetween ? 'Mốc tiến độ tự cập nhật; chờ xác nhận giữa các phần.' : 'Mốc tiến độ tự cập nhật và tự chuyển phần khi hết giờ.'
        : running ? 'Số câu mục tiêu được tính theo thời gian, không phải số câu thực tế đã làm.'
        : waiting ? 'Chờ bắt đầu phần tiếp theo. Đồng hồ chưa tính giờ.'
        : 'Chế độ quan sát không ghi nhận số câu thực tế hay điểm số.'
      : ready
      ? state.waitBetween ? 'Đồng hồ chờ bạn xác nhận trước khi bắt đầu phần tiếp theo.' : 'Tự chuyển phần khi hết giờ. Không tạm dừng giữa các phần.'
      : running ? 'Bấm +1 sau mỗi câu đã làm. Đồng hồ không dừng khi bạn đổi tab.'
      : waiting ? 'Chỉ bắt đầu khi hệ thống thi cho phép tiếp tục.'
      : 'Số câu đã làm được đánh dấu thủ công; đây không phải điểm số bài thi.';
    $('settings').hidden = !ready;
    $('mode').value = state.mode;
    $('view-mode').value = state.view;
    $('wait-between').checked = state.waitBetween;
    $('wait-between').disabled = state.mode !== 'all';

    renderSummary();
    renderClock(now);
  }

  function renderClock(now) {
    const index = T.currentIndex(state);
    const s = T.SECTIONS[index];
    const duration = s.seconds * 1000;
    const rem = T.remaining(state, now);
    const running = state.phase === 'running';
    const used = state.phase === 'finished' ? state.results[index].usedMs : duration - rem;
    const time = T.formatTime(rem);
    const progress = Math.min(100, used / duration * 100);
    const level = running ? (rem <= 10000 ? 'danger' : rem <= 60000 ? 'warning' : 'normal') : 'normal';
    $('timer-card').classList.toggle('warning', level === 'warning');
    $('timer-card').classList.toggle('danger', level === 'danger');
    const phaseText = { ready: 'Sẵn sàng', waiting: 'Chờ bắt đầu', running: level === 'danger' ? '10 giây cuối' : level === 'warning' ? '1 phút cuối' : 'Đang tính giờ', finished: 'Hoàn thành' }[state.phase];
    setText($('phase-label'), phaseText);
    setText($('clock'), time);
    $('progress-fill').style.width = progress + '%';
    $('time-progress').setAttribute('aria-valuenow', String(Math.floor(progress)));
    setText($('elapsed'), 'Đã dùng ' + T.formatTime(Math.floor(used / 1000) * 1000));
    setText($('limit'), T.formatTime(duration));
    if (state.view === 'passive') {
      if (state.phase !== 'finished') {
        setText($('target-count'), String(T.targetQuestions(index, used)));
        updateMilestones(used);
      }
    } else {
      const outstanding = s.questions - state.answers[index];
      paceInto($('remaining-pace'), outstanding ? rem / 1000 / outstanding : null);
    }
    const title = running ? time + ' · ' + s.name : 'Test Timer';
    if (document.title !== title) document.title = title;
    if (running && lastWarning !== null && level !== lastWarning && level !== 'normal') beep();
    lastWarning = running ? level : null;
  }

  function update(next, now = Date.now()) {
    if (next !== state) {
      const changedSection = state.phase === 'running' && (next.position !== state.position || next.phase !== 'running');
      const changedView = state.view !== next.view;
      state = next;
      if (changedView) {
        sound = get(soundKey(state.view)) === 'on';
        renderSound();
      }
      if (changedSection) { beep(true); lastWarning = null; }
      persist();
      renderState(now);
    } else {
      renderClock(now);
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
    else if (state.phase === 'running' && state.view === 'manual') update(T.mark(state, 1, now), now);
    else if (state.phase === 'finished') update(T.createSession(state.mode, state.waitBetween, state.view), now);
  });
  $('undo').addEventListener('click', () => update(T.mark(state, -1)));
  $('finish').addEventListener('click', () => {
    if (state.phase !== 'running') return;
    const previous = state.position;
    if (!window.confirm('Kết thúc phần này ngay? Thời gian còn lại sẽ không được chuyển sang phần tiếp theo.')) return;
    const now = Date.now();
    const fresh = T.sync(state, now);
    update(fresh.position === previous && fresh.phase === 'running' ? T.finish(fresh, now) : fresh, now);
  });
  $('reset').addEventListener('click', () => {
    if (window.confirm(state.view === 'passive' ? 'Đặt lại phiên luyện? Toàn bộ tiến trình thời gian sẽ bị xóa.' : 'Đặt lại phiên luyện? Toàn bộ thời gian và số câu đã đánh dấu sẽ bị xóa.')) {
      update(T.createSession(state.mode, state.waitBetween, state.view));
    }
  });
  $('mode').addEventListener('change', () => {
    if (state.phase === 'ready') update(T.createSession($('mode').value, $('wait-between').checked, state.view));
  });
  $('view-mode').addEventListener('change', () => {
    if (state.phase === 'ready') update(T.createSession(state.mode, state.waitBetween, $('view-mode').value));
  });
  $('wait-between').addEventListener('change', () => {
    if (state.phase === 'ready') update(T.createSession(state.mode, $('wait-between').checked, state.view));
  });
  $('theme').addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    put('test-timer-theme', theme);
    applyTheme();
  });
  $('sound').addEventListener('click', async () => {
    sound = !sound;
    put(soundKey(state.view), sound ? 'on' : 'off');
    renderSound();
    if (sound) { await unlockAudio(); beep(); }
  });

  applyTheme();
  renderSound();
  persist();
  renderState();
  setInterval(tick, 200);
  document.addEventListener('visibilitychange', tick);
  window.addEventListener('focus', tick);
})();
