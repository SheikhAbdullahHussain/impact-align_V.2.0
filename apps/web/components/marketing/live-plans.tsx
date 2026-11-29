import type { PlansContentDto } from '@impactalign/types';
import { getPublishedContent } from '@/lib/site-content';
import { PlansBlock } from './plans-block';

/** Published plans from the admin panel; a "coming soon" note until then. */
export async function LivePlans({
  planKey,
  id,
  label,
}: {
  readonly planKey: string;
  readonly id: string;
  readonly label: string;
}) {
  const content = await getPublishedContent<PlansContentDto>('plans', planKey);
  return <PlansBlock id={id} fallbackTitle={label} content={content} />;
}
