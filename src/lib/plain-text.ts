const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', '#39': "'" };

/** 内容字段里的内联 HTML → 一行纯文字（用在 <meta> 里，由 Astro 重新转义）。 */
export const plainText = (html: string) => html
  .replace(/<[^>]*>/g, '')
  .replace(/&(#39|\w+);/g, (entity, name) => ENTITIES[name] ?? entity)
  .replace(/\s+/g, ' ')
  .trim();
