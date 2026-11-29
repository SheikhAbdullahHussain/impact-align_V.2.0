import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TopicPage } from '@/components/marketing/topic-page';
import { findLiveTopic } from '@/lib/topics-live';

type Params = Promise<{ section: string; topic: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { section, topic } = await params;
  const found = await findLiveTopic(section, topic);
  if (!found) return {};
  return {
    title: found.topic.title,
    description: found.topic.description,
    alternates: { canonical: `/${section}/${topic}` },
  };
}

export default async function Page({ params }: { params: Params }) {
  const { section, topic } = await params;
  const found = await findLiveTopic(section, topic);
  if (!found) notFound();
  return <TopicPage section={found.section} topic={found.topic} />;
}
