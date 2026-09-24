import { PageHeading } from '../../../components/ui';
import { ResearchJournal } from '../../../components/research-journal';
export const metadata = { title: '研究' };
export default async function Research({
  searchParams,
}: {
  searchParams: Promise<{ asset?: string; snapshot?: string }>;
}) {
  const { asset, snapshot } = await searchParams;
  return (
    <>
      <PageHeading
        eyebrow="RESEARCH JOURNAL"
        title="留住判断，也留住改变的理由。"
        description="把事实、解释与假设分开，固定当时的证据，再记录判断与复盘。"
      />
      <ResearchJournal initialAsset={asset} initialSnapshot={snapshot} />
    </>
  );
}
