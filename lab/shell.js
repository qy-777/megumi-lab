// One navigation surface across stories, the editor and the arena.
const nav = document.querySelector('.lab-nav')
const base = new URL('./', document.currentScript.src)
const surface = nav.dataset.surface
const entries=[['play','','试玩'],['create','preview/create/','创作'],['arena','preview/arena/','对战'],['sandbox','?view=sandbox','沙盒']]
const brand=document.createElement('a')
brand.href=base.href
brand.className='lab-brand'
brand.innerHTML='<svg width="29" height="28" viewBox="0 0 36 30" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linejoin="round"><path d="M3 23 10 6 22 24 32 5"/><circle cx="3" cy="23" r="2"/><circle cx="32" cy="5" r="2"/></svg>MEGUMI <b>Lab</b>'
nav.append(brand)
for(const [id,route,label] of entries){
 const root=surface==='root'&&['play','sandbox'].includes(id)
 const el=document.createElement(root?'button':'a')
 if(root)el.id=id==='play'?'home':'explore'
 else el.href=new URL(route,base).href
 el.dataset.view=id
 el.textContent=label
 nav.append(el)
}
const active=surface==='root'?null:surface==='create'&&new URLSearchParams(location.search).get('mode')==='play'?'play':surface
if(active)nav.querySelector('[data-view="'+active+'"]').setAttribute('aria-current','page')
