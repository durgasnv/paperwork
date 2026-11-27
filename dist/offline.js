// Registers the offline service worker and reflects connection state in [data-net-status].
if('serviceWorker' in navigator&&location.protocol!=='file:'){
 addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
}
function showNetwork(){
 const offline=!navigator.onLine;
 document.documentElement.classList.toggle('is-offline',offline);
 document.querySelectorAll('[data-net-status]').forEach(el=>{el.textContent=offline?'offline · still works':'ready';});
}
addEventListener('online',showNetwork);
addEventListener('offline',showNetwork);
showNetwork();
