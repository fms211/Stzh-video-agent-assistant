const test=require('node:test'),assert=require('node:assert/strict');
const load=()=>import('../app/lib/typography-settings.ts');
test('six distinct font families and safe defaults do not silently select a trial font',async()=>{
 const api=await load();assert.equal(api.FONT_CATALOG.length,6);assert.equal(new Set(api.FONT_CATALOG.map(f=>f.id)).size,6);
 assert.deepEqual(api.normalizeTypography({heading:{id:'unknown'},ui:{id:'local',name:'bad\nname'},prose:{id:'wenkai'}}),{heading:{id:'default'},ui:{id:'default'},prose:{id:'wenkai'}});
});
test('font save and reload stay in one owner and never touch another preference record',async()=>{
 const api=await load(),values=new Map([['tszh:v2:user:2:preferences','keep'],['history','unchanged']]);
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 api.writeTypography(storage,'user:1',api.TYPOGRAPHY_PRESETS.mixed);
 assert.equal(api.readTypography(storage,'user:1').prose.id,'wenkai');assert.equal(api.readTypography(storage,'user:2').prose.id,'default');
 assert.equal(values.get('history'),'unchanged');assert.equal(values.get('tszh:v2:user:2:preferences'),'keep');
});
test('an incomplete local choice can be edited but cannot be saved as a working font',async()=>{
 const api=await load(),settings=api.normalizeTypography({prose:{id:'local'}});
 assert.equal(settings.prose.id,'local');assert.throws(()=>api.writeTypography({setItem(){assert.fail('must not write')}},'guest',settings),/选择/);
});
test('storage failure retains existing saved font state',async()=>{
 const api=await load();assert.throws(()=>api.writeTypography({setItem(){throw Error('quota')}},'user:1',api.TYPOGRAPHY_PRESETS.mixed),/quota/);
 assert.equal(api.readTypography({getItem(){throw Error('offline')}},'user:1').ui.id,'default');
});
test('local-font enumeration is explicit, deduplicates families and rejects unsupported contexts without invoking the API',async()=>{
 const api=await load();let calls=0;const windowObject={isSecureContext:true,queryLocalFonts:async()=>{calls++;return[{family:'微软雅黑',fullName:'regular',postscriptName:'normal',style:'regular'},{family:'微软雅黑',fullName:'bold',postscriptName:'bold',style:'bold'},{family:'楷体',fullName:'regular',postscriptName:'kai',style:'regular'}]}};
 assert.equal(calls,0);assert.deepEqual(new Set(await api.enumerateLocalFontFamilies(windowObject)),new Set(['微软雅黑','楷体']));assert.equal(calls,1);
 await assert.rejects(api.enumerateLocalFontFamilies({...windowObject,isSecureContext:false}),/不支持/);assert.equal(calls,1);
});
test('denied local-font permission is propagated, not replaced by a fabricated font list',async()=>{
 const api=await load(),error=new DOMException('denied','NotAllowedError');await assert.rejects(api.enumerateLocalFontFamilies({isSecureContext:true,queryLocalFonts:async()=>{throw error}}),error);
});
test('browsers returning an empty list for a denied request still report denial',async()=>{
 const api=await load();await assert.rejects(api.enumerateLocalFontFamilies({isSecureContext:true,queryLocalFonts:async()=>[],navigator:{permissions:{query:async()=>({state:'denied'})}}}),{name:'NotAllowedError'});
});
