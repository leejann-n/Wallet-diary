// 실행 환경 감지: 로컬 서버(api/status 응답)가 있으면 서버 모드, 없거나 연결이 안 되면 "정적 데모 모드".
// GitHub Pages처럼 정적 파일만 있는 곳에서는 api/status가 404라서 자동으로 데모 모드가 된다.
// 경로는 모두 상대 경로(앞에 / 없음): /저장소이름/ 아래에서 열려도 동작한다.
export const env = { demo: false, ready: null };

env.ready = (async () => {
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch('api/status', { signal: ctl.signal, cache: 'no-store' });
    clearTimeout(t);
    const j = await r.json();
    env.demo = !(r.ok && j && 'key_set' in j);
  } catch { env.demo = true; }
  document.documentElement.dataset.mode = env.demo ? 'demo' : 'server';
  return env;
})();

// 서버 모드였다가 호출 중에 연결이 끊기면 데모 모드로 내려간다.
export function setDemo() { env.demo = true; document.documentElement.dataset.mode = 'demo'; }
