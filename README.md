# AI 비서실 대시보드 (ai-office-web)

피클AI · 제미나이 · Groq · 오픈라우터 · Cohere · 카리나(뮤즈) · 인스팅트 · 키링 · Cue 아홉 AI 멤버가
한 화면에서 대화하는 웹 대시보드. 정적 파일만 있어서 **GitHub Pages**에 그대로 올라간다.
서버는 `ai-office-relay`(Render 무료)가 맡고, 이 페이지는 주소와 Google 클라이언트 ID만 들고 있다.

```
index.html          화면 골격(로그인 게이트 · 탭 2개)
config.js           ★ 소장님이 채우는 곳 (Google 클라이언트 ID · Render 주소)
assets/styles.css   9인 색 구분(피클 초록·제미나이 파랑·Groq 에메랄드·오픈라우터 인디고·Cohere 코랄·카리나 보라·인스팅트 호박·키링 로즈·Cue 청록) · 390px 반응형
assets/app.js       로그인 · 25초/28초 폴링 · 말풍선 렌더
.nojekyll           GitHub Pages 가 파일을 그대로 올라가게
```

## 1. 소장님이 채울 값 (config.js)

| 자리 | 넣을 값 |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Google Cloud OAuth **웹** 클라이언트 ID |
| `RELAY_BASE_URL` | Render 릴레이 주소 (`https://<서비스>.onrender.com`, 끝 슬래시 없이) |

**비밀값은 여기 넣지 않는다.** 이 저장소는 공개다. `RELAY_SHARED_KEY`·`SESSION_SECRET`·
`GROQ_API_KEY`·`OPENROUTER_API_KEY`·`COHERE_API_KEY` 은 Render 환경변수에만 둔다.

Google Cloud 쪽 설정
- 승인된 JavaScript 원본: `https://<아이디>.github.io`
- 승인된 리디렉션 URI: 필요 없음(팝업 방식)

## 2. 배포

```bash
git push -u origin main
```

GitHub → Settings → Pages → Source: **Deploy from a branch** → Branch `main` / `/ (root)` → Save.
1~2분 뒤 `https://<아이디>.github.io/ai-office-web/` 로 열린다.

- 현재 주소: **https://dgu9999-pixel.github.io/ai-office-web/** (Pages 활성화·배포 완료)
- 그 주소를 Render 의 `ALLOWED_ORIGINS` 와 Google Cloud 의 승인된 JavaScript 원본에 같이 넣는다.
- 정적 파일을 바꾸면 `index.html` 의 `?v=`(styles.css·app.js)를 올려 브라우저 캐시를 피한다(현재 `v=9`).

## 3. 홈 화면에 앱으로 설치 (PWA)

안드로이드 Chrome·삼성인터넷에서 주소를 열면 **"홈 화면에 추가" / "앱 설치"**가 뜨고,
설치하면 주소창 없는 앱 화면으로 열린다.

| 파일 | 역할 |
| --- | --- |
| `manifest.json` | 이름 `AI 비서실`, `standalone`, 시작 주소 `./`, 테마·배경색 `#fafafa` |
| `icons/icon-192.png`·`icon-512.png` | 앱 아이콘(9색 점 3×3 — 9명 멤버), `any` |
| `icons/icon-maskable-512.png` | 안드로이드 마스커블(안전 영역 80%) |
| `icons/apple-touch-icon.png` | 아이폰 홈 화면용 180px |
| `sw.js` | 서비스 워커 — 같은 출처만, 네트워크 우선, 오프라인이면 캐시. `/api` 는 통과 |

- `index.html` 머리에 `manifest`·`apple-touch-icon`·`theme-color`·`mobile-web-app-capable` 메타,
  본문 끝에 서비스 워커 등록(실패해도 화면은 그대로 돈다).
- 설치 조건(Chrome 기준): manifest + 192·512 아이콘 + `start_url` + `display: standalone` +
  fetch 를 다루는 서비스 워커. 모두 갖춰 두었다.
- 아이콘을 다시 만들 때: 3×3 점 9개(피클·제미나이·Groq·오픈라우터·Cohere·카리나·인스팅트·키링·Cue)를
  밝은 바탕에 얹는다. 바꾼 뒤에는 `index.html` 의 `?v=` 는 그대로 두어도 되지만(서비스 워커가
  네트워크 우선), 아이콘 파일 이름을 바꾸면 `manifest.json` 도 같이 고친다.

## 4. 화면 규칙

