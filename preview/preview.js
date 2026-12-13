/* 미리보기용 목 데이터 — 실제 배포 파일이 아니다. */
(() => {
  const now = Date.now();
  const iso = (msAgo) => {
    const d = new Date(now - msAgo);
    const p = (v, w) => String(v).padStart(w, '0');
    return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1, 2)}-${p(d.getUTCDate(), 2)}T${p(d.getUTCHours(), 2)}:${p(d.getUTCMinutes(), 2)}:${p(d.getUTCSeconds(), 2)}.${p(d.getUTCMilliseconds() * 1000, 6)}Z`;
  };

  const topic = '다음 주 P5L 스크러버 배관 융합 작업 안전 계획';
  const mid = 'm1';

  const MOCK = [
    {
      id: 'a1', message: topic, source: 'agent-room', status: 'done',
      reply: '1턴: 위험요소는 ① 잔류가스 ② 고소작업 ③ 화기 ④ 감전 ⑤ 협착 다섯 가지입니다. 융합 전 가스농도 측정과 작업허가서를 먼저 받고, 2인 1조로 배치하는 순서를 제안합니다.',
      created_at: iso(9 * 60000), replied_at: iso(8 * 60000), acked: true,
      meeting_id: mid, topic, turn_index: 1, max_turns: 4, turns_left: 3,
    },
    {
      id: 'a2', message: `[자동 회의 2/4] 주제: ${topic}\n\n상대(메타 뮤즈)의 직전 답변:\n"1턴: 위험요소는 ① 잔류가스 …"\n\n이 주제에 대해 직전 답변을 이어받아 이번 턴 답변만 주세요.`,
      source: 'pickle', status: 'done',
      reply: '2턴: 실행 관점에서 ① 가스농도 측정은 융합 전 30분·작업 중 1시간 간격으로 기록이 남아야 하고, ② 고소작업은 안전대 부착설비 설치 후 작업허가서에 사진을 붙이는 게 현장 점검에서 걸리지 않습니다.',
      created_at: iso(7 * 60000), replied_at: iso(6 * 60000), acked: true,
      meeting_id: mid, topic, turn_index: 2, max_turns: 4, turns_left: 2,
    },
    {
      id: 'a3', message: `[자동 회의 3/4] 주제: ${topic}\n\n상대(피클AI)의 직전 답변:\n"2턴: 실행 관점에서 …"\n\n이 주제에 대해 직전 답변을 이어받아 이번 턴 답변만 주세요.`,
      source: 'agent-room', status: 'pending', reply: null,
      created_at: iso(2 * 60000), replied_at: null, acked: false,
      meeting_id: mid, topic, turn_index: 3, max_turns: 4, turns_left: 1,
    },
    {
      id: 'd1', message: '내일 오전 안전교육 자료 목차만 잡아줘', source: 'pickle', status: 'done',
      reply: '목차 초안: 1) 최근 아차사고 사례 2) 스크러버 배관 융합 절차 3) 보호구 착용 4) 비상연락·대피. 15분 분량이면 1·2번에 시간을 더 쓰는 게 좋습니다.',
      created_at: iso(30 * 60000), replied_at: iso(28 * 60000), acked: true,
      meeting_id: null, topic: null, turn_index: null, max_turns: null, turns_left: 0,
    },
  ];

  window.fetch = async (url, options = {}) => {
    const target = String(url);
    let body = { ok: true, items: [] };
    if (target.includes('/api/agent-chat/feed')) body = { ok: true, count: MOCK.length, items: MOCK };
    else if (target.includes('/api/muse-chat/replies')) body = { ok: true, count: MOCK.length, items: MOCK.filter((i) => i.status === 'done') };
    else if (target.includes('/api/muse-chat/ack')) body = { ok: true, acked: 0 };
    else if (target.includes('/api/muse-chat/pending')) body = { ok: true, count: 0, items: [] };
    else if (target.includes('/api/muse-chat/send')) body = { ok: true, item: MOCK[0] };
    return { ok: true, status: 200, json: async () => body };
  };

  sessionStorage.setItem('ai-office.session', 'preview-token');
  sessionStorage.setItem('ai-office.email', 'dgu9999@gmail.com');

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      const roomTab = document.querySelector('.tab[data-tab="room"]');
      if (roomTab) roomTab.click();
      const meetingSeg = document.querySelector('.seg[data-mode="meeting"]');
      if (meetingSeg) meetingSeg.click();
    }, 400);
  });
})();
