import { EmptyState } from '../components/ui';
export default function NotFound() {
  return (
    <section className="panel">
      <EmptyState
        title="没有找到这个研究页面"
        description="标的可能尚未加入观察范围，或链接已经变更。"
        href="/overview"
        linkText="返回总览"
      />
    </section>
  );
}
