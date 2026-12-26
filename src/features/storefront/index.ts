import { content } from "./fixtures/information";

export const informationSlugs = Object.keys(content);
export function getInformation(slug: string) {
  return Object.hasOwn(content, slug) ? content[slug] : undefined;
}
