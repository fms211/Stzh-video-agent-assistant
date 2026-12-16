"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),ts=require("typescript");

// Run the actual center callbacks with controlled promises, not a reimplementation
// of its request ordering. The harness does not render browser DOM or CSS.
function fixture(){
  const slots=[],effects=[],timers=new Map(),reads=[],lateWrites=[],dirtyReports=[];const onUnsavedChange=value=>dirtyReports.push(value);let cursor=0,timer=0,mounted=true,tree,handle;
  const same=(a,b)=>a&&b&&a.length===b.length&&a.every((value,index)=>Object.is(value,b[index]));
  const hooks={useId:()=>"center-fixture",useImperativeHandle(_ref,create){handle=create();},
    useState(initial){const index=cursor++,slot=slots[index]||={kind:"state",value:typeof initial==="function"?initial():initial};return[slot.value,next=>{slot.value=typeof next==="function"?next(slot.value):next;if(!mounted)lateWrites.push(index);}];},
    useRef(initial){return(slots[cursor++]||={kind:"ref",value:{current:initial}}).value;},
    useCallback(fn,deps){const index=cursor++,old=slots[index];if(old&&same(old.deps,deps))return old.value;slots[index]={kind:"callback",deps,value:fn};return fn;},
    useEffect(fn,deps){const index=cursor++,old=slots[index];if(old&&same(old.deps,deps))return;const slot={kind:"effect",deps};slots[index]=slot;effects.push(()=>{old?.cleanup?.();slot.cleanup=fn();});},
  };
  hooks.useLayoutEffect=hooks.useEffect;
  const jsx=(type,props)=>({type,props}),api=(route,options={})=>new Promise((resolve,reject)=>reads.push({route,...options,resolve,reject}));
  const presets={emptyProvider:{name:"",protocol:"openai",baseUrl:"",model:"",apiKey:"",makeActive:false,vendorId:"custom",websiteUrl:"",thinkingMode:"default",contextWindowTokens:"",maxOutputTokens:"2000",safetyMarginTokens:"1024",outputTokenParameter:"max_tokens"},PROVIDER_PRESETS:[]};
  const compiled=ts.transpileModule(fs.readFileSync(require.resolve("../app/components/ModelRoleCenter.tsx"),"utf8"),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const moduleObject={exports:{}};
  vm.runInNewContext(compiled,{exports:moduleObject.exports,AbortController,DOMException,URLSearchParams,queueMicrotask,Error,requestAnimationFrame(fn){const id=++timer;timers.set(id,fn);return id;},
    window:{location:{search:"",pathname:"/"},history:{replaceState(){}},setTimeout(fn){const id=++timer;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);}},
    require:name=>name==="@/app/hooks/useCompositionGuard"?require("./helpers/composition-hook.cjs")(hooks):name==="react"?hooks:name==="react/jsx-runtime"?{jsx,jsxs:jsx,Fragment:"fragment"}:name.endsWith("creative-agent-api")?{creativeApi:api,captureCreativeApi:()=>api}:name.endsWith("provider-presets")?presets:new Proxy({},{get:(_target,key)=>key==="ModelProviderForm"?"model-form":()=>null}),
  });
  function render(){cursor=0;tree=moduleObject.exports.default({accessMode:"authenticated",onAuthRequired(){},pluginCenterAdapter:null,onUnsavedChange});effects.splice(0).forEach(fn=>fn());return tree;}
  function nodes(node=tree){if(!node||typeof node!=="object")return[];if(Array.isArray(node))return node.flatMap(child=>nodes(child??null));const children=node.props?.children;return[node,...(Array.isArray(children)?children:[children]).flatMap(child=>nodes(child??null))];}
  function flushTimers(){const scheduled=[...timers.values()];timers.clear();for(const fn of scheduled)fn();}
  function refresh(){nodes().find(node=>node.props?.["aria-label"]==="刷新模型与角色中心").props.onClick();}
  function completeRead(start,name){for(const read of reads.slice(start,start+3)){if(read.route==="/api/model-providers")read.resolve({providers:[{id:name,name,model:name,protocol:"openai",isActive:true,verifiedAt:1,hasSecret:false}]});else if(read.route==="/api/agent-roles")read.resolve({roles:[]});else read.resolve({plugins:[]});}}
  function unmount(){mounted=false;for(const slot of slots)if(slot?.kind==="effect")slot.cleanup?.();}
  render();return{render,nodes,flushTimers,refresh,completeRead,reads,lateWrites,dirtyReports,unmount,handle:()=>handle,state:()=>slots.filter(slot=>slot?.kind==="state").map(slot=>slot.value)};
}
const settle=async()=>{for(let index=0;index<6;index++)await Promise.resolve();};
const centerTab=(f,tab)=>{f.nodes().find(n=>typeof n.props?.setMainTab==="function").props.setMainTab(tab);f.render();};
const roleNameInput=f=>f.nodes().find(n=>n.type==="input"&&n.props?.["data-unsaved-navigation-focus"]);
const discardLocal=f=>{f.nodes().find(n=>n.type==="button"&&n.props.children==="放弃调整并继续").props.onClick();f.render();};

