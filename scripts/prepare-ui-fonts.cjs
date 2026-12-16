"use strict";
// Copy only verified, already downloaded fonts into the local build assets.
// Font binaries remain ignored; no download, secret or original DB is accessed.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),source=path.resolve(process.argv[2]||path.join(root,'output/stage4/typography-20261005'));
const destination=path.join(root,'public/fonts/typography');
const misans=JSON.parse(fs.readFileSync(path.join(source,'misans-manifest.json'),'utf8'));
const files=[
 {from:'fonts/resource-rounded-variable.woff2',to:'rounded.woff2',sha:'9a0b9f5a6dfa227c5b631ae40622fc95e4929ca505f8301a7426e245693dd4c8'},
 {from:misans.sourceRelativePath,to:'misans.ttf',sha:'0ddef90648998900175cfdca9a6f087a2544c182f130b0ad4f7e94a03a115e79'},
 {from:'fonts/LXGWWenKaiGBScreen.ttf',to:'wenkai.ttf',sha:'23ec023913e1851925eb94462c4b0ccd1d78bb89533745aaa8cc682ccd339dc0'},
];
fs.mkdirSync(destination,{recursive:true});
for(const file of files){const absolute=path.resolve(source,file.from);assert.ok(absolute.startsWith(source+path.sep));const bytes=fs.readFileSync(absolute);assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),file.sha,file.to);fs.writeFileSync(path.join(destination,file.to),bytes);}
for(const filename of ['Resource-Han-Rounded-LICENSE.md','MiSans-license.pdf','LXGW-WenKai-Screen-OFL.txt'])fs.copyFileSync(path.join(source,'licenses',filename),path.join(destination,filename));
console.log(JSON.stringify({fontsPrepared:3,privateAssets:true,sourceVerified:true}));
