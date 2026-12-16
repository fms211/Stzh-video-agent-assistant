const test=require('node:test'),assert=require('node:assert/strict');
test('heading cleanup removes terminal Chinese/ASCII periods, retaining middle dots and internal version punctuation',async()=>{
 const {cleanHeadingText}=await import('../app/lib/heading-text.ts');
 for(const [before,after]of [['标题。','标题'],['小标题.','小标题'],['标题 · 说明。','标题 · 说明'],['Web 1.40','Web 1.40'],['Web 1.40.','Web 1.40'],['中间。仍保留。','中间。仍保留'],['标题？','标题？'],['网址 https://example.com/path.','网址 https://example.com/path.']])assert.equal(cleanHeadingText(before),after);
});
