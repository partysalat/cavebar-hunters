// Finds each content folder. To add an item, add a folder: src/content/<kind>/<id>/{rules,look,sound}.ts
import type { DinoLook } from '../draw/index.ts';

const PARTS = ['rules', 'look', 'sound'] as const;
type Item = { [part in (typeof PARTS)[number]]?: unknown };
/** By kind, then by ID */
export type Content = Record<string, Record<string, Item>>;

export function findContent(files: Record<string, unknown>): Content {
  const content: Content = {};
  for (const [path, module] of Object.entries(files)) {
    const [kind, id, file] = path.split('/').slice(-3);
    const part = file.replace('.ts', '') as keyof Item;
    ((content[kind] ??= {})[id] ??= {})[part] = (module as Item)[part];
  }
  return content;
}
export const content = findContent(import.meta.glob('../content/*/*/{rules,look,sound}.ts', { eager: true }));

/** Returns one line for each error. */
export function contentErrors(content: Content): string[] {
  const errors: string[] = [];
  const kindOf: Record<string, string> = {};
  for (const [kind, items] of Object.entries(content))
    for (const [id, item] of Object.entries(items)) {
      const check = (ok: boolean, what: string) => ok || errors.push(`content/${kind}/${id}: ${what}`);
      check(/^[a-z]+(-[a-z]+)*$/.test(id), 'the folder name must be lower-case words with hyphens');
      check(!kindOf[id], `the ID is also used in ${kindOf[id]}`);
      kindOf[id] = kind;
      for (const part of PARTS) check(!!item[part], `${part}.ts must export \`${part}\``);
      check(!!(item.rules as { name?: string } | undefined)?.name, 'rules.ts needs a name');
      if (kind === 'dinos' && item.look) for (const e of dinoErrors(item.look as DinoLook)) check(false, `look.ts: ${e}`);
    }
  return errors;
}

function* dinoErrors(look: DinoLook) {
  for (const n of ['scale', 'tempo', 'dust'] as const) if (!(look[n] > 0)) yield `${n} must be larger than 0`;
  for (const [name, ramp] of Object.entries(look.ramps)) if (ramp.length !== 5 || !ramp.every((c) => /^#[0-9a-f]{6}$/.test(c))) yield `the ramp ${name} needs 5 colors`;
  for (const [bone] of look.spine) if (!look.skeleton.bones[bone]) yield `the spine uses the unknown bone ${bone}`;
  if (!Object.keys(look.attacks).length) yield 'a Dino needs an attack';
}
