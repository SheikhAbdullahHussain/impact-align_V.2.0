import { beforeEach, describe, expect, it, vi } from 'vitest';
import { findLiveTopic } from './topics-live';

const { getPublishedContent } = vi.hoisted(() => ({ getPublishedContent: vi.fn() }));
vi.mock('./site-content', () => ({ getPublishedContent }));

beforeEach(() => getPublishedContent.mockReset());

const published = {
  title: 'About',
  eyebrow: 'About',
  intro: 'Intro.',
  topics: [
    { title: 'Vision & Mission', description: 'Short.', body: ['Paragraph one.'] },
    { title: 'Brand New', description: 'Added in admin.', body: [] },
  ],
};

describe('findLiveTopic', () => {
  it('uses the published text when the section is published', async () => {
    getPublishedContent.mockResolvedValue(published);
    const found = await findLiveTopic('about', 'vision-and-mission');
    expect(found?.section.published).toBe(true);
    expect(found?.topic.body).toEqual(['Paragraph one.']);
  });

  it('finds a topic that was added in the admin panel and has no body', async () => {
    getPublishedContent.mockResolvedValue(published);
    const found = await findLiveTopic('about', 'brand-new');
    expect(found?.topic.title).toBe('Brand New');
    expect(found?.topic.body).toBeUndefined();
  });

  it('gives null for a topic that the published section does not have', async () => {
    getPublishedContent.mockResolvedValue(published);
    expect(await findLiveTopic('about', 'governance')).toBeNull();
  });

  it('falls back to the built-in text when nothing is published', async () => {
    getPublishedContent.mockResolvedValue(null);
    const found = await findLiveTopic('about', 'vision-and-mission');
    expect(found?.topic.title).toBe('Vision & Mission');
  });

  it('gives null for an unknown section without asking the API', async () => {
    expect(await findLiveTopic('nope', 'x')).toBeNull();
    expect(getPublishedContent).not.toHaveBeenCalled();
  });
});
