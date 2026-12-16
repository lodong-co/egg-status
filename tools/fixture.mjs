/**
 * 보정(corrections) 검사용 상태 사본.
 *
 * <p>전에는 실제 보정 기록이 있는 2026-08-19, 20 을 그대로 검사했다. 그런데 막대는
 * 90일만 보관하므로 그날이 지나가자 찾을 칸이 없어 검사가 깨졌다. 화면은 멀쩡한데
 * 시험지 날짜만 낡은 것이다.
 *
 * <p>보정은 화면이 색을 바꿔 주는 장치가 아니다. 사람이 그날 칸의 숫자를 정상으로
 * 고쳐 넣고, corrections 에 이유를 적어 툴팁에 「보정됨」 이 뜨게 하는 것이다.
 * 그래서 사본도 그 모양으로 만든다. <b>어제</b>를 골라
 * <ul>
 *   <li>관리 콘솔: 정상으로 고친 칸 + 보정 메모. 초록이고 툴팁에 「보정됨」 이 떠야 한다</li>
 *   <li>웹호스팅: 실패 칸, 메모 없음. 초록이면 안 된다 (보정 메모가 다른 컴포넌트로 번지지 않는지)</li>
 * </ul>
 * 날이 지나도 늘 같은 것을 본다.
 */
import fs from 'node:fs';

export const FIX_REASON = '점검 주소 오류 (검사용 보정)';

export function correctionFixture(docsDir) {
  const state = JSON.parse(fs.readFileSync(docsDir + '/state.json', 'utf8'));
  const k = new Date(Date.now() + 9 * 3600 * 1000 - 86400000);
  const day = k.toISOString().slice(0, 10);
  const corrected = { ok: 100, total: 100, slow: 0 };
  const failing = { ok: 0, total: 100, confirmed: 100, fails: { 'probe-404': 100 }, slow: 0 };
  state.daily = state.daily || {};
  state.daily.console = { ...(state.daily.console || {}), [day]: corrected };
  state.daily.web = { ...(state.daily.web || {}), [day]: failing };
  state.corrections = [
    ...(Array.isArray(state.corrections) ? state.corrections : []),
    { component: 'console', day, reason: FIX_REASON, at: new Date().toISOString() },
  ];
  return { state, day, body: JSON.stringify(state) };
}
