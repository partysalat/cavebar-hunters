// The import rules of docs/agents/architecture.md. Do not change the tables without approval from the user.

const VITEST = 'node_modules/vitest/'; // tests are next to the code, and obey the same rules
const THREE = 'node_modules/(three|@types/three)/';
const INK = 'node_modules/inkjs/'; // runs the dialogue, see docs/adr/0004

const LAYERS = {
  game: [],
  draw: [],
  content: ['game', 'draw'],
  view: ['game', 'draw'],
};
const GAME = {
  core: [],
  world: ['core'],
  party: ['core'],
  encounter: ['core', 'world', 'party'],
  hunt: ['core', 'world', 'party', 'encounter'],
  cavebar: ['core', 'party'],
  quests: ['core', 'party', 'cavebar'],
  dialogue: ['core'],
};
const VIEW = {
  stage: [],
  places: ['stage'],
  actors: ['stage'],
  playback: ['stage', 'places', 'actors', 'hud', 'speech', 'audio'],
  hud: [],
  speech: [],
  audio: [],
};

const rule = (name, comment, from, to) => ({ name, comment, severity: 'error', from, to });
const any = (names) => `(${names.join('|')})`;

const layers = Object.entries(LAYERS).map(([layer, others]) =>
  rule(`layer-${layer}`, `${layer} imports only: ${[layer, ...others].join(', ')}`, { path: `^src/${layer}/` }, {
    pathNot: [`^src/${any([layer, ...others])}/`, VITEST, ...(layer === 'view' ? [THREE] : []), ...(layer === 'game' ? [INK] : [])],
  }),
);
const modules = (layer, table) =>
  Object.entries(table).map(([name, others]) =>
    rule(`${layer}-${name}`, `${layer}/${name} imports only the index.ts of: ${others.join(', ') || 'no module'}`, { path: `^src/${layer}/${name}/` }, {
      path: `^src/${layer}/`,
      pathNot: [`^src/${layer}/${name}/`, ...(others.length ? [`^src/${layer}/${any(others)}/index\\.ts$`] : [])],
    }),
  );

export default {
  forbidden: [
    ...layers,
    ...modules('game', GAME),
    ...modules('view', VIEW),
    rule('game-index', 'Import a game module only through its index.ts', { pathNot: '^src/game/[^/]+/' }, { path: '^src/game/[^/]+/', pathNot: '^src/game/[^/]+/index\\.ts$' }),
    rule('ink', 'Only game/dialogue imports inkjs', { path: '^src/', pathNot: ['^src/game/dialogue/'] }, { path: INK }),
    rule('starts', 'A start point imports only game and content', { path: '^starts/' }, { pathNot: '^src/(game|content)/' }),
    rule('no-circular', 'No import cycles', {}, { circular: true }),
    rule('known-modules', 'A new layer or module needs a row in the tables', { path: '^src/', pathNot: ['^src/(content|draw|app)/', `^src/game/(index\\.ts|index\\.test\\.ts|${any(Object.keys(GAME))}/)`, `^src/view/${any(Object.keys(VIEW))}/`] }, {}),
  ],
  options: {
    tsPreCompilationDeps: true, // also check `import type`
    tsConfig: { fileName: 'tsconfig.json' },
    doNotFollow: { path: 'node_modules' },
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'types', 'default'] },
  },
};
