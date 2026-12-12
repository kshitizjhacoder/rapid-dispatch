import { Link } from 'react-router';
import { PageContainer } from '@/layout/PageContainer';

export default function NotFoundPage() {
  return (
    <PageContainer title="Page not found" lead="The address may be wrong, or the page has moved.">
      <Link to="/" className="font-semibold text-fleet-available">
        Go to the start page
      </Link>
    </PageContainer>
  );
}
