/* AI 비서실 대시보드 — 피클AI · 제미나이 · Groq · 오픈라우터 · Cohere · 카리나(뮤즈) · 인스팅트 · 키링 · Cue
 *
 * 이 파일에는 비밀값이 없다. 주소와 Google 클라이언트 ID만 config.js 에서 읽는다.
 * 세션 토큰은 sessionStorage 에만 두고, 401 이 오면 로그인 화면으로 돌아간다.
 */
(() => {
  'use strict';

  const cfg = window.AI_OFFICE_CONFIG || {};
  const CLIENT_ID = String(cfg.GOOGLE_CLIENT_ID || '').trim();
  const BASE = String(cfg.RELAY_BASE_URL || '').trim().replace(/\/+$/, '');

  const SESSION_KEY = 'ai-office.session';
  const EMAIL_KEY = 'ai-office.email';
  const MODE_KEY = 'ai-office.room-mode';
  const TURNS_KEY = 'ai-office.room-turns';
  const MEMBERS_KEY = 'ai-office.room-members';

  const SPEAKERS = {
    pickle: { name: '피클AI', initial: '피', cls: 'pickle' },
    gemini: { name: '제미나이', initial: '제', cls: 'gemini' },
    groq: { name: 'Groq', initial: 'G', cls: 'groq' },
    openrouter: { name: '오픈라우터', initial: '오', cls: 'openrouter' },
    cohere: { name: 'Cohere', initial: 'C', cls: 'cohere' },
    'agent-room': { name: '카리나', initial: '카', cls: 'muse' },
    web: { name: '카리나', initial: '카', cls: 'muse' },
    instinct: { name: '인스팅트', initial: '인', cls: 'instinct' },
    keyring: { name: '키링', initial: '키', cls: 'keyring' },
    cue: { name: 'Cue', initial: 'C', cls: 'cue' },
  };

  /* 서버가 직접 답하는 멤버(폴링 없음) — 보낸 뒤 빠른 재확인을 걸 대상 */
  const AUTO_MEMBERS = new Set(['gemini', 'groq', 'openrouter', 'cohere']);

  /* 회의 참가자 — 서버(ai-office-relay)가 이 목록 순서대로 첫 턴부터 돈다. 2명 이상.
   * 자동 4인방(제미나이·Groq·오픈라우터·Cohere)이 먼저 답하고 피클이 마지막에 전체 결론을 맺는다. */
  const ORDER = ['gemini', 'groq', 'openrouter', 'cohere', 'agent-room', 'instinct', 'keyring', 'cue', 'pickle'];
  const MEMBERS = ORDER.slice();
  const DEFAULT_MEMBERS = ['gemini', 'groq', 'openrouter', 'cohere', 'pickle'];
  const DEFAULT_TURNS = 5;

  function orderMembers(list) {
    const want = Array.isArray(list) ? list : [];
    const rank = (member) => {
      const index = ORDER.indexOf(member);
      return index < 0 ? ORDER.length : index;
    };
    return MEMBERS.filter((member) => want.includes(member)).sort((a, b) => rank(a) - rank(b));
  }

  const DESK_POLL_MS = 25000;
  const ROOM_POLL_MS = 28000;

  const state = {
    desk: [],
    room: [],
    acked: new Set(),
    mode: 'single',
    turns: DEFAULT_TURNS,
    members: DEFAULT_MEMBERS.slice(),
    deskTimer: null,
    roomTimer: null,
    tab: 'desk',
    sending: false,
    clearedAt: null,
  };

  const $ = (selector) => document.querySelector(selector);

  const ui = {
    setup: $('#setup-view'),
    login: $('#login-view'),
    app: $('#app-view'),
    gsi: $('#gsi-button'),
    loginError: $('#login-error'),
    userEmail: $('#user-email'),
    logout: $('#logout'),
    tabs: Array.from(document.querySelectorAll('.tab')),
    deskPanel: $('#panel-desk'),
    roomPanel: $('#panel-room'),
    deskThread: $('#desk-thread'),
    deskTarget: $('#desk-target'),
    deskInput: $('#desk-input'),
    deskSend: $('#desk-send'),
    deskStatus: $('#desk-status'),
    roomFeed: $('#room-feed'),
    roomInput: $('#room-input'),
    roomSend: $('#room-send'),
    roomStatus: $('#room-status'),
    roomClear: $('#room-clear'),
    roomUndo: $('#room-undo'),
    segs: Array.from(document.querySelectorAll('.seg')),
    pillsWrap: $('#turns-pills'),
    pills: Array.from(document.querySelectorAll('.pill[data-turns]')),
    agentsWrap: $('#agents-pills'),
    agentsPills: Array.from(document.querySelectorAll('.agent-pill')),
  };

  /* ------------------------------------------------------------ 설정 확인 */
  function isPlaceholder(value) {
    if (!value) return true;
    return /여기에|YOUR_|your_|example\.(com|org)|xxxx|XXXX|\.\.\./.test(value);
  }

  function configReady() {
    return !isPlaceholder(CLIENT_ID) && !isPlaceholder(BASE) && /^https?:\/\//.test(BASE);
  }

  /* ------------------------------------------------------------ API */
  async function api(path, { method = 'GET', body = null } = {}) {
    const token = sessionStorage.getItem(SESSION_KEY);
    const headers = {};
    if (body) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    let response;
    try {
      response = await fetch(BASE + path, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
      });
    } catch (error) {
      throw new Error('릴레이 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
    }

    let data = null;
    try {
      data = await response.json();
    } catch (error) {
      data = null;
    }

    if (response.status === 401) {
      logout('세션이 만료되었습니다. 다시 로그인해 주세요.');
      const unauthorized = new Error('unauthorized');
      unauthorized.unauthorized = true;
      throw unauthorized;
    }

    if (!response.ok) {
      const detail = data && (data.detail || data.message);
      throw new Error(typeof detail === 'string' ? detail : `요청을 처리하지 못했어요 (${response.status})`);
    }

    return data || {};
  }

  /* ------------------------------------------------------------ 화면 전환 */
  function show(el) {
    [ui.setup, ui.login, ui.app].forEach((view) => view && view.classList.add('hidden'));
    el.classList.remove('hidden');
  }

  function stopTimers() {
    if (state.deskTimer) clearInterval(state.deskTimer);
    if (state.roomTimer) clearInterval(state.roomTimer);
    state.deskTimer = null;
    state.roomTimer = null;
  }

  function logout(message) {
    stopTimers();
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(EMAIL_KEY);
    if (ui.userEmail) ui.userEmail.textContent = '';
    ui.loginError.textContent = message || '';
    show(ui.login);
    startGoogleButton();
  }

  /* ------------------------------------------------------------ 로그인 */
  let googleTries = 0;

  function startGoogleButton() {
    if (!configReady() || !window.google || !window.google.accounts || !window.google.accounts.id) {
      googleTries += 1;
      if (googleTries < 20) setTimeout(startGoogleButton, 400);
      return;
    }
    window.google.accounts.id.initialize({
      client_id: CLIENT_ID,
      callback: onCredential,
      auto_select: false,
      ux_mode: 'popup',
    });
    ui.gsi.innerHTML = '';
    window.google.accounts.id.renderButton(ui.gsi, {
      theme: 'filled_black',
      size: 'large',
      shape: 'pill',
      text: 'signin_with',
      logo_alignment: 'left',
      locale: 'ko',
      width: 280,
    });
  }

  async function onCredential(response) {
    ui.loginError.textContent = '';
    try {
      const data = await api('/api/auth/google', {
        method: 'POST',
        body: { credential: response.credential },
      });
      sessionStorage.setItem(SESSION_KEY, data.session_token);
      sessionStorage.setItem(EMAIL_KEY, data.email || '');
      enterApp(data.email || '');
    } catch (error) {
      if (!error.unauthorized) ui.loginError.textContent = error.message;
    }
  }

  function enterApp(email) {
    ui.userEmail.textContent = email || '';
    show(ui.app);
    setTab('desk');
    refreshDesk(true);
    state.deskTimer = setInterval(() => {
      if (state.tab === 'desk') refreshDesk(false);
    }, DESK_POLL_MS);
  }

  /* ------------------------------------------------------------ 공용 렌더 */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function formatTime(iso) {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  }

  /* 화면에서만 쓰는 '정리' 기준 시각(서버 값과 같은 모양의 마이크로초 ISO) */
  function nowMicroIso() {
    const d = new Date();
    const pad = (value, width) => String(value).padStart(width, '0');
    return (
      `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1, 2)}-${pad(d.getUTCDate(), 2)}` +
      `T${pad(d.getUTCHours(), 2)}:${pad(d.getUTCMinutes(), 2)}:${pad(d.getUTCSeconds(), 2)}` +
      `.${pad(d.getUTCMilliseconds() * 1000, 6)}Z`
    );
  }

  function splitMeeting(message) {
    const raw = String(message || '');
    const match = /^\[자동 회의 (\d+)\/(\d+)\] 주제: ([^\n]*)\n?/.exec(raw);
    if (!match) return { meeting: false, body: raw };
    return {
      meeting: true,
      turn: Number(match[1]),
      max: Number(match[2]),
      topic: match[3].trim(),
      body: raw.slice(match[0].length).trim(),
    };
  }

  function speakerOf(source) {
    return SPEAKERS[source] || { name: source || 'AI', initial: '?', cls: 'muse' };
  }

  function metaRow(name, cls, turnLabel, iso) {
    const meta = el('div', 'bubble-meta');
    if (name) meta.appendChild(el('span', null, name));
    if (turnLabel) meta.appendChild(el('span', 'turn', turnLabel));
    if (iso) meta.appendChild(el('span', null, formatTime(iso)));
    return meta;
  }

  function userBubble(text, iso, turnLabel) {
    const row = el('div', 'msg right');
    const wrap = el('div', 'bubble-wrap');
    wrap.appendChild(metaRow('나', 'user', turnLabel || '', iso));
    wrap.appendChild(el('div', 'bubble user', text));
    row.appendChild(wrap);
    row.appendChild(el('div', 'avatar user', '나'));
    return row;
  }

  function agentBubble(item, parsed) {
    const speaker = speakerOf(item.source);
    const row = el('div', 'msg');
    row.appendChild(el('div', `avatar ${speaker.cls}`, speaker.initial));

    const wrap = el('div', 'bubble-wrap');
    const turnLabel = item.meeting_id && item.turn_index ? `${item.turn_index}/${item.max_turns}` : '';
    wrap.appendChild(metaRow(speaker.name, speaker.cls, turnLabel, item.replied_at || item.created_at));
    wrap.appendChild(el('div', `bubble ${speaker.cls}`, item.reply || ''));
    row.appendChild(wrap);
    return row;
  }

  function waitingBubble(item) {
    const speaker = item ? speakerOf(item.source) : null;
    const label = speaker ? `${speaker.name}가 답을 쓰고 있어요…` : '답변을 쓰고 있어요…';
    const row = el('div', 'msg');
    const wrap = el('div', 'bubble-wrap');
    wrap.appendChild(el('div', 'bubble waiting', label));
    row.appendChild(wrap);
    return row;
  }

  function relayBadge(item, turn, max) {
    const speaker = speakerOf(item.source);
    // 제미나이·Groq·오픈라우터·Cohere 는 서버가 직접 답하므로 '전달'이 아니라 '답하는 중'이다.
    const auto = AUTO_MEMBERS.has(item.source);
    const label = item.status === 'done'
      ? (auto ? '답변 완료' : '전달 완료')
      : (auto ? '답하는 중' : '전달 중');
    return el('div', 'relay-badge', `🤝 회의 ${turn}/${max} · ${speaker.name} ${label}`);
  }

  function emptyNode(text) {
    return el('div', 'empty', text);
  }

  function isAtBottom(node) {
    if (!node) return true;
    return node.scrollHeight - node.scrollTop - node.clientHeight < 48;
  }

  function scrollToBottom(node) {
    if (node) node.scrollTop = node.scrollHeight;
  }

  /* 서버가 몇 초 만에 답하는 멤버는 다음 정기 폴링(25초)까지 기다리지 않게 한 번 더 본다. */
  function pollSoon(task, delays) {
    delays.forEach((ms) => setTimeout(task, ms));
  }

  function setStatus(node, waiting) {
    if (!node) return;
    node.textContent = waiting ? '다음 답변을 기다려요' : '대기 중인 질문이 없어요';
  }

  /* ------------------------------------------------------------ 탭 1: 비서실 지시 */
  function deskItems() {
    return state.desk
      .filter((item) => !item.meeting_id
        && (item.source === 'web' || item.source === 'pickle' || AUTO_MEMBERS.has(item.source)))
      .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  }

  function renderDesk() {
    const node = ui.deskThread;
    const atBottom = isAtBottom(node);
    node.innerHTML = '';

    const items = deskItems();
    if (!items.length) {
      node.appendChild(emptyNode('아직 지시가 없어요.\n대상을 고르고 한 번만 물어보세요.'));
      setStatus(ui.deskStatus, false);
      return;
    }

    items.forEach((item) => {
      node.appendChild(userBubble(item.message, item.created_at));
      if (item.status === 'done' && item.reply) node.appendChild(agentBubble(item));
      else node.appendChild(waitingBubble(item));
    });

    if (atBottom) requestAnimationFrame(() => scrollToBottom(node));
    setStatus(ui.deskStatus, items.some((item) => item.status === 'pending'));
  }

  function mergeItems(target, incoming) {
    const byId = new Map(target.map((item) => [item.id, item]));
    incoming.forEach((item) => byId.set(item.id, { ...(byId.get(item.id) || {}), ...item }));
    return Array.from(byId.values());
  }

  async function ackShown(items) {
    const ids = items
      .filter((item) => item.status === 'done' && !state.acked.has(item.id))
      .map((item) => item.id);
    if (!ids.length) return;
    ids.forEach((id) => state.acked.add(id));
    try {
      await api('/api/muse-chat/ack', { method: 'POST', body: { ids } });
    } catch (error) {
      /* 확인 표시 실패는 화면을 막지 않는다. 다음 폴링에서 다시 시도한다. */
      ids.forEach((id) => state.acked.delete(id));
    }
  }

  async function refreshDesk(initial) {
    try {
      if (initial) {
        const feed = await api('/api/agent-chat/feed?limit=100');
        state.desk = mergeItems(state.desk, feed.items || []);
        renderDesk();
      }
      const replies = await api('/api/muse-chat/replies?limit=50');
      state.desk = mergeItems(state.desk, replies.items || []);
      renderDesk();
      await ackShown(deskItems());
    } catch (error) {
      if (!error.unauthorized) ui.deskStatus.textContent = error.message;
    }
  }

  async function sendDesk() {
    const text = ui.deskInput.value.trim();
    if (!text || state.sending) return;
    state.sending = true;
    ui.deskSend.disabled = true;
    try {
      const data = await api('/api/muse-chat/send', {
        method: 'POST',
        body: { message: text, source: ui.deskTarget.value, meeting_turns: 1 },
      });
      state.desk = mergeItems(state.desk, [data.item]);
      ui.deskInput.value = '';
      renderDesk();
      scrollToBottom(ui.deskThread);
      if (AUTO_MEMBERS.has(ui.deskTarget.value)) {
        pollSoon(() => refreshDesk(false), [2500, 6000, 12000]);
      }
    } catch (error) {
      if (!error.unauthorized) ui.deskStatus.textContent = error.message;
    } finally {
      state.sending = false;
      ui.deskSend.disabled = false;
    }
  }

  /* ------------------------------------------------------------ 탭 2: 에이전트 채팅방 */
  function renderRoom() {
    const node = ui.roomFeed;
    const atBottom = isAtBottom(node);
    node.innerHTML = '';

    const items = state.clearedAt
      ? state.room.filter((item) => String(item.created_at || '') > state.clearedAt)
      : state.room;
    if (!items.length) {
      node.appendChild(
        state.clearedAt
          ? emptyNode('화면을 정리했어요.\n되돌리기를 누르면 다시 보여요.')
          : emptyNode('아직 대화가 없어요.\n💬 1회 질문 또는 🤝 자동 회의로 시작해 보세요.')
      );
      setStatus(ui.roomStatus, false);
      return;
    }

    items.forEach((item) => {
      const parsed = splitMeeting(item.message);
      const inMeeting = Boolean(item.meeting_id);
      // 턴 번호는 본문 머리말이 아니라 항목 필드를 먼저 믿는다(머리말이 빠져도 배지가 깨지지 않게).
      const turn = item.turn_index || parsed.turn || 0;
      const max = item.max_turns || parsed.max || 0;

      if (!inMeeting || turn <= 1) {
        const turnLabel = inMeeting && turn && max ? `${turn}/${max}` : '';
        node.appendChild(userBubble(inMeeting ? (parsed.topic || item.message) : item.message, item.created_at, turnLabel));
      } else {
        node.appendChild(relayBadge(item, turn, max));
      }

      if (item.status === 'done' && item.reply) node.appendChild(agentBubble(item, parsed));
      else node.appendChild(waitingBubble(item));
    });

    if (atBottom) requestAnimationFrame(() => scrollToBottom(node));
    setStatus(ui.roomStatus, items.some((item) => item.status === 'pending'));
  }

  async function refreshRoom() {
    try {
      const feed = await api('/api/agent-chat/feed?limit=60');
      state.room = feed.items || [];
      renderRoom();
      await ackShown(state.room.filter((item) => item.status === 'done'));
    } catch (error) {
      if (!error.unauthorized) ui.roomStatus.textContent = error.message;
    }
  }

  async function sendRoom() {
    const text = ui.roomInput.value.trim();
    if (!text || state.sending) return;
    state.sending = true;
    ui.roomSend.disabled = true;

    const agents = state.members.slice();
    if (state.mode === 'meeting' && agents.length < 2) {
      ui.roomStatus.textContent = '자동 회의에는 참가자가 2명 이상 필요해요.';
      state.sending = false;
      ui.roomSend.disabled = false;
      return;
    }
    const body =
      state.mode === 'meeting'
        ? { message: text, source: agents[0], meeting_turns: state.turns, agents }
        : { message: text, source: 'gemini', meeting_turns: 1 };

    try {
      const data = await api('/api/muse-chat/send', { method: 'POST', body });
      state.room = mergeItems(state.room, [data.item]);
      ui.roomInput.value = '';
      renderRoom();
      scrollToBottom(ui.roomFeed);
      if (state.mode === 'single' || (state.mode === 'meeting' && agents.some((member) => AUTO_MEMBERS.has(member)))) {
        pollSoon(refreshRoom, [3000, 7000, 14000]);
      }
    } catch (error) {
      if (!error.unauthorized) ui.roomStatus.textContent = error.message;
    } finally {
      state.sending = false;
      ui.roomSend.disabled = false;
    }
  }

  /* ------------------------------------------------------------ 탭·모드 */
  function setTab(name) {
    state.tab = name;
    ui.tabs.forEach((tab) => {
      const active = tab.dataset.tab === name;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    ui.deskPanel.classList.toggle('hidden', name !== 'desk');
    ui.roomPanel.classList.toggle('hidden', name !== 'room');

    if (name === 'room') {
      if (state.roomTimer) clearInterval(state.roomTimer);
      refreshRoom();
      state.roomTimer = setInterval(refreshRoom, ROOM_POLL_MS);
    } else if (state.roomTimer) {
      clearInterval(state.roomTimer);
      state.roomTimer = null;
    }
  }

  function setMode(mode) {
    state.mode = mode;
    sessionStorage.setItem(MODE_KEY, mode);
    ui.segs.forEach((seg) => seg.classList.toggle('active', seg.dataset.mode === mode));
    ui.pillsWrap.classList.toggle('hidden', mode !== 'meeting');
    if (ui.agentsWrap) ui.agentsWrap.classList.toggle('hidden', mode !== 'meeting');
  }

  /* 회의 참가자는 여러 명을 켜고 끈다(2명 미만이면 되돌린다). 서버로는 MEMBERS 순서로 보낸다. */
  function saveMembers() {
    sessionStorage.setItem(MEMBERS_KEY, JSON.stringify(state.members));
  }

  function paintMembers() {
    ui.agentsPills.forEach((pill) => {
      const on = state.members.includes(pill.dataset.member);
      pill.classList.toggle('active', on);
      pill.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function loadMembers() {
    let saved = [];
    try {
      const raw = JSON.parse(sessionStorage.getItem(MEMBERS_KEY) || '[]');
      if (Array.isArray(raw)) saved = raw;
    } catch (error) {
      saved = [];
    }
    if (saved.length < 2) saved = DEFAULT_MEMBERS.slice();
    state.members = orderMembers(saved);
    if (state.members.length < 2) state.members = DEFAULT_MEMBERS.slice();
    paintMembers();
  }

  function toggleMember(member) {
    if (!MEMBERS.includes(member)) return;
    const on = state.members.includes(member);
    if (on && state.members.length <= 2) {
      ui.roomStatus.textContent = '자동 회의에는 참가자가 2명 이상 필요해요.';
      return;
    }
    state.members = on
      ? state.members.filter((value) => value !== member)
      : orderMembers(state.members.concat(member));
    saveMembers();
    paintMembers();
    ui.roomStatus.textContent = `참가자 ${state.members.length}명 · ${meetingMembersLabel()}`;
  }

  function meetingMembersLabel() {
    return state.members.map((member) => speakerOf(member).name).join(' + ');
  }

  function setTurns(turns) {
    state.turns = turns;
    sessionStorage.setItem(TURNS_KEY, String(turns));
    ui.pills.forEach((pill) => pill.classList.toggle('active', Number(pill.dataset.turns) === turns));
  }

  /* ------------------------------------------------------------ 이벤트 */
  ui.tabs.forEach((tab) => tab.addEventListener('click', () => setTab(tab.dataset.tab)));
  ui.logout.addEventListener('click', () => logout(''));
  ui.deskSend.addEventListener('click', sendDesk);
  ui.roomSend.addEventListener('click', sendRoom);

  [ui.deskInput, ui.roomInput].forEach((input) => {
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        (input === ui.deskInput ? sendDesk : sendRoom)();
      }
    });
  });

  ui.segs.forEach((seg) => seg.addEventListener('click', () => setMode(seg.dataset.mode)));
  ui.pills.forEach((pill) => pill.addEventListener('click', () => setTurns(Number(pill.dataset.turns))));
  ui.agentsPills.forEach((pill) => pill.addEventListener('click', () => toggleMember(pill.dataset.member)));

  /* 정리·되돌리기는 화면에서만 — 서버 항목은 지우지 않는다. */
  ui.roomClear.addEventListener('click', () => {
    state.clearedAt = nowMicroIso();
    renderRoom();
  });
  ui.roomUndo.addEventListener('click', () => {
    state.clearedAt = null;
    renderRoom();
  });

  /* ------------------------------------------------------------ 시작 */
  function boot() {
    setMode(sessionStorage.getItem(MODE_KEY) === 'meeting' ? 'meeting' : 'single');
    setTurns(Number(sessionStorage.getItem(TURNS_KEY)) || DEFAULT_TURNS);
    loadMembers();

    if (!configReady()) {
      show(ui.setup);
      return;
    }

    const token = sessionStorage.getItem(SESSION_KEY);
    if (!token) {
      show(ui.login);
      startGoogleButton();
      return;
    }

    enterApp(sessionStorage.getItem(EMAIL_KEY) || '');
  }

  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') boot();
})();
