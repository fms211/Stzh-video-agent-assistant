"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),ts=require("typescript");

function fixture(busy=false){
  let closed=0;const hooks={useRef:initial=>({current:initial}),useLayoutEffect(){}};
  const jsx=(type,props)=>({type,props});const compiled=ts.transpileModule(fs.readFileSync(require.resolve("../app/components/ModalDialog.tsx"),"utf8"),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
  }).outputText;const mod={exports:{}};
  vm.runInNewContext(compiled,{exports:mod.exports,require:name=>name==="react"?hooks:name==="react/jsx-runtime"?{jsx,jsxs:jsx}:require("./helpers/composition-hook.cjs")(hooks)});
  return {props:mod.exports.ModalDialog({children:null,className:"test",busy,onClose:()=>closed++}).props,closed:()=>closed};
}
function escape(handled=false){return {key:"Escape",keyCode:27,defaultPrevented:handled,nativeEvent:{isComposing:false,keyCode:27},
  preventDefault(){this.defaultPrevented=true;},stopPropagation(){this.stopped=true;}};}
test("Escape delegates one close request and blocks the native close-watcher default",()=>{
  const f=fixture(),event=escape();f.props.onKeyDown(event);
  assert.equal(event.defaultPrevented,true);assert.equal(event.stopped,true);assert.equal(f.closed(),1);
});
test("a menu-handled Escape cannot also close its containing dialog",()=>{
  const f=fixture(),event=escape(true);f.props.onKeyDown(event);assert.equal(f.closed(),0);
});
test("a nested menu can reach its document listener before the dialog consumes Escape",()=>{
  const f=fixture(),event=escape();event.target={closest:()=>({})};event.currentTarget={};
  f.props.onKeyDown(event);assert.equal(event.defaultPrevented,false);assert.equal(event.stopped,undefined);assert.equal(f.closed(),0);
});
test("busy dialogs block Escape default without invoking close",()=>{
  const f=fixture(true),event=escape();f.props.onKeyDown(event);assert.equal(event.defaultPrevented,true);assert.equal(f.closed(),0);
});
test("composition Escape keeps the dialog open and prevents the browser default",()=>{
  const f=fixture(),event=escape();f.props.onCompositionStartCapture();f.props.onKeyDownCapture(event);f.props.onKeyDown(event);
  assert.equal(event.defaultPrevented,true);assert.equal(f.closed(),0);
});
