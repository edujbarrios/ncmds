(() => {
  'use strict';
  const data = document.getElementById('knowledge-data');
  if (!data) return;
  let graph;
  try { graph = JSON.parse(data.textContent); } catch { return; }
  const $ = id => document.getElementById(id);
  const canvas = $('knowledge-canvas'), search = $('knowledge-search'), orphanOnly = $('knowledge-orphans');
  const status = $('knowledge-status'), detail = $('knowledge-detail');
  const links = new Map([...document.querySelectorAll('[data-knowledge-id]')].map(a => [a.dataset.knowledgeId, a.href]));
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
  const adjacency = new Map(graph.nodes.map(n => [n.id, new Set()]));
  for (const {source, target} of graph.edges) {
    adjacency.get(source)?.add(target); adjacency.get(target)?.add(source);
  }
  const ns = 'http://www.w3.org/2000/svg';
  function svg(tag, attributes = {}) {
    const element = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    return element;
  }
  const text = (tag, value) => { const el = document.createElement(tag); el.textContent = value; return el; };
  const docLink = n => { const a = text('a', n.title); a.href = links.get(n.id); return a; };
  const LIMIT = 60;
  let focused = null;
  function showDetails() {
    detail.replaceChildren();
    const node = nodes.get(focused);
    if (!node) { detail.append(text('p', 'Select a document to see its incoming and outgoing links.')); return; }
    const heading = text('h3', node.title);
    detail.append(heading, text('p', node.incoming + ' incoming · ' + node.outgoing + ' outgoing' + (node.orphan ? ' · orphan page' : '')));
    const open = docLink(node); open.textContent = 'Open document'; detail.append(open);
    const neighbors = [...adjacency.get(focused)].map(id => nodes.get(id)).filter(Boolean);
    if (neighbors.length) {
      detail.append(text('h4', 'Connected documents'));
      const list = document.createElement('ul');
      for (const neighbor of neighbors.slice(0, LIMIT)) { const li = document.createElement('li'); li.append(docLink(neighbor)); list.append(li); }
      detail.append(list);
    }
  }
  function draw(focusAfter) {
    const query = search.value.trim().toLowerCase();
    const eligible = graph.nodes.filter(n => (!orphanOnly.checked || n.orphan) && (!query || [n.title,n.id,...n.tags].join(' ').toLowerCase().includes(query)));
    let visible = eligible;
    if (focused && nodes.has(focused)) {
      visible = [nodes.get(focused), ...eligible.filter(n => n.id !== focused && adjacency.get(focused).has(n.id))];
    }
    const shown = visible.slice(0, LIMIT);
    status.textContent = shown.length + ' of ' + visible.length + ' matching documents' + (focused ? ' in selected neighborhood' : '') + (visible.length > LIMIT ? ' · refine the search to see more' : '');
    canvas.replaceChildren();
    if (!shown.length) { canvas.append(text('p', 'No matching documents.')); showDetails(); return; }
    const width = 900, height = 540;
    const plot = svg('svg', { viewBox: '0 0 '+width+' '+height, role: 'group', 'aria-label': 'Interactive document network' });
    const pos = new Map();
    const rows = Math.max(1, Math.ceil(shown.length / 8));
    shown.forEach((node, i) => {
      if (focused && i === 0) { pos.set(node.id, [width/2,height/2]); return; }
      const index = focused ? i-1 : i, total = shown.length - (focused ? 1 : 0);
      const ring = focused ? Math.floor(index / 16) : Math.floor(index / 12);
      const ringSize = focused ? 16 : 12;
      const count = Math.min(ringSize, total - ring*ringSize);
      const angle = 2*Math.PI*(index % ringSize)/Math.max(count,1) - Math.PI/2 + ring*.21;
      const fraction = Math.min(.95, (ring+1)/Math.max(1,Math.ceil(total/ringSize)));
      pos.set(node.id, [width/2+Math.cos(angle)*370*fraction,height/2+Math.sin(angle)*212*fraction]);
    });
    let edgeCount = 0;
    for (const {source,target} of graph.edges) {
      if (!pos.has(source) || !pos.has(target) || edgeCount >= 400) continue;
      const a = pos.get(source), b = pos.get(target);
      plot.append(svg('line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],class:'knowledge-edge'})); edgeCount++;
    }
    for (const node of shown) {
      const [x,y] = pos.get(node.id);
      const g = svg('g',{transform:'translate('+x+' '+y+')',tabindex:'0',role:'button','aria-label':node.title+', '+node.incoming+' incoming, '+node.outgoing+' outgoing','aria-pressed':String(focused===node.id),class:'knowledge-node'+(node.orphan?' orphan':'')+(focused===node.id?' selected':'')});
      const title = svg('title'); title.textContent = node.title; g.append(title);
      g.append(svg('circle',{r:Math.min(23,11+Math.sqrt(node.incoming+node.outgoing)*3)}));
      const label = svg('text',{y:33,'text-anchor':'middle'}); label.textContent = node.title.length > 25 ? node.title.slice(0,24)+'…' : node.title; g.append(label);
      const activate = () => { focused = focused === node.id ? null : node.id; draw(node.id); };
      g.addEventListener('click',activate); g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate();}});
      plot.append(g); if(focusAfter===node.id) requestAnimationFrame(()=>g.focus());
    }
    canvas.append(plot); showDetails();
  }
  search.addEventListener('input',()=>{focused=null;draw();});
  orphanOnly.addEventListener('change',()=>{focused=null;draw();});
  $('knowledge-reset').addEventListener('click',()=>{focused=null;search.value='';orphanOnly.checked=false;draw();});
  $('knowledge-controls').hidden=false; canvas.hidden=false; draw();
})();
