import { PageHeading } from '../../components/ui';
import { ResearchJournal } from '../../components/research-journal';
export const metadata = { title: '研究笔记' };
export default async function Research({
  searchParams,
}: {
  searchParams: Promise<{ asset?: string; snapshot?: string; review?: string; metric?: string }>;
}) {
  const { asset, snapshot, review, metric } = await searchParams;
  return (
    <>
      <PageHeading
        title="研究笔记"
        description="先固定当时的证据，再记录事实、假设和判断。每次保存都会保留一个版本。"
      />
      <ResearchJournal
        key={JSON.stringify([asset, snapshot, review, metric])}
        initialAsset={asset}
        initialSnapshot={typeof snapshot === 'string' ? snapshot : undefined}
        initialReview={review}
        initialMetric={metric}
      />
    </>
  );
}
