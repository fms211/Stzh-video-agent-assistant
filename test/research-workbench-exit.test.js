const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

// Execute the workbench's real event callbacks with controlled hooks/stores.
// Native modality, draft text and focus are verified separately in the browser.
function setup() {
  const states = [];
  let cursor = 0, exits = 0, active = true;
  const dirtyReports = [];
  const react = {
    useState(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
      return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }];
    },
    useMemo: fn => fn(), useCallback: fn => fn, useEffect() {},
    useRef: value => ({ current: value }),
    useSyncExternalStore: (_subscribe, read) => read(),
  };
  const modules = {
    react,
    'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    'lucide-react': {},
    '../StudioContextTrace': { StudioContextTrace: 'trace' },
    '../ModalDialog': { ModalDialog: 'modal' },
    '../LiquidMaterialBackdrop': { LiquidMaterialBackdrop: 'backdrop' },
    '@/app/lib/research-runtime/run-connection': { createResearchRunConnection: () => ({
      subscribe() {}, getSnapshot: () => ({ snapshot: { status: 'awaiting_plan_approval' }, events: [], syncing: false, error: null }),
      isActive: () => active,
    }) },
    './layout-store': { createResearchLayoutStore: () => ({ subscribe() {}, getSnapshot: () => ({ inspectorOpen: false, activeInspectorTab: 'plan' }) }) },
    './ResearchRunSurface': { ResearchRunSurface: 'surface' },
    './RunInspector': { RunInspector: 'inspector' },
    './PromptRail': { PromptRail: 'rail' },
    './ResearchWorkbench.css': {},
  };
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('app/components/research-workbench/ResearchWorkbench.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: name => {
    if (!(name in modules)) throw Error(name);
    return modules[name];
  } });
  function render() {
    cursor = 0;
    return module.exports.ResearchWorkbench({ adapter: {}, runId: 'synthetic', onExit: () => exits++, promptPane: null, onUnsavedPlanChange: value => dirtyReports.push(value) });
  }
  function find(tree, predicate) {
    if (!tree || typeof tree !== 'object') return null;
    if (predicate(tree)) return tree;
    for (const child of [tree.props?.children].flat(Infinity)) {
      const result = find(child, predicate);
      if (result) return result;
    }
    return null;
  }
  const exit = tree => find(tree, node => node.props?.['aria-label'] === '退出运行工作台');
  const dialog = tree => find(tree, node => node.type === 'modal');
  const button = (tree, text) => find(tree, node => node.type === 'button' && node.props.children === text);
  const surface = () => find(render(), node => node.type === 'surface');
  const dirty = () => { surface().props.onPlanDirtyChange(true); surface().props.onUnsavedPlanChange(true); };
  return { render, dirty, exit, dialog, button, surface, exits: () => exits, dirtyReports, deactivate: () => { active = false; } };
}

test('clean research plan exits directly', () => {
  const h = setup(); h.exit(h.render()).props.onClick();
  assert.equal(h.exits(), 1); assert.equal(h.dialog(h.render()), null);
});

test('dirty research plan remains mounted when continuing editing', () => {
  const h = setup(); h.dirty(); h.exit(h.render()).props.onClick();
  assert.equal(h.exits(), 0); assert.ok(h.dialog(h.render()));
  h.button(h.render(), '继续编辑').props.onClick();
  assert.equal(h.exits(), 0); assert.equal(h.dialog(h.render()), null);
});

test('dismissal keeps a dirty plan and only explicit discard exits', () => {
  const h = setup(); h.dirty(); h.exit(h.render()).props.onClick();
  h.dialog(h.render()).props.onClose(); assert.equal(h.exits(), 0);
  h.exit(h.render()).props.onClick();
  h.button(h.render(), '放弃修改并退出').props.onClick(); assert.equal(h.exits(), 1);
});
test('saved plan can exit while approval still awaits the authoritative snapshot', () => {
  const h = setup(); h.surface().props.onPlanDirtyChange(true); h.surface().props.onUnsavedPlanChange(false);
  assert.equal(h.surface().props.planDirty, true); h.exit(h.render()).props.onClick(); assert.equal(h.exits(), 1);
});
test('a closed run cannot report a late save into another run navigation state', () => {
  const h = setup(); h.dirty(); h.deactivate(); h.surface().props.onUnsavedPlanChange(false);
  assert.deepEqual(h.dirtyReports, [true]);
});
