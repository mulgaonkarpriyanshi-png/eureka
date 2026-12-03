/* Fixed photo frames and portable crop settings. URL fragments never reach the CDN. */
(function(root){
  'use strict';
  var defaults={zoom:1,x:50,y:50};
  function clamp(n,min,max,fallback){n=Number(n);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;}
  function normalize(s){s=s||{};return {zoom:clamp(s.zoom,1,4,1),x:clamp(s.x,0,100,50),y:clamp(s.y,0,100,50)};}
  function cropData(value){try{return JSON.parse(new URLSearchParams(new URL(value,'https://www.eurekatrips.com/').hash.slice(1)).get('eureka-crop')||'{}');}catch(_){return {};}}
  function read(value,mode){var data=cropData(value);return normalize(data[mode]||(mode==='mobile'?data.desktop:null)||defaults);}
  function write(value,mode,style){
    if(!value)return value;
    var url=new URL(value,'https://www.eurekatrips.com/'),params=new URLSearchParams(url.hash.slice(1)),data=cropData(value),out={};
    ['desktop','mobile'].forEach(function(key){if(data[key])out[key]=normalize(data[key]);});
    out[mode]=normalize(style);params.set('eureka-crop',JSON.stringify(out));url.hash=params.toString();return url.href;
  }
  function copy(value,source){var data=cropData(source);['desktop','mobile'].forEach(function(mode){if(data[mode])value=write(value,mode,data[mode]);});return value;}
  function geometry(width,height,naturalWidth,naturalHeight,style){
    var scale=Math.max(width/(naturalWidth||width),height/(naturalHeight||height))*normalize(style).zoom;
    return {overflowX:Math.max(0,naturalWidth*scale-width),overflowY:Math.max(0,naturalHeight*scale-height)};
  }
  var api=root.EurekaImageFraming={normalize:normalize,read:read,write:write,copy:copy,geometry:geometry};
  if(typeof document==='undefined')return;
  function ensure(node){
    if(node.parentElement?.classList.contains('eureka-image-frame'))return node.parentElement;
    var parent=node.parentElement,css=getComputedStyle(node),frame=document.createElement('span');
    frame.className='eureka-image-frame';
    // Grid placement belongs to the frame, never to the intrinsic image dimensions.
    ['dp-tall','dp-a','dp-b'].forEach(function(name){if(node.classList.contains(name))frame.classList.add(name);});
    if(parent.classList.contains('day-photos'))frame.classList.add('eureka-day-frame');
    else if(parent.id==='sgTrack1'||parent.id==='sgTrack2'){
      frame.style.cssText='width:'+css.width+';height:'+css.height+';flex:0 0 '+css.width+';';
    } else {
      frame.style.width='100%';
      if(parent.matches('.trip-hero-img,.gt-photo,.gt-day-img'))frame.style.height='100%';
      else frame.style.height=css.height==='auto'?'280px':css.height;
    }
    frame.style.borderRadius=css.borderRadius;
    parent.insertBefore(frame,node);frame.appendChild(node);
    return frame;
  }
  function apply(node,style){
    if(!node||node.tagName!=='IMG')return;
    var frame=ensure(node),s=normalize(style);
    node.style.setProperty('object-fit','cover','important');
    node.style.setProperty('object-position',s.x+'% '+s.y+'%','important');
    node.style.setProperty('transform','scale('+s.zoom+')','important');
    node.style.setProperty('transform-origin',s.x+'% '+s.y+'%','important');
    node.style.setProperty('animation','none','important');
    frame.dataset.cropZoom=String(s.zoom);
    return frame;
  }
  api.ensure=ensure;api.apply=apply;
  var style=document.createElement('style');
  style.textContent='.eureka-image-frame{display:block;position:relative;overflow:clip;min-width:0;min-height:0;isolation:isolate;box-sizing:border-box}.eureka-image-frame>img{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;aspect-ratio:auto!important;display:block;transition:none!important}.day-photos{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));height:440px;min-height:0;align-self:start}.day-photos>.eureka-day-frame{width:100%;height:100%;border-radius:14px}@media(max-width:900px) and (min-width:769px){.day-photos{height:360px}}@media(max-width:768px){.day-photos{height:auto;grid-template-rows:auto;min-height:0}.day-photos>.eureka-day-frame{height:auto;aspect-ratio:1/1;grid-column:auto;grid-row:auto}.day-photos>.eureka-day-frame:nth-child(n+3){display:none}}';
  document.head.appendChild(style);
  var pending=false;
  function refresh(){
    pending=false;
    document.querySelectorAll('img').forEach(function(node){
      var url=node.getAttribute('src')||'';
      if(!url.includes('eureka-crop=')&&!node.closest('.day-photos'))return;
      // The editor owns its active drag; public pages read saved responsive crops.
      if(node.dataset.canvaImageBound)return;
      apply(node,read(url,innerWidth<=768?'mobile':'desktop'));
    });
  }
  function schedule(){if(!pending){pending=true;requestAnimationFrame(refresh);}}
  function start(){new MutationObserver(function(records){if(records.some(function(r){return r.type==='childList'||r.attributeName==='src';}))schedule();}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});window.addEventListener('resize',schedule);refresh();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})(globalThis);
