import type { SectionContentDto } from '@impactalign/types';
import { sections, type SectionContent, type TopicItem } from './section-content';
import { getPublishedContent } from './site-content';
import { findTopic, slugify } from './topics';

/**
 * Topic for a public topic page. Published admin content wins; the built-in text is used
 * until the section is published. A published section that lacks the topic gives null (404).
 */
export async function findLiveTopic(
  sectionSlug: string,
  topicSlug: string,
): Promise<{ section: SectionContent; topic: TopicItem } | null> {
  const base = sections.find((s) => s.slug === sectionSlug);
  if (!base) return null;

  const published = await getPublishedContent<SectionContentDto>('section', sectionSlug);
  if (!published) return findTopic(sectionSlug, topicSlug);

  const section: SectionContent = {
    slug: base.slug,
    title: published.title,
    eyebrow: published.eyebrow,
    intro: published.intro,
    published: true,
    topics: published.topics.map((topic) => ({
      title: topic.title,
      description: topic.description,
      ...(topic.body.length > 0 ? { body: topic.body } : {}),
    })),
  };
  const topic = section.topics.find((t) => slugify(t.title) === topicSlug);
  return topic ? { section, topic } : null;
}
