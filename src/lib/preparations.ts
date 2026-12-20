import methods from '../techniques/steps.json' with { type: 'json' };

type Methods = Record<string, { reference: string; steps: string[] }>;
const all = methods as Methods;

const escape = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');

/** 公共步骤 → 每一步的 HTML。参数必须和方法里的 {占位符} 完全对应，缺一个或多一个都让构建失败。 */
export function preparationSteps(name: string, params: Record<string, string>): string[] {
  const method = all[name];
  if (!method) throw new Error(`Unknown preparation method: ${name}`);
  const expected = new Set(method.steps.flatMap((step) => [...step.matchAll(/\{(\w+)\}/g)].map((m) => m[1])));
  const given = Object.keys(params);
  if (given.length !== expected.size || !given.every((key) => expected.has(key))) {
    throw new Error(`${name}: expected text parameters ${[...expected].sort().join(', ')}`);
  }
  return method.steps.map((step) => step.replace(/\{(\w+)\}/g, (_, key: string) => escape(params[key])));
}

export { all as preparationMethods };