const projectDraft=f=>f.nodes().find(n=>n.props?.projectDraft)?.props.projectDraft;
test("project draft survives model tabs and late project save cannot clear a newer name",()=>{
  const f=fixture();centerTab(f,"plugins");assert.ok(projectDraft(f));projectDraft(f).onChange("project A");f.render();
  assert.equal(f.dirtyReports.at(-1),true);centerTab(f,"models");centerTab(f,"plugins");assert.equal(projectDraft(f).name,"project A");
  projectDraft(f).onChange("project B");f.render();projectDraft(f).onSaved("project A");f.render();
  assert.equal(projectDraft(f).name,"project B");assert.equal(f.dirtyReports.at(-1),true);f.unmount();
});
test("saving a project preserves a hidden provider draft and resume opens its editor",()=>{
  const f=fixture();centerTab(f,"plugins");assert.ok(projectDraft(f));projectDraft(f).onChange("saved project");f.render();
  const saved=projectDraft(f).onSaved;centerTab(f,"models");const form=f.nodes().find(n=>n.type==="model-form");form.props.onChange({...form.props.value,name:"hidden provider"});f.render();
  centerTab(f,"roles");saved("saved project");f.render();assert.equal(f.dirtyReports.at(-1),true);
  assert.ok(f.handle());assert.equal(f.handle().resumeUnsavedEditing(),true);f.render();assert.equal(f.nodes().find(n=>n.type==="model-form").props.value.name,"hidden provider");f.unmount();
});
test("resume switches from a clean model tab to a hidden project draft",()=>{
  const f=fixture();centerTab(f,"plugins");assert.ok(projectDraft(f));projectDraft(f).onChange("resume project");f.render();centerTab(f,"models");
  assert.equal(f.handle().resumeUnsavedEditing(),true);f.render();assert.equal(projectDraft(f).name,"resume project");f.unmount();
});

test("role draft reports unsaved state and keeps its text when cancellation is dismissed",()=>{
  const f=fixture();centerTab(f,"roles");roleNameInput(f).props.onChange({target:{value:"unsaved role"}});f.render();
  assert.equal(f.dirtyReports.at(-1),true);
  f.nodes().find(n=>n.type==="button"&&n.props.children==="取消角色草稿").props.onClick();f.render();
  f.nodes().find(n=>n.type==="button"&&n.props.children==="继续编辑").props.onClick();f.render();
  assert.equal(roleNameInput(f).props.value,"unsaved role");f.unmount();
});

test("discarding a role draft cannot clear a hidden provider draft",()=>{
  const f=fixture();const form=f.nodes().find(n=>n.type==="model-form");form.props.onChange({...form.props.value,name:"provider draft"});f.render();
  centerTab(f,"roles");roleNameInput(f).props.onChange({target:{value:"role draft"}});f.render();
  f.nodes().find(n=>n.type==="button"&&n.props.children==="取消角色草稿").props.onClick();f.render();discardLocal(f);
  assert.equal(f.dirtyReports.at(-1),true);centerTab(f,"models");assert.equal(f.nodes().find(n=>n.type==="model-form").props.value.name,"provider draft");f.unmount();
});

test("discarding a provider draft cannot clear a hidden role draft",()=>{
  const f=fixture();centerTab(f,"roles");roleNameInput(f).props.onChange({target:{value:"role remains"}});f.render();centerTab(f,"models");
  const form=f.nodes().find(n=>n.type==="model-form");form.props.onChange({...form.props.value,name:"provider draft"});f.render();
  f.nodes().find(n=>n.type==="model-form").props.onCancel();f.render();discardLocal(f);
  assert.equal(f.dirtyReports.at(-1),true);centerTab(f,"roles");assert.equal(roleNameInput(f).props.value,"role remains");f.unmount();
});

test("role generation description is an unsaved input even before generation",()=>{
  const f=fixture();centerTab(f,"roles");f.nodes().find(n=>n.props?.["aria-label"]==="角色生成说明").props.onChange({target:{value:"draft description"}});f.render();
  assert.equal(f.dirtyReports.at(-1),true);f.unmount();
});

test("provider input reports a real draft; continuing cancellation keeps its value",()=>{
  const f=fixture();let form=f.nodes().find(node=>node.type==="model-form");
  form.props.onChange({...form.props.value,name:"unsaved local connection"});f.render();
  assert.equal(f.dirtyReports.at(-1),true);form=f.nodes().find(node=>node.type==="model-form");
  form.props.onCancel();f.render();
  f.nodes().find(node=>node.type==="button"&&node.props.children==="继续编辑").props.onClick();f.render();
  assert.equal(f.nodes().find(node=>node.type==="model-form").props.value.name,"unsaved local connection");f.unmount();
});

