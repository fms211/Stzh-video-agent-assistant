const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

// Actual provider effects with controlled fonts and storage. This is lifecycle
// evidence, not a browser rendering or local-font permission acceptance test.
function harness() {
  const hooks = [], effects = [], fonts = [], addedFonts = [], styles = new Map(), values = new Map(), listeners = new Map();
  let cursor = 0, identity = 'user:1', context;
  const same = (a,b) => a && b && a.length === b.length && a.every((v,i)=>Object.is(v,b[i]));
  const react = {
    createContext: () => ({ Provider: 'provider' }), useContext: () => context,
    useState(initial) { const i=cursor++;const slot=hooks[i] ||= { value:typeof initial==='function'?initial():initial };return [slot.value,next=>{slot.value=typeof next==='function'?next(slot.value):next;}]; },
    useRef(value) { return (hooks[cursor++] ||= { value:{current:value} }).value; },
    useMemo(fn,deps) { const i=cursor++,old=hooks[i];if(old&&same(old.deps,deps))return old.value;const value=fn();hooks[i]={deps,value};return value; },
    useCallback(fn,deps) { return this.useMemo(()=>fn,deps); },
    useEffect(fn,deps) { const i=cursor++,old=hooks[i];if(old&&same(old.deps,deps))return;const slot={deps,cleanup:null};hooks[i]=slot;effects.push(()=>{old?.cleanup?.();slot.cleanup=fn();}); },
  };
  // The hooks are called as imported functions, not methods.
  react.useCallback=(fn,deps)=>react.useMemo(()=>fn,deps);
  react.useLayoutEffect=react.useEffect;
  const storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
  const root={style:{setProperty:(key,value)=>styles.set(key,value),removeProperty:key=>styles.delete(key)},dataset:{}};
  class FontFace {
    constructor(family,source,descriptors) {Object.assign(this,{family,source,descriptors});this.promise=new Promise((resolve,reject)=>{this.resolve=()=>resolve(this);this.reject=reject;});fonts.push(this);}
    load(){return this.promise;}
  }
  const modules={
    react,
    'react/jsx-runtime':{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})},
    './AuthProvider':{useAuth:()=>({user:identity==='guest'?null:{id:Number(identity.split(':')[1])}})},
    '@/app/lib/data-owner':{currentDataOwner:()=>identity,ownerScope:value=>value},
  };
  function compile(file) {
    const module={exports:{}};
    const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
    vm.runInNewContext(code,{module,exports:module.exports,require:id=>{if(!(id in modules))throw Error(id);return modules[id];},FontFace,document:{documentElement:root,fonts:{add:face=>addedFonts.push(face)}},localStorage:storage,window:{addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)},console});
    return module.exports;
  }
  const settings=compile('app/lib/typography-settings.ts');modules['@/app/lib/typography-settings']=settings;
  const {TypographyProvider}=compile('app/components/TypographyProvider.tsx');
  const render=()=>{cursor=0;context=TypographyProvider({children:null}).props.value;while(effects.length)effects.shift()();};
  const flush=async()=>{for(let n=0;n<5;n++){render();await new Promise(setImmediate);}return context;};
  return {fonts,addedFonts,styles,values,storage,root,settings,flush,render,get context(){return context;},setOwner:owner=>{identity=owner;},unmount:()=>hooks.forEach(slot=>slot.cleanup?.())};
}

