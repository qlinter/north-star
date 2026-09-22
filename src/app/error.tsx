'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="panel empty-state" role="alert">
      <h1>页面暂时无法打开</h1>
      <p>可以重试，或检查本机服务是否正常运行。</p>
      <button className="button primary" onClick={reset}>
        重新尝试
      </button>
    </section>
  );
}
