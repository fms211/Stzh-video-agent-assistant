const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
function compile(file,modules){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module,exports:module.exports,require:id=>modules[id]});return module.exports;}
const text=compile('app/lib/heading-text.ts',{});
const Heading=compile('app/components/HeadingContent.tsx',{react:React,'react/jsx-runtime':require('react/jsx-runtime'),'@/app/lib/heading-text':text}).default;
const render=children=>renderToStaticMarkup(React.createElement('h2',null,React.createElement(Heading,null,children)));
test('nested final emphasis is cleaned without altering internal punctuation',()=>{assert.equal(render(['标题 · ',React.createElement('strong',{key:'bold'},'版本1.40。')]),'<h2>标题 · <strong>版本1.40</strong></h2>');});
test('trailing decorative icon does not prevent final text cleanup',()=>{assert.equal(render(['标题。',React.createElement('svg',{key:'icon','aria-hidden':true})]),'<h2>标题<svg aria-hidden="true"></svg></h2>');});
test('links, inline code and unchanged message source retain punctuation',()=>{const source='正文。';assert.equal(render(React.createElement('a',{href:'https://example.com/path.'},'网址.')),'<h2><a href="https://example.com/path.">网址.</a></h2>');assert.equal(render(React.createElement('code',null,'v1.40.')),'<h2><code>v1.40.</code></h2>');assert.equal(source,'正文。');});