test('default requests no optional font; a shared three-role font loads only once',async()=>{
  const h=harness();await h.flush();assert.equal(h.fonts.length,0);
  h.context.preview(h.settings.TYPOGRAPHY_PRESETS.soft);await h.flush();assert.equal(h.fonts.length,1);
  assert.match(h.fonts[0].source,/rounded\.woff2/);h.fonts[0].resolve();await h.flush();
  assert.match(h.styles.get('--font-ui'),/StzhUIRounded/);assert.equal(h.context.busy,false);
});
test('a late font load cannot replace the newer selection',async()=>{
  const h=harness();await h.flush();h.context.preview(h.settings.TYPOGRAPHY_PRESETS.soft);await h.flush();
  h.context.preview(h.settings.TYPOGRAPHY_PRESETS.modern);await h.flush();
  h.fonts.find(f=>f.source.includes('misans')).resolve();await h.flush();assert.match(h.styles.get('--font-ui'),/MiSans/);
  h.fonts.find(f=>f.source.includes('rounded')).resolve();await h.flush();assert.match(h.styles.get('--font-ui'),/MiSans/);
  h.context.save();assert.equal(JSON.parse(h.values.get('tszh:v2:user:1:typography')).ui.id,'misans');
});
test('failed loading preserves active fonts, blocks save and cancellation restores saved settings',async()=>{
  const h=harness();await h.flush();const original=h.styles.get('--font-ui');
  h.context.preview(h.settings.TYPOGRAPHY_PRESETS.soft);await h.flush();h.fonts[0].reject(Error('offline'));await h.flush();
  assert.equal(h.styles.get('--font-ui'),original);assert.ok(h.context.error);assert.throws(()=>h.context.save());assert.equal(h.values.size,0);
  h.context.cancel();await h.flush();assert.equal(h.context.error,'');assert.equal(h.context.dirty,false);assert.equal(h.styles.get('--font-ui'),original);
});
test('retry reloads a failed font rather than reusing a rejected cache entry',async()=>{
  const h=harness();await h.flush();h.context.preview(h.settings.TYPOGRAPHY_PRESETS.soft);await h.flush();
  h.fonts[0].reject(Error('missing'));await h.flush();h.context.retry();await h.flush();assert.equal(h.fonts.length,2);
  h.fonts[1].resolve();await h.flush();assert.equal(h.context.error,'');assert.match(h.styles.get('--font-ui'),/Rounded/);
});
test('account changes clear old styling before paint and discard pending old-account loads',async()=>{
  const h=harness();await h.flush();h.context.preview(h.settings.TYPOGRAPHY_PRESETS.modern);await h.flush();h.fonts[0].resolve();await h.flush();h.context.save();await h.flush();
  h.context.preview(h.settings.TYPOGRAPHY_PRESETS.soft);await h.flush();
  h.setOwner('user:2');h.render();assert.equal(h.styles.has('--font-ui'),false);
  await h.flush();h.fonts.find(f=>f.source.includes('rounded')).resolve();await h.flush();
  assert.doesNotMatch(h.styles.get('--font-ui'),/Rounded|MiSans/);assert.equal(h.context.dirty,false);assert.equal(h.values.has('tszh:v2:user:2:typography'),false);
  h.setOwner('user:1');await h.flush();assert.match(h.styles.get('--font-ui'),/MiSans/);
});
test('storage write failure keeps the draft and saved record intact until retry',async()=>{
  const h=harness();await h.flush();h.context.preview(h.settings.TYPOGRAPHY_PRESETS.modern);await h.flush();h.fonts[0].resolve();await h.flush();
  const set=h.storage.setItem;h.storage.setItem=()=>{throw Error('quota');};assert.throws(()=>h.context.save(),/quota/);await h.flush();
  assert.equal(h.context.dirty,true);assert.equal(h.values.size,0);h.storage.setItem=set;h.context.save();await h.flush();assert.equal(h.context.dirty,false);
});
test('fixed-weight fonts do not pretend to have a variable bold face',async()=>{
  const h=harness();await h.flush();h.context.preview(h.settings.TYPOGRAPHY_PRESETS.mixed);await h.flush();h.fonts.forEach(f=>f.resolve());await h.flush();
  assert.equal(h.styles.get('--heading-font-weight'),'600');assert.equal(h.styles.get('--prose-emphasis-weight'),'400');
  assert.equal(h.fonts.find(f=>f.source.includes('wenkai')).descriptors.weight,'400');
});
test('unmount invalidates pending font application',async()=>{
  const h=harness();await h.flush();h.context.preview(h.settings.TYPOGRAPHY_PRESETS.soft);await h.flush();const previous=h.styles.get('--font-ui');
  h.unmount();h.fonts[0].resolve();await new Promise(setImmediate);assert.equal(h.styles.get('--font-ui'),previous);
});
