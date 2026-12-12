import { PageContainer } from '@/layout/PageContainer';

export default function ComingSoonPage({ title = 'Coming soon' }: { title?: string }) {
  return (
    <PageContainer title={title} lead="This screen is being built.">
      <div />
    </PageContainer>
  );
}
