// Small, cancellable transitions. The archive owns navigation, focus and scroll.
window.archiveMotion = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 761px)');
  const ease = 'cubic-bezier(.19,.78,.24,1)';
  const playing = new WeakMap();
  function play(node, frames, options) {
    playing.get(node)?.cancel();
    if (reduced.matches || document.hidden || !node.animate) return;
    const effect = node.animate(frames, {easing:ease, ...options});
    playing.set(node, effect);
    effect.onfinish = () => { if (playing.get(node) === effect) playing.delete(node); };
  }
  function reveal(nodes, step=40) {
    Array.from(nodes).forEach((node, i) => play(node, [
      {opacity:0, transform:'translateY(9px)', },
      {opacity:1, transform:'translateY(0)', }
    ], {duration:310, delay:step*i, fill:'backwards'}));
  }
  // Only the changing digits roll. Keep the accessible value current throughout.
  function number(node, prefix, value, suffix, direction) {
    if (!node) return;
    const last = node.dataset.value;
    node.dataset.value = value;
    const slot = document.createElement('span');
    slot.className = 'roll-slot';
    slot.textContent = value;
    node.replaceChildren(prefix,slot,suffix);
    if (!direction || !last || last === value || reduced.matches) return;
    const face = document.createElement('span');
    face.textContent = value;
    slot.replaceChildren(face);
    const old = document.createElement('span');
    old.textContent = last;
    old.className = 'roll-old';
    old.setAttribute('aria-hidden','true');
    slot.append(old);
    play(old, [{transform:'translateY(0)'},{transform:'translateY('+(-direction*112)+'%)'}], {duration:240});
    play(face,[{transform:'translateY('+(direction*112)+'%)'}, {transform:'translateY('+(-direction*4)+'%)',offset:.78}, {transform:'translateY(0)'}],{duration:315});
    // Outgoing text is never part of the next value.
    const effect = playing.get(old);
    if (effect) effect.finished.then(()=>old.remove(),()=>old.remove());
    else old.remove();
  }

  function stack(card, secondary, cover) {
    const main = card.firstElementChild;
    main.classList.add('album-front');
    let built = false;
    function prepare() {
      if (built) return;
      built = true;
      secondary.forEach((work,i) => {
        const page = cover(work,false);
        page.classList.add('album-leaf',i ? 'right' : 'left');
        page.setAttribute('aria-hidden','true');
        card.insertBefore(page,main);
      });
      // Resolve the folded pose before the first hover, even on a warm cache.
      if (secondary.length) {
        card.classList.add('stack-folded');
        card.getBoundingClientRect();
        card.classList.remove('stack-folded');
      }
    }
    const onHover = () => { if (pointer.matches) prepare(); };
    card.addEventListener('focus',onHover);
    card.addEventListener('pointerenter',onHover);
    let frame=0;
    card.addEventListener('pointermove', e => {
      if (frame || e.buttons || reduced.matches || !pointer.matches || e.pointerType!=='mouse') return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        const rect=card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x=(e.clientX-rect.left)/rect.width-.5, y=(e.clientY-rect.top)/rect.height-.5;
        main.style.setProperty('--rx',(-y*5).toFixed(2)+'deg');
        main.style.setProperty('--ry',(x*5).toFixed(2)+'deg');
        main.style.setProperty('--shine',(x*100+50).toFixed(1)+'%');
        main.style.setProperty('--shift',(-x*9).toFixed(1)+'px');
      });
    }, {passive:true});
    card.addEventListener('pointerleave',()=>{cancelAnimationFrame(frame);frame=0;});
    return prepare;
  }

  function loading(image, youtube=false) {
    const container = image.parentElement;
    if (!container) return;
    container.classList.add('awaiting-image');
    function ready() {
      if (youtube && image.naturalWidth<200) return;
      container.classList.remove('awaiting-image');
      image.classList.add('archive-ready');
      image.removeEventListener('load',ready);
    }
    image.addEventListener('load',ready);
    function failed() {
      container.classList.remove('awaiting-image');
      image.removeEventListener('load', ready);
    }
    if (!youtube) image.addEventListener('error', failed, {once:true});
    if (image.complete && (image.getAttribute('src') || image.getAttribute('srcset'))) {
      if (image.naturalWidth) ready();
      else if (!youtube) failed();
    }
  }

  function arrows(root) {
    for (const link of root.querySelectorAll('.back-link,.action-link,.manage-works-link,.detail-next a,.youtube-link')) {
      if (link.querySelector('.link-arrow')) continue;
      const node = link.lastChild;
      if (!node || node.nodeType!==Node.TEXT_NODE) continue;
      const back = node.data.startsWith('←');
      if (!back && !node.data.endsWith('↗')) continue;
      const icon=document.createElement('span');
      icon.className='link-arrow '+(back?'backward':'forward');
      icon.setAttribute('aria-hidden','true');
      icon.textContent=back?'←':'↗';
      if (back) {node.data=node.data.slice(1);link.prepend(icon);}
      else {node.data=node.data.slice(0,-1);link.append(icon);}
    }
  }
  arrows(document);
  // Small, one-time section entrances on desktop. Touch keeps native scrolling.
  let sectionObserver;
  const introduced = new WeakSet();
  function watchSections(root) {
    sectionObserver?.disconnect();
    sectionObserver = null;
    if (!root || !pointer.matches || reduced.matches || typeof IntersectionObserver !== 'function') return;
    sectionObserver = new IntersectionObserver((entries,observer)=>{
      for (const {target,isIntersecting} of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (target.closest('[hidden]') || introduced.has(target)) continue;
        introduced.add(target);
        play(target,[{opacity:.80,translate:'0 7px'},{opacity:1,translate:'0 0'}],{duration:360});
      }
    },{threshold:.12});
    const selector=root.id==='index-page'?'.index-group>h2':'.detail-section>h2,.detail-next';
    for (const node of root.querySelectorAll(selector)) {
      if (!introduced.has(node)) sectionObserver.observe(node);
    }
  }
  function page(type,root) {
    arrows(root);
    if(type==='about') reveal(root.querySelectorAll('h1,.about-profile-name,.about-copy,.about-row'));
    if(type==='project') {
      reveal(root.querySelectorAll('.project-heading,.project-summary,.detail-copy .action-link,.detail-overview'));
      root.querySelectorAll('.description-photo-figure img').forEach(image=>loading(image));
    }
  }
  return {stack,number,reveal,loading,page,watchSections};
})();