test("explicit provider draft discard restores the baseline and clears dirty state",()=>{
  const f=fixture();let form=f.nodes().find(node=>node.type==="model-form");
  form.props.onChange({...form.props.value,name:"discard local connection"});f.render();
  form=f.nodes().find(node=>node.type==="model-form");form.props.onCancel();f.render();
  f.nodes().find(node=>node.type==="button"&&node.props.children==="放弃调整并继续").props.onClick();f.render();
  assert.equal(f.nodes().find(node=>node.type==="model-form").props.value.name,"");
  assert.equal(f.dirtyReports.at(-1),false);f.unmount();
});

test("confirmed provider save clears its draft without repeating the write",async()=>{
  const f=fixture();let form=f.nodes().find(node=>node.type==="model-form");
  form.props.onChange({...form.props.value,name:"saved local connection",model:"test-model",apiKey:"synthetic-only"});f.render();
  form=f.nodes().find(node=>node.type==="model-form");form.props.onSubmit({preventDefault(){}});
  f.reads[0].resolve({provider:{id:"saved"}});await settle();f.completeRead(1,"saved");await settle();f.render();
  assert.equal(f.dirtyReports.at(-1),false);assert.equal(f.reads.filter(read=>read.method==="POST").length,1);f.unmount();
});

test("a delayed earlier refresh cannot replace the latest verified model list",async()=>{
  const f=fixture();f.flushTimers();assert.equal(f.reads.length,3);f.refresh();assert.equal(f.reads.length,6);
  f.completeRead(3,"current-verified");await settle();f.render();
  assert.equal(f.state()[1][0].id,"current-verified");
  f.completeRead(0,"stale-unverified");await settle();f.render();
  assert.equal(f.state()[1][0].id,"current-verified");f.unmount();
});

test("an obsolete refresh error cannot replace a successful newer result",async()=>{
  const f=fixture();f.flushTimers();f.refresh();f.completeRead(3,"latest");await settle();
  f.reads[0].reject(new Error("stale request failure"));await settle();f.render();
  assert.equal(f.state()[11],"");f.unmount();
});

test("leaving before startup makes no request; leaving during refresh discards late results",async()=>{
  const first=fixture();first.unmount();first.flushTimers();assert.equal(first.reads.length,0);
  const f=fixture();f.flushTimers();f.unmount();f.completeRead(0,"late");await settle();assert.deepEqual(f.lateWrites,[]);
});

test("a finished save after unmount neither resets drafts nor starts new reads",async()=>{
  const f=fixture(),form=f.nodes().find(node=>node.type==="model-form");
  form.props.onSubmit({preventDefault(){}});assert.equal(f.reads.length,1);assert.equal(f.reads[0].method,"POST");
  f.unmount();f.reads[0].resolve({provider:{id:"saved"}});await settle();
  assert.equal(f.reads.length,1);assert.deepEqual(f.lateWrites,[]);
});

test("two submits in one render start only one write",async()=>{
  const f=fixture(),form=f.nodes().find(node=>node.type==="model-form");
  form.props.onSubmit({preventDefault(){}});form.props.onSubmit({preventDefault(){}});
  assert.equal(f.reads.length,1);f.unmount();assert.equal(f.reads[0].signal.aborted,true);
  f.reads[0].resolve({provider:{id:"saved"}});await settle();assert.deepEqual(f.lateWrites,[]);
});

test("an uncertain committed write is followed by a read, never a repeated mutation",async()=>{
  const f=fixture(),form=f.nodes().find(node=>node.type==="model-form");form.props.onSubmit({preventDefault(){}});
  f.reads[0].reject(Object.assign(new Error("回复失败"),{status:500}));await settle();
  assert.equal(f.reads.length,4);assert.equal(f.reads.filter(read=>read.method==="POST").length,1);
  f.completeRead(1,"already-saved");await settle();f.render();
  assert.equal(f.state()[1][0].id,"already-saved");assert.match(f.state()[11],/已重新读取当前列表/);
  assert.equal(f.state()[12],false);f.unmount();
});

test("a known input rejection leaves drafts available and performs no extra request",async()=>{
  const f=fixture(),form=f.nodes().find(node=>node.type==="model-form");form.props.onSubmit({preventDefault(){}});
  f.reads[0].reject(Object.assign(new Error("模型地址无效"),{status:400}));await settle();f.render();
  assert.equal(f.reads.length,1);assert.equal(f.state()[11],"模型地址无效");assert.equal(f.state()[12],false);f.unmount();
});
