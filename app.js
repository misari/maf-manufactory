'use strict';
const config = window.GALLERY_CONFIG;
const cards = window.GALLERY_CARDS.filter(card => Number.isInteger(card.episode) && card.episode <= config.maxPublishedEpisode);
const tagOrder = [...new Set(cards.flatMap(card => card.tags))];
const selected = new Set();
const album = document.querySelector('.album');
const albumPage = document.querySelector('#album-page');
const turningPaper = document.querySelector('#turning-paper');
const paperFront = document.querySelector('#paper-front');
const paperBack = document.querySelector('#paper-back');
const stationaryPaper = document.querySelector('#stationary-paper');
const grid = document.querySelector('#cards');
const dialog = document.querySelector('#detail');
const filters = document.querySelector('#filters');
const sortLinks = document.querySelectorAll('[data-sort-order]');
const pagination = document.querySelector('#album-pagination');
const previousPage = document.querySelector('#previous-page');
const nextPage = document.querySelector('#next-page');
const pageStatus = document.querySelector('#page-status');
const singleColumn = window.matchMedia('(max-width: 360px)');
const twoColumns = window.matchMedia('(max-width: 1000px)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let pageSize = cardsPerPage();
let page = 0;
let pageCount = 0;
let oldestFirst = false;
let pageTurn;
let swipeStart;
let suppressTapUntil = 0;
let lastHorizontalScroll = -Infinity;
let horizontalDistance = 0;
let wheelPageTurned = false;
let opener;
function el(tag, cls, value) { const e=document.createElement(tag); if(cls)e.className=cls; if(value!==undefined)e.textContent=value; return e; }
function safeUrl(value) { if(!value)return null; try { const u=new URL(value,location.href); return ['http:','https:'].includes(u.protocol)?u.href:null; } catch{return null;} }
function link(anchor,url) { const valid=safeUrl(url); if(valid){anchor.href=valid;anchor.removeAttribute('aria-disabled');anchor.removeAttribute('title');anchor.removeAttribute('role');}else{anchor.removeAttribute('href');anchor.setAttribute('aria-disabled','true');anchor.setAttribute('role','link');anchor.title='本編リンクは準備中です';} }
document.querySelectorAll('[data-work-link]').forEach(a=>link(a,config.workUrl));
document.querySelector('#sample-note').hidden=!config.sampleMode;
function filterUrl(tags) {
 const url = new URL(location.href);
 url.searchParams.delete('tag');
 for (const tag of tags) url.searchParams.append('tag', tag);
 return url;
}
function applyView(url) {
 if (url.href !== location.href) history.pushState(null, '', url);
 readView();
}
function readView() {
 const params = new URL(location.href).searchParams;
 const tags = params.getAll('tag');
 selected.clear();
 for (const tag of tags) if (tagOrder.includes(tag)) selected.add(tag);
 oldestFirst = params.get('order') === 'oldest';
 for (const anchor of sortLinks) {
  const sortsOldestFirst = anchor.dataset.sortOrder === 'oldest';
  const url = new URL(location.href);
  if (sortsOldestFirst) url.searchParams.set('order', 'oldest');
  else url.searchParams.delete('order');
  url.hash = 'collection';
  anchor.href = url.href;
  if (sortsOldestFirst === oldestFirst) anchor.setAttribute('aria-current', 'true');
  else anchor.removeAttribute('aria-current');
 }
 page = 0;
 render();
}
function plainClick(event) {
 return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

for (const anchor of sortLinks) {
 anchor.addEventListener('click', event => {
  if (!plainClick(event)) return;
  event.preventDefault();
  applyView(new URL(anchor.href));
 });
}
function tagList(tags, container) {
 container.replaceChildren(...tags.map(tag => {
  const anchor = el('a', 'tag', tag);
  const url = filterUrl([tag]);
  url.hash = 'collection';
  anchor.href = url.href;
  anchor.addEventListener('click', event => {
   if (!plainClick(event)) return;
   event.preventDefault();
   if (dialog.open) {
    opener = undefined;
    dialog.close();
   }
   applyView(url);
   filters.querySelector('[data-tag][aria-pressed="true"]').focus({preventScroll: true});
   document.querySelector('#collection').scrollIntoView();
  });
  return anchor;
 }));
}
function openCard(card,event) {
 opener=event.currentTarget;
 document.querySelector('#detail-title').textContent=card.title;
 const img=document.querySelector('#detail-image');img.src=card.image;img.alt=card.title+'のイラストカード';
 document.querySelector('#detail-description').textContent=card.description;
 tagList(card.tags,document.querySelector('#detail-tags'));
 document.querySelector('#detail-date').textContent=card.publishDate?card.publishDate.replaceAll('-','.')+' の記録':'';
 link(document.querySelector('#detail-story'),card.storyUrl);
 document.querySelector('#detail-link-note').textContent=(!safeUrl(card.storyUrl)||!safeUrl(config.workUrl))?'本編リンクは準備中です。':'';
 dialog.showModal();
}
function cardsPerPage() {
 if (singleColumn.matches) return 2;
 return twoColumns.matches ? 4 : 8;
}

function updatePageSize() {
 const nextSize = cardsPerPage();
 if (nextSize === pageSize) return;
 page = Math.floor(page * pageSize / nextSize);
 pageSize = nextSize;
 render();
}

function copyPage(face) {
 const copy = grid.cloneNode(true);
 copy.removeAttribute('id');
 copy.removeAttribute('tabindex');
 copy.classList.add('paper-copy');
 face.replaceChildren(copy);
}

function clearPageTurn() {
 pageTurn?.cancel();
 pageTurn = undefined;
 albumPage.style.removeProperty('min-height');
 delete albumPage.dataset.turn;
 for (const face of [paperFront, paperBack, stationaryPaper]) face.replaceChildren();
}

function turnPage(direction, moveFocus = false) {
 const next = page + direction;
 if (next < 0 || next >= pageCount || albumPage.dataset.turn) return;
 const animatePaper = !reducedMotion.matches;
 if (animatePaper) {
  albumPage.style.minHeight = `${albumPage.offsetHeight}px`;
  copyPage(paperFront);
  copyPage(stationaryPaper);
 }
 page = next;
 render({preserveTurn: animatePaper});
 if (moveFocus) grid.focus({preventScroll: true});
 grid.scrollIntoView({block: 'start', behavior: 'instant'});
 if (!animatePaper) {
  pageTurn = grid.animate([{opacity: 0.82}, {opacity: 1}], {duration: 140});
  return;
 }
 copyPage(paperBack);
 albumPage.dataset.turn = direction > 0 ? 'forward' : 'backward';
 pageTurn = turningPaper.animate(
  [
   {transform: 'rotateY(0deg)'},
   {transform: `rotateY(${direction * -180}deg)`},
  ],
  {duration: 620, easing: 'ease-in-out', fill: 'forwards'}
 );
 pageTurn.onfinish = clearPageTurn;
}

album.addEventListener('pointerdown', event => {
 suppressTapUntil = 0;
 swipeStart = undefined;
 if (!event.isPrimary || pageCount <= 1) return;
 if (event.pointerType === 'mouse') {
  if (event.button !== 0 || event.target.closest('a, button:not(.image-button), p, h3')) return;
 } else if (event.pointerType !== 'touch') {
  return;
 }
 swipeStart = {id: event.pointerId, x: event.clientX, y: event.clientY, pointerType: event.pointerType};
});

album.addEventListener('pointermove', event => {
 if (event.pointerId !== swipeStart?.id || event.pointerType !== 'mouse' || album.hasPointerCapture(event.pointerId)) return;
 const dx = Math.abs(event.clientX - swipeStart.x);
 const dy = Math.abs(event.clientY - swipeStart.y);
 if (dx >= 12 && dx > dy) album.setPointerCapture(event.pointerId);
});

album.addEventListener('dragstart', event => {
 if (swipeStart?.pointerType === 'mouse') event.preventDefault();
});

album.addEventListener('pointerup', event => {
 if (event.pointerId !== swipeStart?.id) return;
 const dx = event.clientX - swipeStart.x;
 const dy = event.clientY - swipeStart.y;
 swipeStart = undefined;
 if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
 suppressTapUntil = performance.now() + 450;
 turnPage(dx < 0 ? 1 : -1);
});

album.addEventListener('pointercancel', event => {
 if (event.pointerId === swipeStart?.id) swipeStart = undefined;
});

album.addEventListener('click', event => {
 if (event.detail === 0 || performance.now() >= suppressTapUntil) return;
 event.preventDefault();
 event.stopPropagation();
 suppressTapUntil = 0;
}, true);

album.addEventListener('wheel', event => {
 if (event.ctrlKey || pageCount <= 1 || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
 if (event.cancelable) event.preventDefault();

 // Trackpads keep emitting wheel events after the fingers leave the surface.
 const now = performance.now();
 if (now - lastHorizontalScroll > 180) {
  horizontalDistance = 0;
  wheelPageTurned = false;
 }
 lastHorizontalScroll = now;
 if (wheelPageTurned) return;

 const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? album.clientWidth : 1;
 horizontalDistance += event.deltaX * unit;
 if (Math.abs(horizontalDistance) < 48) return;
 wheelPageTurned = true;
 turnPage(horizontalDistance > 0 ? 1 : -1);
}, {passive: false});

function render({preserveTurn = false} = {}){
 if (!preserveTurn) clearPageTurn();
 const visible = cards.filter(card => [...selected].every(tag => card.tags.includes(tag)));
 visible.sort((a, b) => oldestFirst ? a.episode - b.episode : b.episode - a.episode);
 pageCount = Math.ceil(visible.length / pageSize);
 page = Math.min(page, Math.max(0, pageCount - 1));
 const start = page * pageSize;
 grid.replaceChildren(...visible.slice(start, start + pageSize).map(card=>{
  const article=el('article','card');
  const imageButton=el('button','image-button');imageButton.type='button';imageButton.setAttribute('aria-label',card.title+'を拡大して見る');
  const img=el('img');img.src=card.image;img.alt=card.title+'のイラストカード';img.loading='lazy';imageButton.append(img);
  for(let i=0;i<4;i++){const corner=el('span','corner');corner.setAttribute('aria-hidden','true');imageButton.append(corner);}
  imageButton.addEventListener('click',e=>openCard(card,e));
  const heading=el('h3');const title=el('button','title-button',card.title);title.type='button';title.addEventListener('click',e=>openCard(card,e));heading.append(title);
  const description=el('p','card-description',card.description);
  const tags=el('div','tags');tagList(card.tags,tags);
  const story=el('a','story-link','このお話を読む');link(story,card.storyUrl);
  const episode=el('p','episode-label','第'+card.episode+'話のカード');article.append(imageButton,episode,heading,description,tags,story);return article;
 }));
 document.querySelector('#count').textContent=visible.length+' / '+cards.length+' 枚';
 document.querySelector('#empty').hidden=visible.length>0;
 document.querySelector('#clear').hidden=selected.size===0;
 pagination.hidden = pageCount <= 1;
 album.toggleAttribute('data-pageable', !pagination.hidden);
 pageStatus.hidden = pagination.hidden;
 pageStatus.textContent = pageStatus.hidden ? '' : `${page + 1} / ${pageCount} ページ`;
 previousPage.disabled = page === 0;
 nextPage.disabled = page >= pageCount - 1;
 document.querySelectorAll('.filter').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tag?String(selected.has(b.dataset.tag)):String(selected.size===0)));
}
const all=el('button','filter','すべて');all.type='button';all.addEventListener('click',reset);filters.append(all);
for (const tag of tagOrder) {
 const button = el('button', 'filter', tag);
 button.type = 'button';
 button.dataset.tag = tag;
 button.addEventListener('click', () => {
  const tags = new Set(selected);
  if (!tags.delete(tag)) tags.add(tag);
  applyView(filterUrl(tags));
 });
 filters.append(button);
}
function reset(){applyView(filterUrl([]));}
document.querySelector('#clear').addEventListener('click',reset);
document.querySelector('#reset-empty').addEventListener('click',reset);
document.querySelector('#close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
dialog.addEventListener('close',()=>opener?.focus());
previousPage.addEventListener('click', event => turnPage(-1, event.detail === 0));
nextPage.addEventListener('click', event => turnPage(1, event.detail === 0));
singleColumn.addEventListener('change', updatePageSize);
twoColumns.addEventListener('change', updatePageSize);
window.addEventListener('popstate', readView);
readView();
