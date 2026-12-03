import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import imageLibraryHandler from '../api/admin-image-library.js';

const html=await readFile(new URL('../admin.html',import.meta.url),'utf8');
const block=(from,to)=>html.slice(html.indexOf(from),html.indexOf(to,html.indexOf(from)));
const gallery=block('function rememberWebsiteGalleryImage(', 'async function runGlobalImageFill(');
const batching=block('var CANVA_PUBLISH_BATCH=', 'function watchCanvaPreviewReady(');
const publish=block('async function canvaReviewPublish()', 'function setTripPreviewMode(');

test('gallery opens without probing photos and coalesces concurrent and repeated opens',async()=>{
 let requests=0,resolve;
 const ctx=vm.createContext({WEBSITE_GALLERY_CACHE:{items:null,expires:0,pending:null},imageLibraryRequest:()=>{requests++;return new Promise(r=>resolve=r);},Image:class{constructor(){throw Error('gallery must not download photos before rendering');}}});
 vm.runInContext(gallery,ctx);
 const first=ctx.websiteGalleryItems(),second=ctx.websiteGalleryItems();assert.equal(requests,1);
 resolve({items:[{url:'https://photos.example/one.jpg',thumb:'https://photos.example/one.jpg'}]});
 assert.equal((await first).length,1);await second;await ctx.websiteGalleryItems();assert.equal(requests,1);
 ctx.rememberWebsiteGalleryImage('https://photos.example/new.jpg','New photo');assert.equal((await ctx.websiteGalleryItems())[0].name,'New photo');
});

test('stale gallery stays available during a failed refresh and can refresh again',async()=>{
 let requests=0;
 const cached=[{url:'old'}],ctx=vm.createContext({WEBSITE_GALLERY_CACHE:{items:cached,expires:0,pending:null},imageLibraryRequest:async()=>{if(++requests===1)throw Error('offline');return {items:[{url:'new'}]};}});
 vm.runInContext(gallery,ctx);assert.equal(await ctx.websiteGalleryItems(),cached);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(ctx.WEBSITE_GALLERY_CACHE.pending,null);
 assert.equal((await ctx.websiteGalleryItems(true))[0].url,'new');assert.equal(requests,2);
});

test('publishing merges sections of one trip and omits unchanged fields and days',()=>{
 const ctx=vm.createContext({});vm.runInContext(batching,ctx);
 ctx.rememberCanvaRecords({trips:[{id:'trip',name:'Vietnam',image_url:'old'}],trip_itinerary:[{id:'day',title:'Arrival'}]});
 ctx.CANVA_PUBLISH_BATCH={updates:new Map(),settings:new Map(),errors:[]};
 ctx.queueCanvaPublishUpdate('trips','trip',{name:'Vietnam',image_url:'new'},'id');
 ctx.queueCanvaPublishUpdate('trips','trip',{fcta_image:'second'},'id');
 ctx.queueCanvaPublishUpdate('trip_itinerary','day',{title:'Arrival'},'id');
 assert.equal(ctx.CANVA_PUBLISH_BATCH.updates.size,1);
 assert.deepEqual(JSON.parse(JSON.stringify([...ctx.CANVA_PUBLISH_BATCH.updates.values()][0].data)),{image_url:'new',fcta_image:'second'});
});

test('publish flush bounds concurrent writes, batches typography, and records saved URLs',async()=>{
 let active=0,peak=0,updates=0,settingsCalls=0;
 const ctx=vm.createContext({CURRENT_ADMIN_SETTINGS:{},sbUpdate:async(table,id,data)=>{active++;peak=Math.max(peak,active);updates++;await new Promise(r=>setImmediate(r));active--;return [{id,...data,image_url:'https://saved/'+id}];},sbUpsert:async(table,rows)=>{settingsCalls++;assert.equal(rows.length,2);}});
 vm.runInContext(batching,ctx);
 const batch={updates:new Map(),settings:new Map([['a',{key:'a',value:'style'}],['b',{key:'b',value:'other'}]])};
 for(let i=0;i<9;i++)batch.updates.set(ctx.canvaRecordKey('trips',i),{table:'trips',id:i,idCol:'id',data:{image_url:'data:image/jpeg;base64,placeholder'}});
 await ctx.flushCanvaPublish(batch);assert.equal(peak,4);assert.equal(updates,9);assert.equal(settingsCalls,1);
 assert.equal(ctx.CANVA_SAVED_RECORDS.get(ctx.canvaRecordKey('trips',0)).image_url,'https://saved/0');
});

