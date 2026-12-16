"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),ts=require("typescript");
function fixture(authenticated=true){
  const slots=[],effects=[],requests=[],saved=[],lateWrites=[];let cursor=0,tree,name="",mounted=true,authCalls=0;
  const hooks={useState(initial){const i=cursor++;if(!slots[i])slots[i]={value:typeof initial==="function"?initial():initial};return[slots[i].value,next=>{if(!mounted)lateWrites.push(i);slots[i].value=typeof next==="function"?next(slots[i].value):next;}];},
    useRef(initial){const i=cursor++;if(!slots[i])slots[i]={value:{current:initial}};return slots[i].value;},useMemo:fn=>fn(),useCallback:fn=>fn,
    useEffect(fn,deps){const i=cursor++,old=slots[i];if(old&&deps.length===old.deps.length&&deps.every((x,n)=>Object.is(x,old.deps[n])))return;const slot={deps};slots[i]=slot;effects.push(()=>{old?.cleanup?.();slot.cleanup=fn();});}};
  const jsx=(type,props)=>({type,props}),mod={exports:{}};
  const compiled=ts.transpileModule(fs.readFileSync(require.resolve("../app/components/plugin-center/PluginCenter.tsx"),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  vm.runInNewContext(compiled,{exports:mod.exports,requestAnimationFrame(){},require:module=>module==="react"?hooks:module==="react/jsx-runtime"?{jsx,jsxs:jsx}
    :module.endsWith("useCompositionGuard")?require("./helpers/composition-hook.cjs")(hooks)
    :module.endsWith("PluginRuntimeProvider")?{usePluginRuntime:()=>({projectId:"",selectProject(){}})}
    :module.endsWith("PluginDialog")?{PluginDialog:"dialog"}:new Proxy({},{get:()=>"component"})});
  function render(){cursor=0;tree=mod.exports.default({adapter:{},projects:[],authenticated,onAuthRequired:()=>authCalls++,onCreateProject:value=>new Promise((resolve,reject)=>requests.push({value,resolve,reject})),projectDraft:{name,onChange:value=>{name=value;},onSaved:value=>{saved.push(value);if(name.trim()===value)name="";}}});effects.splice(0).forEach(fn=>fn());}
  function nodes(node=tree){if(!node||typeof node!=="object")return[];if(Array.isArray(node))return node.flatMap(child=>nodes(child??null));return[node,...nodes(node.props?.children??null)];}
  const input=()=>nodes().find(n=>n.props?.["aria-label"]==="新项目名称"),form=()=>nodes().find(n=>n.type==="form"),button=text=>nodes().find(n=>n.type==="button"&&n.props.children===text);
  function type(value){input().props.onChange({target:{value}});render();}
  function submit(){form().props.onSubmit({preventDefault(){}});render();}
  function unmount(){mounted=false;for(const slot of slots)slot?.cleanup?.();}
  render();return{render,nodes,input,form,button,type,submit,requests,saved,lateWrites,unmount,name:()=>name,authCalls:()=>authCalls};
}
const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
test("project cancellation requires a branch; continuing retains the name",()=>{
  const f=fixture();f.type("draft project");f.button("取消项目草稿").props.onClick();f.render();
  f.button("继续编辑").props.onClick();f.render();assert.equal(f.name(),"draft project");
  f.button("取消项目草稿").props.onClick();f.render();f.button("放弃项目草稿").props.onClick();f.render();assert.equal(f.name(),"");f.unmount();
});
test("project create locks controls; failure keeps the name and permits retry",async()=>{
  const f=fixture();f.type("failed project");f.submit();assert.equal(f.input().props.disabled,true);assert.equal(f.form().props["aria-busy"],true);
  f.requests[0].reject(new Error("isolated failure"));await settle();f.render();assert.equal(f.name(),"failed project");assert.equal(f.input().props.disabled,false);
  assert.match(f.nodes().find(n=>n.props?.role==="status").props.children,/创建结果尚未确认/);f.submit();assert.equal(f.requests.length,2);f.unmount();
});
test("an explicit server rejection preserves the name with a confirmed failure message",async()=>{
  const f=fixture();f.type("rejected project");f.submit();const cause=new Error("rejected");cause.status=400;f.requests[0].reject(cause);await settle();f.render();
  assert.equal(f.name(),"rejected project");assert.match(f.nodes().find(n=>n.props?.role==="status").props.children,/创建项目失败/);f.unmount();
});
test("late success reports its submitted name but does not update an unmounted plugin view",async()=>{
  const f=fixture();f.type("submitted");f.submit();f.unmount();f.requests[0].resolve({id:"created",name:"submitted"});await settle();
  assert.deepEqual(f.saved,["submitted"]);assert.equal(f.lateWrites.length,0);
});
test("guest project controls are disabled and guarded submissions request authentication",()=>{
  const f=fixture(false);assert.equal(f.input().props.disabled,true);f.submit();assert.equal(f.requests.length,0);assert.equal(f.authCalls(),1);f.unmount();
});
