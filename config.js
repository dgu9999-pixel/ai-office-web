/* AI 비서실 대시보드 설정 — 이 파일에는 비밀값을 절대 넣지 않는다.
 *
 * 넣을 값은 두 개뿐이다(설계도 03-2 의 01·04).
 *   1) GOOGLE_CLIENT_ID : Google Cloud Console → OAuth 웹 클라이언트 ID
 *   2) RELAY_BASE_URL   : Render 릴레이 서비스 주소 (끝 슬래시 없이)
 *
 * RELAY_SHARED_KEY·SESSION_SECRET 같은 키는 여기에 넣지 않는다. 서버(Render)에만 둔다.
 * 공개 저장소에 올라가므로 이 파일은 누구나 읽는다.
 */
window.AI_OFFICE_CONFIG = {
  GOOGLE_CLIENT_ID: '284471387312-1ba8hsnd2qt8jsdbd8l1pgo4l8q4bcf8.apps.googleusercontent.com',
  RELAY_BASE_URL: 'https://ai-office-relay-lwpt.onrender.com',
};
