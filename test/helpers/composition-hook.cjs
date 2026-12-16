const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
function compile(file, dependencies) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(require.resolve(file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, require: name => dependencies[name] });
  return module.exports;
}
const keys = compile('../../app/lib/input-composition.ts', {});
module.exports = react => compile('../../app/hooks/useCompositionGuard.ts', { react, '@/app/lib/input-composition': keys });
