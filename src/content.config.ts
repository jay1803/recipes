import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import steps from './techniques/steps.json' with { type: 'json' };

// 一道菜 = src/content/recipes/{类别}/{文件名}.yaml，网址是 /{类别}/{文件名}.html。
// 带「html」注释的字段可以写内联 HTML（<b>、<span class="temp">、<a>），照原样输出。
const html = z.string().min(1);
const level = <T extends [string, ...string[]]>(values: T) => z.enum(values).optional();

const method = z.enum(Object.keys(steps) as [string, ...string[]]);
const step = z.union([
  html,
  // 公共步骤：method 是 src/techniques/steps.json 里的键，params 是纯文字，生成时转义。
  z.object({ prep: method, params: z.record(z.string(), z.string()).default({}) }).strict(),
]);

const lensBlock = z.union([
  z.object({ p: html }).strict(),
  z.object({ micro: html }).strict(),
  z.object({ macros: z.array(z.object({ v: html, k: html }).strict()).min(1) }).strict(),
  z.object({ facts: z.array(z.object({ k: html, v: html }).strict()).min(1) }).strict(),
]);

const lens = <T extends [string, ...string[]]>(levels: T) => z.object({
  icon: z.string(),
  title: z.string(),
  verdict: z.object({ text: html, level: level(levels) }).strict(),
  body: z.array(lensBlock).min(1),
}).strict();

const recipes = defineCollection({
  loader: glob({ pattern: '*/*.yaml', base: './src/content/recipes' }),
  schema: z.object({
    // 首页排序：数字大的在前。新菜用当前最大值 + 1。
    order: z.number().int(),
    pageTitle: z.string(),
    eyebrow: html,
    title: html,
    accent: html,
    subtitle: html,
    meta: z.array(z.object({ k: html, v: html }).strict()).min(1),
    // 出处必填：改编来源的作者和链接
    credit: html,
    ingredients: z.array(z.object({
      icon: z.string(),
      head: html,
      items: z.array(z.object({ name: html, opt: html.optional(), qty: html }).strict()).min(1),
      // 食材栏下方的小字说明（用量来源等）
      note: html.optional(),
    }).strict()).min(1),
    // 仅勃艮第红酒炖牛肉：变体标记说明
    legend: html.optional(),
    phases: z.array(z.object({
      tag: html,
      title: html,
      note: html,
      steps: z.array(step).min(1),
    }).strict()).min(1),
    tips: z.object({
      title: html,
      lead: html,
      items: z.array(z.object({ title: html, body: html }).strict()).min(1),
    }).strict(),
    // 仅勃艮第红酒炖牛肉：四个版本速览（整段 HTML）
    bonus: html.optional(),
    // 双视角必填
    fitness: lens(['lean', 'mid', 'rich']),
    prep: lens(['low']),
    // 页脚：原始出处链接
    foot: html,
    card: z.object({
      emoji: z.string(),
      kicker: html,
      // 首页卡片上的菜名，可以比详情页标题短
      title: html,
      desc: html,
      tags: z.array(z.string()).min(1),
      fit: z.object({ text: html, level: level(['lean', 'mid', 'rich']) }).strict(),
      prep: z.object({ text: html, level: level(['low']) }).strict(),
      time: html,
      timeKind: html,
    }).strict(),
  }).strict(),
});

export const collections = { recipes };
