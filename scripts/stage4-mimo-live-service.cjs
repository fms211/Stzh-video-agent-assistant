"use strict";
// Real original-account text service. UI-only port 18090 stays isolated.
const fs=require("node:fs"),path=require("node:path"),dns=require("node:dns/promises"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,".."),output=path.join(root,"output/stage4"),dotenv=require(path.join(root,"server/node_modules/dotenv"));
const runtimeArgs=process.argv.slice(2);
if(runtimeArgs.length){
 assert.equal(runtimeArgs.length,2,"Use --runtime-log <project log path>");
 assert.equal(runtimeArgs[0],"--runtime-log");
 const logPath=path.resolve(runtimeArgs[1]);
 assert.equal(path.dirname(logPath),path.join(output,"windows-runtime"));
 const log=fs.createWriteStream(logPath,{flags:"a"});
 global.console=new(require("node:console").Console)({stdout:log,stderr:log});
 process.on("uncaughtExceptionMonitor",error=>console.error(error.stack||error.message));
}
async function main(){
 const config=dotenv.parse(fs.readFileSync(path.join(root,"server/.env.local")));Object.assign(process.env,config);
 assert.ok(config.MIMO_API_KEY&&config.STZH_LLM_ENCRYPTION_KEY,"Existing private key and encryption material required");
 Object.assign(process.env,{STZH_DATA_DIR:path.join(root,"server"),STZH_MEDIA_EXECUTOR_ENABLED:"0",STZH_WEATHER_ENABLED:"0",STZH_CONTEXT_MODE:"shadow",COZE_API_TOKEN:"",COZE_BOT_ID:"",STZH_ALLOW_PRIVATE_MODEL_URLS:"0",SERPAPI_API_KEY:"",BAIDU_API_KEY:"",GITHUB_TOKEN:""});
 const manifest=JSON.parse(fs.readFileSync(path.join(output,"ui-acceptance-20261008/source-build-manifest.json")));process.env.STZH_OUT_DIR=manifest.buildDir;
 const addresses=await dns.lookup("api.xiaomimimo.com",{all:true});
 const nativeFetch=global.fetch,probe=await nativeFetch("https://api.xiaomimimo.com/v1/models",{headers:{"api-key":config.MIMO_API_KEY},redirect:"error",signal:AbortSignal.timeout(20000)});
 assert.equal(probe.status,200,"Official TLS model listing must succeed");const models=await probe.json();assert.ok(models.data.some(m=>m.id==="mimo-v2.6-pro"));
 process.env.STZH_TRUSTED_MODEL_GATEWAYS=JSON.stringify({"api.xiaomimimo.com":addresses.map(a=>a.address)});
 const network=require(path.join(root,"server/lib/local-model-preview.js")).createLocalModelPreviewFetch(nativeFetch,{model:"mimo-v2.6-pro"});
 let rag=null;
 const ragRecord=path.join(output,"rag-live-20261009/ready.json");
 if(fs.existsSync(ragRecord)){
  const record=JSON.parse(fs.readFileSync(ragRecord)),url=new URL(record.base);
  assert.equal(url.origin,"http://127.0.0.1:5000");
  const status=await(await nativeFetch(url.origin+"/__local/status",{signal:AbortSignal.timeout(3000)})).json();
  assert.equal(status.pid,record.pid,"RAG process identity must match the owned service");
  rag={base:url.origin,pid:record.pid,entries:status.entries,requests:0};process.env.STZH_RAG_URL=rag.base;
 }
 let publicSearchRequests=0,activeModelRequests=0;
 global.fetch=async(url,options={})=>{
  const target=new URL(url),method=String(options.method||"GET").toUpperCase();
  if(rag&&target.origin===rag.base&&((target.pathname==="/rag/health"&&method==="GET")||(["/rag/retrieve","/wiki/search"].includes(target.pathname)&&method==="POST"))){rag.requests++;return nativeFetch(url,{...options,redirect:"error"});}
  if(target.protocol==="https:"&&method==="GET"&&((target.hostname==="www.sogou.com"&&target.pathname==="/web")||(target.hostname==="www.bing.com"&&target.pathname==="/search")||(target.hostname==="api.github.com"&&target.pathname==="/search/repositories"))){publicSearchRequests++;return nativeFetch(url,options);}
  if(target.pathname==="/v1/chat/completions"&&method==="POST"){
   activeModelRequests++;try{return await network.fetch(url,options);}finally{activeModelRequests--;}
  }
  return network.fetch(url,options);
 };
 const express=require(path.join(root,"server/node_modules/express")),app=express();
 const {readLiveRagStatus}=require(path.join(root,"scripts/stage4-live-rag-status.cjs"));
 app.get("/__live-mimo/status",async(_req,res)=>res.json({pid:process.pid,dataDir:path.join(root,"server"),buildDir:manifest.buildDir,originalDatabase:true,model:"mimo-v2.6-pro",textOnly:true,...network.counts,rag:await readLiveRagStatus({rag,nativeFetch,root,readyFile:path.join(output,"rag-live-20261009/ready.json")}),publicSearchRequests,activeModelRequests}));
 const workspaceApp=require(path.join(root,"server/app.js"));app.use(workspaceApp);workspaceApp.locals.taskRuntimeState={enabled:false,runtime:null,reason:"CONFIG_DISABLED"};
 const server=app.listen(8080,"127.0.0.1",()=>{fs.writeFileSync(path.join(output,"mimo-live-runtime-20261009.json"),JSON.stringify({base:"http://127.0.0.1:8080",pid:process.pid,dataDir:path.join(root,"server"),originalDatabase:true,model:"mimo-v2.6-pro",textOnly:true,buildDir:manifest.buildDir,verifiedOfficialGateway:addresses.map(a=>a.address)},null,2));console.log(JSON.stringify({ready:true,base:"http://127.0.0.1:8080",model:"mimo-v2.6-pro",textOnly:true,originalDatabase:true}));});
 require(path.join(root,"server/realtime.js")).attachRealtime(server);
 server.on("error",e=>{console.error(e.code||"SERVER_START_FAILED");process.exitCode=1;});
}
main().catch(e=>{console.error(String(e.message).replace(/sk-[\w-]+/g,"[redacted]"));process.exitCode=1;});