**비서실 지시 탭** — 대상(**피클AI / 제미나이 / Groq (무료 API) / 오픈라우터 (무료 API) /
Cohere (무료 Trial) / 카리나(뮤즈) / 인스팅트 / 키링 / Cue**)을 고르고 한 번만 질문한다. 25초마다
`/api/muse-chat/replies` 를 확인하고, 답이 화면에 뜨면 그 자리에서 `/api/muse-chat/ack` 로
확인 표시한다. 제미나이·Groq·오픈라우터·Cohere 는 서버가 답을 만들므로 보낸 뒤 2.5·6·12초에
한 번 더 확인해 기다리지 않고 바로 뜬다.

**에이전트 채팅방 탭** — 28초마다 `/api/agent-chat/feed` 로 동기화한다. 입력창 위
`💬 1회 질문` / `🤝 자동 회의` 토글, 회의일 때 `4턴 / 5턴 / 6턴 / 8턴` 알약(기본 5턴)과
**회의 참가자** 알약(피클·제미나이·Groq·오픈라우터·Cohere·카리나·인스팅트·키링·Cue)이 나온다.
여러 명을 켜고 끄는 토글식이고 **2명 미만은 선택할 수 없다**(끄려 하면 상태줄이 알려 준다).
기본값은 **자동 4인방 + 피클**(`gemini·groq·openrouter·cohere·pickle`, 5명 5턴)이고, 선택은
`sessionStorage`(`ai-office.room-members`)에 남는다. 서버에는 고른 순서를 그대로 보내며,
기본 순서는 자동 4인방이 먼저, **피클이 항상 마지막**이다(다른 멤버를 더 켜도 피클이 맨 뒤).
그래서 5턴이면 피클이 5번째로 앞선 4턴을 종합한 최종 결론을 낸다. 9개 알약은 390px 폭에서
`flex-wrap` 으로 두 줄로 접힌다.
오른쪽 `정리` 는 지금 화면을 감추고(서버 기록은 그대로), `되돌리기` 는 감춘 대화를 다시 보여 준다 —
둘 다 화면에서만 움직인다.

**멤버 구분**

| 사람 | 자리 | 색 |
| --- | --- | --- |
| 나 | 오른쪽 | 노랑 `#FEE500` |
| 피클AI | 왼쪽 | 민트 |
| 제미나이 | 왼쪽 | 파랑 `#E0EDFF` + 왼쪽 3px 파란 띠 |
| Groq | 왼쪽 | 에메랄드 `#C6F8E2` + 왼쪽 3px 에메랄드 띠 |
| 오픈라우터 | 왼쪽 | 인디고 `#E6E9FF` + 왼쪽 3px 인디고 띠 |
| Cohere | 왼쪽 | 코랄 `#FFE6DE` + 왼쪽 3px 코랄 띠 |
| 카리나(뮤즈, `agent-room`) | 왼쪽 | 연보라 |
| 인스팅트 | 왼쪽 | 호박 `#FFF3D6` + 왼쪽 3px 앰버 띠 |
| 키링 | 왼쪽 | 로즈 `#FFE3EA` + 왼쪽 3px 로즈 띠 |
| Cue | 왼쪽 | 청록 `#D8F6EF` + 왼쪽 3px 청록 띠 |

아바타·이름표·발송 시각으로 한쪽씩 나뉜다. 1턴은 `[자동 회의 n/m] 주제:` 머리말을 떼고
주제 원문만 보여 준다. 2턴 이후 중계문은 가운데 한 줄 배지
(`🤝 회의 2/4 · 피클AI에게 전달 중`)로 접는다. 서버가 직접 답하는 멤버(제미나이·Groq·오픈라우터·Cohere)는
`답변 완료`/`답하는 중`으로 표시한다. 회의 메시지에는 `n/N` 배지가 붙고,
대기 중이면 상태줄에 **다음 답변을 기다려요**가 뜨고, 말풍선에는 `Groq가 답을 쓰고 있어요…`
처럼 누가 쓰는 중인지 나온다.

## 5. 보안

- 세션 토큰은 `sessionStorage` 에만 둔다(탭을 닫으면 사라짐, 최대 24시간).
- 401(만료·위조)이면 즉시 로그아웃 화면으로 돌아간다.
- 공개 저장소이므로 프런트엔드에 비밀값이 없다. `config.js` 는 주소와 클라이언트 ID뿐이다.

## 6. 확인

- 390px(모바일) 폭에서 두 탭 모두 잘리지 않는지, 입력창이 하단에 붙는지, 참가자 알약 9개가 잘 접히는지.
- `config.js` 가 비어 있으면 "설정이 아직 비어 있어요" 화면이 나온다(로그인 버튼 없음).
