(() => {
  'use strict';
  const {icon} = window.HADR;
  const commands = {'×':'times','→':'to','↦':'mapsto','ε':'varepsilon','Δ':'Delta','∞':'infty'};
  const cache = new Map();
  function math(expr,displayMode=false) {
    const key = (displayMode ? 'd' : 'i') + expr;
    if (cache.has(key)) return cache.get(key);
    const tex = expr.replace(/[×→↦εΔ∞]/g, letter => '\\'+commands[letter]+' ');
    const html = katex.renderToString(tex,{displayMode,throwOnError:true,trust:false,strict:'error'});
    cache.set(key, html);
    return html;
  }
  // Keep sentence punctuation with the preceding inline formula in narrow columns.
  const rich = str => str.replace(/\$([^$]+)\$([，。、？；！）]?)/g,(_,expr,end) =>
    end ? '<span class="math-end">'+math(expr)+end+'</span>' : math(expr));
  function spoken(str) {
    return str.replaceAll('$','').replaceAll('→',' 到 ').replaceAll('↦',' 映到 ')
      .replaceAll('×',' 乘 ').replaceAll('\\flat',' 降号').replaceAll('\\natural',' 还原号')
      .replaceAll('Δ','德尔塔').replaceAll('ε','艾普西隆');
  }
  const formula = expr => `<div class="formula">${math(expr,true)}</div>`;
  const series = (n,fn) => Array.from({length:n},(_,i) => fn(i)).join('');
  function chain(d, q, r) {
    const n = d.chain;
    const isTest = q && !q.options;
    const edges = q?.kind === 'edges';
    const parts = q?.kind === 'parts';
    const vertex = q?.kind === 'vertices';
    const picked = r?.pick || [];
    const control = (type,index,name,label) => {
      const isEdge = type === 'edge';
      const canPick = isTest && (isEdge ? (edges || parts) : (vertex || parts));
      const selected = canPick && picked.includes(index);
      const tag = canPick ? 'button' : 'span';
      const attrs = canPick ? `data-pick="${index}" aria-pressed="${selected}" aria-label="${name}" ${r.status !== 'ask' ? 'disabled' : ''}` : '';
      return `<${tag} class="${type} ${selected?'picked':''}" ${attrs}><span>${label}</span></${tag}>`;
    };
    const contents = series(n+1,i=>{
      const node = control('vertex',parts ? i*2 : i,'顶点 '+i,i);
      if (i === n) return node;
      const label = d.labels?.[i] || '';
      return node+control('edge',parts ? i*2+1 : i,`从 ${i} 到 ${i+1} 的边 ${label}`,label);
    });
    return `<div class="chain ${isTest?'selectable':''}" style="--n:${n}" role="group" aria-label="${n+1} 个点，${n} 条相邻边">${contents}</div>`;
  }
  function mapping(d) {
    const n = d.mapping.length-1, m = d.target;
    const w = 450, width = 326;
    const x = (i,last) => last === 0 ? 240 : 80 + width * (i/last);
    const lastY = d.letters ? 171 : 148;
    const row = (count,y,color) => `
      <text x="29" y="${y+6}" font-size="20" fill="${color}">[${count}]</text>
      <path d="M80,${y}h${width}" stroke="${color}" stroke-width="3"/>
      ${series(count+1,i=>`<circle cx="${x(i,count)}" cy="${y}" r="13.8" fill="white" stroke="${color}" stroke-width="3"/>
        <text x="${x(i,count)}" y="${y+6}" fill="${color}">${i}</text>`)}`;
    const wires = d.mapping.map((j,i)=>{
      const a = x(i,n), b=x(j,m);
      // When images coincide, order the arrowheads around the target in source order.
      // Shared control heights keep long arrows clear of the other vertices.
      const first = d.mapping.indexOf(j), last = d.mapping.lastIndexOf(j);
      const slope = first===last ? Math.max(-.55,Math.min(.55,(a-b)/130)) : .8*(i-(first+last)/2);
      const angle = Math.atan2(1,-slope)*180/Math.PI;
      const reach = 19/Math.hypot(1,slope);
      const tipX=b+slope*reach,tipY=114-reach;
      return `<path d="M${a} 43 C${a} 64 ${b+slope*36} 78 ${b+slope*20} 94 L${tipX} ${tipY}" stroke="#749ee8" fill="none" stroke-width="2.6" stroke-linecap="round"/>
        <path transform="translate(${tipX} ${tipY}) rotate(${angle})" d="M2 0 -8 -4.5 -6 0 -8 4.5Z" fill="#5485d3"/>`;
    }).join('');
    const highlight = d.band ? `<rect x="${x(d.band[0],m)-24}" y="91" width="${x(d.band[1],m)-x(d.band[0],m)+48}" height="46" rx="18" fill="#c2f4d8"/>` : '';
    const labels = d.letters ? d.letters.map((l,i)=>`<text x="${x(i+.5,m)}" y="153" font-family="KaTeX_Math,serif" font-size="24" font-style="italic" fill="${d.band&&(i<d.band[0]||i>=d.band[1])?'#798ba5':'#27639c'}">${l}</text>`).join('') : '';
    return `<svg class="mapping" viewBox="0 4 ${w} ${lastY-4}" role="img" aria-label="从 [${n}] 到 [${m}] 的映射，各点的像依次为 ${d.mapping.join('、')}。${d.letters ? '目标的字母为 '+d.letters.join('、')+'。' : ''}">
      <g text-anchor="middle" font-size="17" font-weight="800">${highlight}${wires}${row(n,32,'#3976dc')}${row(m,114,'#168779')}${labels}</g></svg>`;
  }
  function diagram(d,q=null,r=null) {
    if (!d) return '';
    if (d.lab) return window.HADR.experiment(d.lab);
    if (d.math) return formula(d.math);
    let inner;
    if (d.chain !== undefined) inner = chain(d,q,r);
    if (d.mapping) inner = mapping(d);
    if (d.path) inner = `<div class="arrow-path" aria-label="A 指向 B，B 指向待选顶点">${d.path.map(name=>`<span>${name}</span>`).join('<i></i>')}</div>`;
    if (d.square) inner = `<div class="square" role="img" aria-label="左边是活性映射，右边是惰性映射，虚线从左下角指向右上角。">
      <svg viewBox="0 0 300 140" width="300" aria-hidden="true">
        <path d="M88 23H212M88 117H212M76 34V106M224 34V106" stroke="#486482" stroke-width="2" fill="none"/>
        <path d="M205 19 212 23 205 27M205 113 212 117 205 121M72 99 76 106 80 99M220 99 224 106 228 99" fill="none" stroke="#486482" stroke-width="2"/>
        <path d="M88 110 212 30" fill="none" stroke-dasharray="5 4" stroke="#266bea" stroke-width="2.5"/>
        <path d="M203 30 212 30 208 39" fill="none" stroke="#266bea" stroke-width="2.5"/>
        <g fill="#486482"><circle cx="76" cy="23" r="6"/><circle cx="224" cy="23" r="6"/><circle cx="76" cy="117" r="6"/><circle cx="224" cy="117" r="6"/></g>
        <g font-size="15" fill="#415578" text-anchor="middle"><text x="37" y="76">活性</text><text x="263" y="76">惰性</text></g>
      </svg></div>`;
    return `<div class="diagram">${inner}</div>`;
  }
  function options(q,r) {
    const frozen = r.status !== 'ask'?'disabled':'';
    if (!q.options) return '';
    if (q.kind === 'order') {
      const slots = q.answer.map((_,i)=>{
        const id = r.pick[i];
        return id === undefined ? `<span class="slot blank" aria-hidden="true">${i+1}</span>` :
          `<button class="slot filled" data-pick="${id}" ${frozen} aria-label="${frozen?'':'取消选择 '}${spoken(q.options[id])}">${rich(q.options[id])}${frozen?'':icon('close',14)}</button>`;
      }).join('');
      return `<div class="assembly">
        <div class="places" aria-label="拼接结果" aria-live="polite">${slots}</div>
        <div class="tiles" role="group" aria-label="可选的词">${q.options.map((opt,i)=>`<button class="tile ${r.pick.includes(i)?'in-place':''}" data-pick="${i}" aria-label="${spoken(opt)}" ${frozen} ${r.pick.includes(i)?'disabled aria-hidden="true"':''}>${rich(opt)}</button>`).join('')}</div>
      </div>`;
    }
    const multi = q.kind === 'multiple';
    const compact = !multi && q.options.every(o=> o.length < 16);
    const grid = compact ? (q.options.length === 3 ? 'triple' : 'double') : '';
    return `<div class="options ${grid} ${multi?'multi':''}" role="group" aria-label="${multi?'多选':'单选'}">
      ${q.options.map((o,i)=>`<button type="button" class="choice ${r.pick.includes(i)?'picked':''}" aria-label="${multi ? '' : String.fromCharCode(65+i)+' '}${spoken(o)}" aria-pressed="${r.pick.includes(i)}" data-pick="${i}" ${frozen}>
        <span class="letter">${multi ? (r.pick.includes(i) ? icon('check',17) : '') : String.fromCharCode(65+i)}</span>
        <span>${rich(o)}</span>
      </button>`).join('')}</div>`;
  }
  Object.assign(window.HADR,{math,rich,formula,diagram,options});
})();

