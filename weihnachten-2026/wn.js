(function(){
var f={st:'',tag:'',fam:false,sort:'zeit'};
var hb=document.querySelector('.wn-hero-bild');if(hb&&hb.dataset.pool){var pl=hb.dataset.pool.split(',');hb.src='bilder/wn-'+pl[Math.floor(Math.random()*pl.length)]+'-k.jpg'}
var liste=document.getElementById('wn-liste');if(!liste)return;
var zeilen=[].slice.call(liste.querySelectorAll('.wn-zeile'));
var tage=[].slice.call(liste.querySelectorAll('.wn-tag'));
var fotos=(liste.dataset.fotos||'').split(',').filter(Boolean);
/* B 26.12.: vergangene Gottesdienste ausblenden; am 26.12. nur 2. Weihnachtstag, ab 27.12. „zwischen den Jahren“ */
var heute='';try{heute=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date())}catch(x){var dd=new Date();heute=dd.getFullYear()+'-'+('0'+(dd.getMonth()+1)).slice(-2)+'-'+('0'+dd.getDate()).slice(-2)}
zeilen=zeilen.filter(function(r){if(r.dataset.d<heute){r.remove();return false}return true});
tage=tage.filter(function(t){if(t.dataset.tag<heute){t.remove();return false}return true});
[].forEach.call(document.querySelectorAll('[data-f-tag]'),function(b){var v=b.getAttribute('data-f-tag');if(v&&v.length===10&&v<heute)b.remove()});
var orte={},sts={},zsel=zeilen.filter(function(r){return heute!=='2026-12-26'||r.dataset.d==='2026-12-26'});zsel.forEach(function(r){var o=r.querySelector('.wn-ort');orte[(o?o.textContent:'').split('·')[0].trim()]=1;sts[r.dataset.st]=1});
var zz=document.querySelector('.wn-zahlen');if(zz)zz.innerHTML='<span>'+zsel.length+' Gottesdienste</span><span>'+Object.keys(orte).length+' Kirchen</span><span>'+Object.keys(sts).length+' Stadtteile</span>';
[].forEach.call(document.querySelectorAll('.wn-punkt'),function(g){var n=zsel.filter(function(r){return r.dataset.st===g.dataset.st}).length,tx=g.querySelector('text');if(tx)tx.textContent=n;g.style.display=n?'':'none'});
var h1=document.querySelector('.wn-hero h1'),hp=document.querySelector('.wn-hero p');
if(heute==='2026-12-26'){f.tag='2026-12-26';if(h1)h1.textContent='Gottesdienste am 2. Weihnachtstag';if(hp)hp.innerHTML='<span>Alle Gottesdienste am Samstag, 26.12. in Leverkusen.</span><span>Ab Sonntag, 27.12. findest du hier die Gottesdienste zwischen den Jahren.</span>'}
else if(heute>='2026-12-27'){if(h1)h1.textContent='Gottesdienste zwischen den Jahren';if(hp)hp.innerHTML='<span>Alle kommenden Gottesdienste in Leverkusen: Sonntag nach Weihnachten, Silvester, Neujahr und Anfang Januar.</span><span>Wähl deinen Stadtteil auf der Karte oder unten in der Liste.</span>'}

var leer=document.querySelector('.wn-leer'),anz=document.querySelector('.wn-anzahl');
var q=new URLSearchParams(location.search);if(q.get('stadtteil'))f.st=q.get('stadtteil');
function press(sel,attr,val){[].forEach.call(document.querySelectorAll(sel),function(b){b.setAttribute('aria-pressed',String(b.getAttribute(attr)===val))})}
function render(){
 var n=0,fi=0;
 [].forEach.call(liste.querySelectorAll('.wn-foto'),function(x){x.remove()});
 tage.forEach(function(t){
  var ol=t.querySelector('.wn-liste');
  var z=zeilen.filter(function(r){return r.dataset.d===t.dataset.tag});
  z.sort(f.sort==='st'?function(a,b){return a.dataset.st.localeCompare(b.dataset.st,'de')||a.dataset.t.localeCompare(b.dataset.t)}:function(a,b){return a.dataset.t.localeCompare(b.dataset.t)||a.dataset.st.localeCompare(b.dataset.st,'de')});
  [].forEach.call(ol.querySelectorAll('.wn-stgruppe'),function(h){h.remove()});
  var sicht=0,letzte='';
  z.forEach(function(r){
   var ok=(!f.st||r.dataset.st===f.st)&&(!f.tag||r.dataset.d===f.tag||(f.tag.length===7&&r.dataset.d.indexOf(f.tag)===0&&r.dataset.d.slice(8)!=='01'))&&(!f.fam||r.hasAttribute('data-fam'));
   r.hidden=!ok;
   if(ok&&f.sort==='st'&&!f.st&&r.dataset.st!==letzte){var h=document.createElement('li');h.className='wn-stgruppe';h.textContent=r.dataset.st;ol.appendChild(h);letzte=r.dataset.st}
   ol.appendChild(r);if(ok){sicht++;if(fotos.length&&sicht%7===0){var li=document.createElement('li');li.className='wn-foto';li.setAttribute('aria-hidden','true');var fg=document.createElement('figure');fg.className='wn-bild';var im=document.createElement('img');im.src='bilder/wn-'+fotos[fi%fotos.length]+'.jpg';im.alt='';im.loading='lazy';im.width=1200;im.height=720;var fc=document.createElement('figcaption');fc.textContent='Symbolbild';fg.appendChild(im);fg.appendChild(fc);li.appendChild(fg);ol.appendChild(li);fi++}}
  });
  t.hidden=!sicht;n+=sicht;
 });
 leer.hidden=n>0;anz.textContent=n+(n===1?' Gottesdienst':' Gottesdienste')+(f.st?' in '+f.st:'');
 press('[data-f-st]','data-f-st',f.st);press('[data-f-tag]','data-f-tag',f.tag);press('[data-sort]','data-sort',f.sort);
 document.querySelector('[data-f-fam]').setAttribute('aria-pressed',String(f.fam));
 [].forEach.call(document.querySelectorAll('.wn-flaeche[data-st],.wn-punkt'),function(e){e.classList.toggle('an',!!f.st&&e.dataset.st===f.st)});
 try{var u=new URL(location.href);if(f.st)u.searchParams.set('stadtteil',f.st);else u.searchParams.delete('stadtteil');history.replaceState(null,'',u)}catch(x){}
}
document.addEventListener('click',function(e){
 var b=e.target.closest('[data-f-st],[data-f-tag],[data-f-fam],[data-sort],.wn-flaeche[data-st],.wn-punkt');if(!b)return;
 if(b.hasAttribute('data-f-st'))f.st=b.getAttribute('data-f-st');
 else if(b.hasAttribute('data-f-tag'))f.tag=b.getAttribute('data-f-tag');
 else if(b.hasAttribute('data-f-fam'))f.fam=!f.fam;
 else if(b.hasAttribute('data-sort'))f.sort=b.getAttribute('data-sort');
 else{f.st=(f.st===b.dataset.st)?'':b.dataset.st;var l=document.querySelector('.wn-leiste');if(f.st&&l&&window.innerWidth<900)l.scrollIntoView({behavior:'smooth',block:'start'})}
 render();
});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches('.wn-flaeche[data-st]')){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}});
render();
})();