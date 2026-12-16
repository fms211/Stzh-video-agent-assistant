const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function compile(file,modules){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{module,exports:module.exports,require:id=>modules[id]});return module.exports;}
const keys=compile('app/lib/input-composition.ts',{});
const hook=()=>compile('app/hooks/useCompositionGuard.ts',{react:{useRef:current=>({current})},'@/app/lib/input-composition':keys}).useCompositionGuard();
function event(key,nativeEvent={}){return {key,nativeEvent,prevented:false,stopped:false,preventDefault(){this.prevented=true;},stopPropagation(){this.stopped=true;}};}
test('composition detection covers native, React and Windows 229 events',()=>{
 for(const input of [{isComposing:true},{keyCode:229},{nativeEvent:{isComposing:true}},{nativeEvent:{keyCode:229}}])assert.equal(keys.isCompositionKey(input),true);
 assert.equal(keys.isCompositionKey({}),false);assert.equal(keys.isCompositionKey({},true),true);
});
test('composing Escape cannot trigger native dialog cancellation',()=>{const guard=hook(),e=event('Escape');guard.handlers.onCompositionStartCapture();guard.handlers.onKeyDownCapture(e);assert.equal(e.prevented,true);assert.equal(e.stopped,true);});
test('composing Enter reaches native IME while avoiding application hotkeys and submit',()=>{const guard=hook(),enter=event('Enter'),submit=event('submit');guard.handlers.onCompositionStartCapture();guard.handlers.onKeyDownCapture(enter);guard.handlers.onSubmitCapture(submit);assert.equal(enter.stopped,true);assert.equal(enter.prevented,false);assert.equal(submit.prevented,true);});
test('ordinary keys and submission work again after composition ends',()=>{const guard=hook();guard.handlers.onCompositionStartCapture();guard.handlers.onCompositionEndCapture();for(const key of ['Enter','Escape','Tab']){const e=event(key);guard.handlers.onKeyDownCapture(e);assert.equal(e.stopped,false);}const submit=event('submit');guard.handlers.onSubmitCapture(submit);assert.equal(submit.prevented,false);});
test('Windows 229 Escape is protected even without a compositionstart event',()=>{const guard=hook(),e=event('Escape',{keyCode:229});guard.handlers.onKeyDownCapture(e);assert.equal(e.prevented,true);});
