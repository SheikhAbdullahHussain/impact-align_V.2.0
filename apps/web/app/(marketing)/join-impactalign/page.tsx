import { LiveSectionPage } from '@/components/marketing/section-page-live';
import { LivePlans } from '@/components/marketing/live-plans';
import { sectionMetadata } from '@/lib/section-metadata';

export const metadata = sectionMetadata('join-impactalign');

export default function Page() {
  return (
    <>
      <LiveSectionPage slug="join-impactalign" />
      <LivePlans planKey="membership" id="membership" label="Membership" />
      <LivePlans planKey="subscription" id="subscription" label="Subscription" />
    </>
  );
}
