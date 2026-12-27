import { Link } from 'react-router-dom';
import { Layers } from 'lucide-react';
import { ROUTE_PATHS } from '@ipovista/config';
import { Badge, Button, Card, EmptyState, PageHeader } from '../../components/ui';

export function ModuleStagePage({
  title,
  description,
  plannedStage,
  note,
}: {
  title: string;
  description: string;
  plannedStage: string;
  note: string;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
      <PageHeader
        title={title}
        description={description}
        breadcrumb={[{ label: 'Overview', to: ROUTE_PATHS.overview }, { label: title }]}
        actions={<Badge tone="highlight">{plannedStage}</Badge>}
      />
      <Card>
        <EmptyState
          icon={<Layers size={26} strokeWidth={1.75} color="var(--color-highlight)" />}
          title={`${title} is scheduled for ${plannedStage}`}
          description={note}
          action={
            <Link to={ROUTE_PATHS.overview}>
              <Button variant="secondary" size="sm">
                Return to Overview
              </Button>
            </Link>
          }
        />
      </Card>
    </div>
  );
}
