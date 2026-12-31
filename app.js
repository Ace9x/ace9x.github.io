// Contact form: insert-only table (RLS: anon may insert, nobody can read via the public key).
const SB='https://czjwiudbasqwlwvezmaz.supabase.co', KEY='sb_publishable_I9N8lydmQ1h6NQD6JT-jDQ_PQkjsBAK';
const f=document.getElementById('lead'), s=document.getElementById('status');
document.querySelectorAll('[data-project]').forEach(a=>a.addEventListener('click',()=>{ f.project.value=a.dataset.project; }));

(function(){
  const nav=document.querySelector('.nav');
  const menuBtn=document.querySelector('.menu-btn');
  function setOpen(open){
    if(!nav||!menuBtn) return;
    nav.classList.toggle('open', open);
    menuBtn.setAttribute('aria-expanded', open?'true':'false');
    menuBtn.setAttribute('aria-label', open?'Close menu':'Open menu');
    if(!open) menuBtn.focus();
  }
  if(menuBtn&&nav){
    menuBtn.addEventListener('click',()=>setOpen(!nav.classList.contains('open')));
    nav.querySelectorAll('nav a').forEach(a=>a.addEventListener('click',()=>{
      nav.classList.remove('open');
      menuBtn.setAttribute('aria-expanded','false');
      menuBtn.setAttribute('aria-label','Open menu');
    }));
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&nav.classList.contains('open')) setOpen(false);
    });
    document.addEventListener('pointerdown',e=>{
      if(!nav.classList.contains('open')) return;
      if(nav.contains(e.target)) return;
      setOpen(false);
      requestAnimationFrame(()=>menuBtn.focus());
    });
  }

  const links=[...document.querySelectorAll('.nav nav a[href^="#"]')];
  const sections=links.map(a=>document.querySelector(a.getAttribute('href'))).filter(Boolean);
  function markCurrent(){
    const y=window.scrollY+160;
    let current=null;
    sections.forEach(sec=>{
      const top=sec.getBoundingClientRect().top+window.scrollY;
      if(top<=y) current=sec;
    });
    if(window.scrollY<40) current=null;
    links.forEach(a=>{
      const on=current&&a.getAttribute('href')==='#'+current.id;
      if(on) a.setAttribute('aria-current','true');
      else a.removeAttribute('aria-current');
    });
  }
  markCurrent();
  window.addEventListener('scroll',markCurrent,{passive:true});
})();

(function(){
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-split]').forEach(el=>{
    const walk=node=>{
      [...node.childNodes].forEach(child=>{
        if(child.nodeType===3){
          const frag=document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(part=>{
            if(!part) return;
            if(/^\s+$/.test(part)){ frag.appendChild(document.createTextNode(part)); return; }
            const span=document.createElement('span');
            span.className='w';
            span.textContent=part;
            frag.appendChild(span);
          });
          child.replaceWith(frag);
        }else if(child.nodeType===1){
          if(child.tagName==='EM'){
            const span=document.createElement('span');
            span.className='w';
            child.replaceWith(span);
            span.appendChild(child);
          }else walk(child);
        }
      });
    };
    walk(el);
    [...el.querySelectorAll('.w')].forEach((w,i)=>{ w.style.transitionDelay=(reduce?0:i*28)+'ms'; });
  });

  const nodes=[...document.querySelectorAll('.reveal, [data-split]')];
  const show=el=>{ if(el) el.classList.add('in'); };
  const showIn=root=>{
    if(!root) return;
    if(root.classList.contains('reveal')||root.hasAttribute('data-split')) show(root);
    root.querySelectorAll('.reveal, [data-split]').forEach(show);
  };
  document.querySelectorAll('a[href^="#"]').forEach(a=>a.addEventListener('click',()=>showIn(document.querySelector(a.getAttribute('href')))));
  if(reduce||!('IntersectionObserver' in window)){ nodes.forEach(show); return; }
  const io=new IntersectionObserver(entries=>{
    entries.forEach(e=>{ if(!e.isIntersecting) return; show(e.target); io.unobserve(e.target); });
  },{threshold:.12,rootMargin:'0px 0px -24px 0px'});
  nodes.forEach(n=>io.observe(n));
  if(location.hash) showIn(document.querySelector(location.hash));
  document.querySelectorAll('.hero [data-split], .hero .reveal').forEach(show);
})();

f.addEventListener('submit', async e=>{
  e.preventDefault();
  if(f.website.value) return; // bot trap
  if(!f.checkValidity()){ s.textContent='Please fill in your name, a valid email and a few details.'; return; }
  const body={name:f.name.value.trim(),email:f.email.value.trim(),project:f.project.value,message:f.message.value.trim()};
  s.textContent='Sending…';
  try{
    const r=await fetch(SB+'/rest/v1/portfolio_leads',{method:'POST',headers:{apikey:KEY,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(body)});
    if(!r.ok) throw new Error(r.status);
    f.reset(); s.textContent='Thanks, we got it and will reply by email.';
  }catch(err){ s.textContent='That didn\'t send. Please try again in a minute.'; }
});
