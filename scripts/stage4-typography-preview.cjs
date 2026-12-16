"use strict";
// Loopback-only typography fixture. Product settings can be exercised for the
// synthetic account; original accounts/DB never enter this environment.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),previewDir=path.join(root,'output/stage4/typography-20261005');
const port=18090,base=`http://127.0.0.1:${port}`,nativeFetch=global.fetch;
const buildDir=process.env.STZH_TYPOGRAPHY_BUILD_DIR||path.join(root,'output/stage4/typography-20261005/settings-build/out');
assert.ok(fs.existsSync(path.join(buildDir,'index.html')),'Frozen same-origin Web build missing');
const dataDir=fs.mkdtempSync(path.join(previewDir,'synthetic-data-')),generation=crypto.randomUUID();
Object.assign(process.env,{STZH_DATA_DIR:dataDir,STZH_OUT_DIR:buildDir,JWT_SECRET:crypto.randomBytes(32).toString('hex'),STZH_LLM_ENCRYPTION_KEY:crypto.randomBytes(32).toString('hex'),STZH_MEDIA_EXECUTOR_ENABLED:'0',STZH_CONTEXT_MODE:'shadow',STZH_WEATHER_ENABLED:'0',COZE_API_TOKEN:'',COZE_BOT_ID:''});
let blockedOutbound=0,ready=false;
global.fetch=async()=>{blockedOutbound++;throw Error('Typography fixture blocks external traffic');};
const express=require(path.join(root,'server/node_modules/express')),app=express();
const fixtureAccount={username:'typography_demo',password:'Typography-local-only-140!',generation};
app.get('/',(_req,res)=>res.sendFile(path.join(__dirname,'typography-preview/index.html')));
app.get('/__font-preview/workspace',(_req,res)=>{
  const html=fs.readFileSync(path.join(buildDir,'index.html'),'utf8').replace('</head>','<script defer src="/__font-preview/workspace.js"></script></head>');
  res.type('html').send(html);
});
app.get('/__font-preview/workspace.js',(_req,res)=>res.sendFile(path.join(__dirname,'typography-preview/workspace.js')));
app.get('/__font-preview/config.json',(_req,res)=>{res.set('Cache-Control','no-store');if(!ready)return res.status(503).json({ready:false});res.json(fixtureAccount)});
app.get('/__fixture/status',(_req,res)=>res.json({ready,synthetic:true,originalDatabase:false,realModelCalls:0,mediaCalls:0,blockedOutbound,formalPreferencesChanged:false}));
app.use((req,res,next)=>{
  if(req.method==='POST'&&(req.path==='/api/search'||/\/api\/(?:model\/chat|agent\/chat|agent\/run|agent-roles\/suggest)/.test(req.path)||/\/(?:discover-models|test|generate|execute|invoke|dispatch|start|turns)$/.test(req.path)||/\/api\/research\/.*\/(?:confirm|resume|retry|continue|actions)$/.test(req.path)||req.path.startsWith('/api/plugins/')||req.path.startsWith('/api/admin/plugins')))return res.status(503).json({error:{code:'TYPOGRAPHY_PREVIEW_ONLY',message:'隔离预览不运行模型、研究、搜索或插件执行；已有计划与记录仍可查看'}});
  next();
});
app.use(require(path.join(root,'server/app.js')));
app.locals.taskRuntimeState={enabled:false,runtime:null,reason:'CONFIG_DISABLED'};
async function request(route,body,token){const response=await nativeFetch(base+route,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});assert.ok(response.ok,`${route}: ${response.status}`);return response.json();}
const server=app.listen(port,'127.0.0.1',async()=>{try{
  require(path.join(root,'server/realtime.js')).attachRealtime(server);
  const auth=await request('/api/auth/register',{username:fixtureAccount.username,password:fixtureAccount.password,displayName:'字体对照 · 合成演示'}),token=auth.token,owner=auth.user.id;
  const provider=(await request('/api/model-providers',{name:'圆润文字对照 · English／中文长连接名称（未实连）',vendorId:'custom',protocol:'openai',baseUrl:'https://example.invalid/v1',model:'typography-demo',apiKey:'synthetic-typography-only',makeActive:false},token)).provider;
  const project=(await request('/api/creative-projects',{name:'城市漫游与柔和光影 · 长项目名称Typography Preview',description:'合成文字，不代表真实生成'},token)).project;
  const db=require(path.join(root,'server/db.js')),now=Math.floor(Date.now()/1000);
  require(path.join(root,'server/studio-session-scope.js')).initialize(db);
  const paragraphs='### 城市漫游创意笔记 · Typography 2026。\n\n我们希望用柔和的镜头语言记录日常：街角、橱窗、行人，以及傍晚逐渐亮起的灯。这里的文字应当圆润、清晰，段落之间有舒适的留白，不因标题和说明过紧而显得生硬。\n\n中文与English混排需要保持稳定的字面和节奏。数量1234567890、日期2026-10-05、引号“画面”、括号（说明）、破折号——和省略号……都应该清楚。较长的内容会自然换行，不能把按钮或输入区挤出工作台。\n\n这是一段预先编写的合成回答，没有调用模型或生成媒体。你可以比较小字、列表、链接与表格，再判断整体阅读体验。\n\n- 画面：优先描述主体、位置和光线。\n- 节奏：保留停顿，避免信息堆叠。\n- 来源：[示例参考链接](https://example.com/typography/long-reference-path)。\n\n| 镜头 | 内容 | 时长 |\n| --- | --- | --- |\n| 01 | 中文与English画面说明 | 8s |\n| 02 | 圆润笔画与段落对齐 | 12s |\n\n```javascript\nconst title = "中文注释与English";\nconsole.log(title);\n```\n\n最后一段：先确认排版和阅读体验，再进行真实创作。';
  db.transaction(()=>{
    const sessions=[['font-coze','Coze · 字体长问答与中英文标点对照','coze'],['opc_font_01','创作记录 · 第一条长标题／English Notes 2026','assistant'],['opc_font_02','创作记录 · 不同日期与中文说明对齐','assistant'],['opc_workflow_font','工作流 · 已有步骤结果排版对照','workflow']];
    for(const[id,title,mode]of sessions){db.prepare('INSERT INTO opc_sessions(id,user_id,title,created_at,updated_at,message_count) VALUES(?,?,?,?,?,2)').run(id,owner,title,now,now);db.prepare('INSERT INTO studio_session_modes(user_id,session_id,mode) VALUES(?,?,?)').run(owner,id,mode);}
    const add=(session,index,role,content)=>db.prepare('INSERT INTO opc_messages(id,session_id,role,content,metadata,timestamp) VALUES(?,?,?,?,?,?)').run(`${session}-${index}`,session,role,content,'{}',now+index);
    add('font-coze',0,'user','请整理一份城市漫游的创作笔记：中文与English、段落、列表、表格及代码一起比较。');add('font-coze',1,'agent',paragraphs);
    for(const id of ['opc_font_01','opc_font_02']){add(id,0,'user','这是一条已有创作记录，先看字体和排版。');add(id,1,'assistant',paragraphs);}
    const title='柔和光影 · 城市漫游与English长标题（静态品牌素材，非生成）';
    db.prepare('INSERT INTO tasks(id,user_id,kind,title,status,input,output,progress,stage,created_at,updated_at,completed_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run('font-gallery',owner,'video.generate',title,'completed',JSON.stringify({conversationId:'font-coze'}),JSON.stringify({imageUrls:[base+'/icons/icon-512.png'],text:'本机已有品牌图标，不是媒体生成成果'}),100,'字体对照记录',now,now,now);
  })();
  fs.writeFileSync(path.join(previewDir,'runtime.json'),JSON.stringify({base,sourceBuild:'font-settings-working-tree',buildDir,dataDir,originalDatabase:false,synthetic:true,pid:process.pid},null,2));
  ready=true;console.log(JSON.stringify({base,ready,synthetic:true,mediaExecutorEnabled:false,originalDatabase:false,formalPreferencesChanged:false}));
}catch(error){console.error(error);server.close();process.exitCode=1;}});
server.on('error',error=>{console.error(error.message);process.exitCode=1});
process.once('SIGTERM',()=>server.close());process.once('SIGINT',()=>server.close());
