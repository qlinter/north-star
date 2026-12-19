export function SourceReview({
  checked,
  pending,
  compact = false,
}: {
  checked: string;
  pending?: boolean;
  compact?: boolean;
}) {
  if (!checked) return null;
  return (
    <small className="source-review" data-pending={pending}>
      {pending ? '动态内容待补查' : compact ? '核对' : '核对时公开可读 ·'}{' '}
      <time dateTime={checked}>{checked}</time>
    </small>
  );
}