function publishContext(fail=false){
 const writes=[],statuses=[],messages=[];let cleared=false;
 const button={disabled:false,textContent:'Publish',isConnected:true},workspace={inert:false,isConnected:true};
 const names=['saveTripJoyPics','saveTripReelRoll','saveTripItinHeader','saveTripFinalCta','saveItineraryDay','saveTripReview','saveGroupTripGallery','saveGroupTripHighlights','saveGroupTripSocial','saveGroupTripInclusions','saveGroupTripAccom','saveGroupTripItinHeader','saveGtFinalCta','saveGtItineraryDay','saveGtDate'];
 const ctx=vm.createContext({CANVA_PUBLISHING:false,CANVA_CONTEXT:{kind:'private',tripId:'trip'},CANVA_PREVIEW_RELOAD_TIMER:null,CANVA_DRAFT_TIMER:null,CANVA_BASELINE:null,CANVA_FIELD_VALUES:{},CURRENT_ADMIN_SETTINGS:{},TP_EDITOR_SNAPSHOT:{},validateCanvaDraft:()=>[],saveCanvaVersion:()=>{},setCanvaStatus:s=>statuses.push(s),captureCanvaSnapshot:()=>({fields:{}}),clearTimeout:()=>{},localStorage:{removeItem:()=>cleared=true},canvaStorageKey:()=>'',console:{error:()=>{}},document:{getElementById:()=>({classList:{remove:()=>{}}}),querySelector:s=>s==='.canva-publish-btn'?button:workspace,querySelectorAll:()=>["saveTripJoyPics('trip')","saveTripFinalCta('trip')","saveItineraryDay('day')"].map(code=>({getAttribute:()=>code}))},sbUpdate:async(table,id,data)=>{writes.push({table,id,data});if(fail)throw Error('network failed');return [{id,...data}];},sbUpsert:async()=>[],toast:(msg)=>{if(!ctx.CANVA_PUBLISHING)messages.push(msg);}});
 names.forEach(name=>ctx[name]=async()=>{});
 vm.runInContext(batching+publish,ctx);
 ctx.rememberCanvaRecords({trips:[{id:'trip',name:'Vietnam'}],trip_itinerary:[{id:'day',title:'Arrival'}]});
 ctx.saveTripJoyPics=async id=>ctx.queueCanvaPublishUpdate('trips',id,{joy_pics:['one']},'id');
 ctx.saveTripFinalCta=async id=>ctx.queueCanvaPublishUpdate('trips',id,{fcta_image:'two'},'id');
 ctx.saveItineraryDay=async id=>ctx.queueCanvaPublishUpdate('trip_itinerary',id,{title:'Arrival'},'id');
 ctx.saveTrip=async id=>ctx.queueCanvaPublishUpdate('trips',id,{name:'Vietnam'},'id');
 return {ctx,writes,statuses,messages,button,workspace,cleared:()=>cleared};
}

test('one-click publish merges writes, keeps the editor open, and gives one final message',async()=>{
 const state=publishContext();await state.ctx.canvaReviewPublish();
 assert.equal(state.writes.length,1);assert.deepEqual(state.statuses,['Publishing…','Published']);
 assert.deepEqual(state.messages,['Published successfully']);assert.equal(state.cleared(),true);
 assert.equal(state.button.disabled,false);assert.equal(state.workspace.inert,false);assert.equal(state.ctx.CANVA_PUBLISHING,false);
 state.writes.length=0;await state.ctx.canvaReviewPublish();assert.equal(state.writes.length,0,'publishing again should not rewrite unchanged content');
});

test('a failed write keeps the draft and releases the publish button for retry',async()=>{
 const state=publishContext(true);await state.ctx.canvaReviewPublish();
 assert.equal(state.cleared(),false);assert.equal(state.statuses.at(-1),'Publish failed — draft kept');
 assert.equal(state.messages.some(s=>s==='Published successfully'),false);assert.match(state.messages[0],/network failed/);
 assert.equal(state.ctx.CANVA_PUBLISH_BATCH,null);assert.equal(state.button.disabled,false);assert.equal(state.workspace.inert,false);
});

test('website gallery API excludes videos and preserves known image dimensions',async()=>{
 const originalFetch=globalThis.fetch,previousKey=process.env.SUPABASE_ANON_KEY;process.env.SUPABASE_ANON_KEY='test';
 globalThis.fetch=async(url,options)=>{
   assert.match(String(url),/\/storage\/v1\/object\/list\/eureka-images$/);
   return Response.json(JSON.parse(options.body).prefix?[]:[{id:'photo',name:'portrait.jpg',metadata:{mimetype:'image/jpeg',width:600,height:1200}},{id:'video',name:'clip.mp4',metadata:{mimetype:'video/mp4'}},{id:'png',name:'legacy.png'}]);
 };
 try{
   let data;await imageLibraryHandler({method:'POST',body:{mode:'gallery_search'}},{status(){return this;},setHeader(){return this;},json(value){data=value;}});
   assert.equal(data.items.length,2);assert.equal(data.items[0].ratio,.5);assert.equal(data.items[1].name,'legacy.png');
 }finally{globalThis.fetch=originalFetch;if(previousKey===undefined)delete process.env.SUPABASE_ANON_KEY;else process.env.SUPABASE_ANON_KEY=previousKey;}
});
