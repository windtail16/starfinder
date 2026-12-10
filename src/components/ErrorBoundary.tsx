/* 화면 하나가 오류로 멈춰도 앱 전체가 까맣게 되지 않게 막는 경계.
   새 버전이 배포된 뒤 예전 화면에서 코드 조각(chunk)을 못 받으면 한 번 자동으로 새로고침. */
import { Component, type ReactNode } from 'react';
import { band, chip, primary, row, wrap } from './ui/cls';

const CHUNK = /dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch|ChunkLoadError|Loading chunk|MIME type/i;
const KEY = 'sf-chunk-reload';

type P = { children: ReactNode; onClose?: () => void };
type S = { err: Error | null };

export class ErrorBoundary extends Component<P, S> {
  state: S = { err: null };
  static getDerivedStateFromError(err: Error): S { return { err }; }
  componentDidCatch(err: Error) {
    console.error('[Starfinder] 화면 오류', err);
    if (CHUNK.test(String(err?.message ?? err))) {
      let last = 0;
      try { last = Number(sessionStorage.getItem(KEY)) || 0; } catch { /* 저장 불가 */ }
      if (Date.now() - last > 30000) { // 30초 안에 반복되면 무한 새로고침하지 않음
        try { sessionStorage.setItem(KEY, String(Date.now())); } catch { /* 저장 불가 */ }
        location.reload();
      }
    }
  }
  render() {
    const { err } = this.state;
    if (!err) return this.props.children;
    const chunk = CHUNK.test(String(err.message));
    return (
      <main className={band()} role="alert">
        <div className={wrap()}>
          <h1 style={{ fontSize: 24 }}>{chunk ? '새 버전을 받는 중이에요' : '이 화면을 여는 중 문제가 생겼어요'}</h1>
          <p className="text-mute">{chunk ? '앱이 업데이트됐어요. 새로고침하면 바로 열려요.' : '아래 내용을 캡처해 알려 주시면 고칠게요.'}</p>
          {!chunk && <pre className="max-h-[40vh] overflow-auto whitespace-pre-wrap break-all rounded-[10px] border border-line bg-[rgba(255,255,255,.05)] p-2.5 text-s">{String(err.name)}: {String(err.message)}{err.stack ? '\n' + err.stack.split('\n').slice(0, 4).join('\n') : ''}</pre>}
          <div className={row()}>
            <button className={primary()} onClick={() => location.reload()}>새로고침</button>
            {this.props.onClose && <button className={chip()} onClick={() => { this.setState({ err: null }); this.props.onClose?.(); }}>닫기</button>}
          </div>
        </div>
      </main>
    );
  }
}
