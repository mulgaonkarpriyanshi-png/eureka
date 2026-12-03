/* Attribution travels with selected photos through existing URL-only trip fields.
 * The fragment never reaches the image CDN; all API URL parameters stay intact.
 * Selection and signature verification happen in the protected server API.
 */
(function () {
  'use strict';
  var credits = new Map(), scheduled = false;
  function metadata(value) {
    try {
      var url = new URL(value, location.href);
      if (url.origin !== 'https://images.unsplash.com' || !url.hash.startsWith('#eureka-photo=')) return null;
      var payload = url.hash.slice(14).split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
      var bytes = Uint8Array.from(atob(payload), function(c){return c.charCodeAt(0);});
      var photo = JSON.parse(new TextDecoder().decode(bytes));
      if (!photo.selected || new URL(photo.authorUrl).origin !== 'https://unsplash.com') return null;
      return photo;
    } catch (_) { return null; }
  }
  function makeCredit(photo) {
    var badge = document.createElement('span');
    badge.className = 'eureka-stock-credit';
    badge.style.cssText = 'position:absolute;z-index:30;background:rgba(0,0,0,.75);color:white;padding:3px 6px;border-radius:4px;font:12px/1.4 sans-serif;max-width:calc(100vw - 16px);pointer-events:auto;';
    badge.appendChild(document.createTextNode('Photo by '));
    function link(text, href) {
      var a = document.createElement('a'); a.textContent = text; a.href = href;
      a.target = '_blank'; a.rel = 'noopener noreferrer'; a.style.cssText = 'color:white;text-decoration:underline;';
      badge.appendChild(a);
    }
    link(photo.author, photo.authorUrl);
    badge.appendChild(document.createTextNode(' on '));
    link('Unsplash', 'https://unsplash.com/?utm_source=eureka_trips&utm_medium=referral');
    document.body.appendChild(badge);
    return badge;
  }
  function update() {
    scheduled = false;
    var active = new Set();
    document.querySelectorAll('img,[style*="images.unsplash.com"]').forEach(function(node) {
      var value = node.tagName === 'IMG' ? node.getAttribute('src') : (node.style.backgroundImage.match(/url\(["']?(.+?)["']?\)/) || [])[1];
      var photo = metadata(value);
      if (!photo) return;
      active.add(node);
      var entry = credits.get(node);
      if (!entry || entry.value !== value) {
        if(entry)entry.badge.remove();
        entry = {value:value,badge:makeCredit(photo)}; credits.set(node,entry);
      }
      var rect = (node.closest('.eureka-image-frame')||node).getBoundingClientRect(), badge = entry.badge;
      var visible = rect.width >= 100 && rect.height >= 60 && getComputedStyle(node).visibility !== 'hidden' && node.getClientRects().length;
      badge.style.display = visible ? 'block' : 'none';
      if(visible){
        badge.style.maxWidth = Math.max(80,rect.width-16)+'px';
        badge.style.left = (rect.left+window.scrollX+6)+'px';
        badge.style.top = (rect.bottom+window.scrollY-badge.offsetHeight-6)+'px';
      }
    });
    credits.forEach(function(entry,node){if(!active.has(node)){entry.badge.remove();credits.delete(node);}});
  }
  function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(update);}}
  function start(){
    new MutationObserver(function(records){
      if(records.some(function(r){return !r.target.closest || !r.target.closest('.eureka-stock-credit');}))schedule();
    }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src','style','class']});
    window.addEventListener('resize',schedule);window.addEventListener('scroll',schedule,true);
    document.addEventListener('load',schedule,true);schedule();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();
