// The handbook experiments have no effect on course progress.
(() => {
  'use strict';
  const {math,rich,diagram} = window.HADR;
  const examples = {
    simplex:{images:[0,1,3], max:3},
    maps:{images:[0,2,4], max:4},
    factor:{images:[1,1,4], max:5}
  };
  function decompose(images,m) {
    const [a,b,c]=images;
    const word='abcde'.slice(0,m);
    return {
      active:a===0 && c===m,
      inert:b===a+1 && c===b+1,
      first:images.map(x=>x-a),
      size:c-a,
      shift:a,
      words:[word.slice(a,b)||'ε',word.slice(b,c)||'ε']
    };
  }
  function mapLab(topic,values=examples[topic].images) {
    const m=examples[topic].max, [a,b,c]=values;
    const d=decompose(values,m);
    const letters=Array.from('abcde').slice(0,m);
    const selected=letters.slice(a,c);
    const output=`$${d.words[0]}$ 和 $${d.words[1]}$`;
    const restriction=selected.length
      ? `沿惰性映射取限制时，我们选出字母 $${selected.join(',')}$。`
      : '沿惰性映射取限制时，我们只选出一个顶点，没有选中任何字母。';
    const explain = {
      simplex:`我们沿两条边所对应的区间取词，依次得到 $${d.words[0]}$ 和 $${d.words[1]}$。${a===b||b===c?'两个端点的像重合时，相应的词就是空词 $ε$。':''}`,
      maps:`上排两条边的取值依次为 ${output}。${d.active?'映射保持首尾两个端点，因而具有活性。两个词合起来用到了全部字母。':'映射没有保持'+(a>0?'起点':'终点')+'，因而不具有活性。两个词合起来只用到了 '+d.size+' 个字母。'}${d.inert?'两个词各含一个字母，所以映射具有惰性。':'至少一个词的长度不等于一，所以映射不具有惰性。'}`,
      factor:`最小连续区间从 $${a}$ 到 $${c}$，共有 $${d.size}$ 条相邻边。第一步的像依次为 $${d.first.join(',')}$。第二步把每个标号都加上 $${d.shift}$。`
    };
    return `<section class="interactive" data-lab="${topic}" data-values="${values.join(',')}" aria-label="调整保序映射">
      <div class="lab-head"><strong>${math('f:[2]→['+m+']')}</strong><button class="small-link" data-action="lab-reset">复原</button></div>
      ${diagram({mapping:values,target:m,letters,band:topic==='factor'?[a,c]:null})}
      <div class="steppers">${values.map((v,i)=>{
        const low= i===0 ? 0 : values[i-1], high=i===2 ? m :values[i+1];
        const action = (sign,disabled)=>`<button data-action="lab-shift" data-i="${i}" data-by="${sign}" aria-label="${sign===1?'增大':'减小'}点 ${i} 的像" ${disabled?'disabled':''}>${sign===1?'+':'−'}</button>`;
        return `<div class="stepper"><span>${math('f('+i+')')}</span>
          <div>${action(-1,v<=low)}<b>${v}</b>${action(1,v>=high)}</div>
        </div>`;
      }).join('')}</div>
      <div class="live-conclusion" aria-live="polite">
        ${topic==='factor'?`<div class="lab-math">${math('[2]\\leadsto ['+d.size+']\\rightarrowtail['+m+']')}</div>`:''}
        <p>${rich(explain[topic])}</p>
        ${topic==='factor'?`<p>${rich(restriction+'再沿活性映射取值，我们依次得到 '+output+'。')}</p>`:''}
      </div>
    </section>`;
  }
  function modelsLab(topic,values=[0,2]) {
    const [points,n] = values;
    const base = math(points?'Δ^\\natural':'Δ^\\flat');
    const count = points ? 2*n+1 : n;
    const product = n===0 ? (points?'X_0':'\\{*\\}') : Array(n).fill('X_1').join(points?'\\times_{X_0}':'\\times ');
    const counts = points ? `其中有 ${n+1} 个顶点和 ${n} 条边。${n?'每条边的两个端点含入都给出了基本成分之间的态射。':''}` : (n?'每条相邻边都给出一个基本成分。':'点不包含任何相邻边。');
    const model = n===0 ? (points?'顶点本身是基本对象，因此顶点集合可以有多个元素。':'空积是单元素集合。这里的 $*$ 表示这个集合的唯一元素。') :
      n===1 ? '一条边本身就是基本对象。' : points?'相邻箭头的终点和下一条箭头的起点必须相同。':'各条边的取值彼此独立。';
    const group = (label,pos,names) => `<div class="segmented" role="group" aria-label="${label}">${names.map((name,i)=>
      `<button data-action="lab-select" data-i="${pos}" data-by="${i}" aria-pressed="${values[pos]===i}">${name}</button>`).join('')}</div>`;
    return `<section class="interactive model-lab" data-lab="${topic}" data-values="${values.join(',')}" aria-label="比较两种模式">
      ${group('基本对象',0,['只选边','同时选点和边'])}
      ${group('有序集',1,['[0]','[1]','[2]','[3]'])}
      <div class="lab-chain ${points?'with-points':''}">${diagram({chain:n})}</div>
      <div class="live-conclusion" aria-live="polite">
        <p>在 ${base} 中，${math('['+n+']')} 有 ${count} 个基本成分。${topic==='pattern'?counts:''}</p>
        ${topic==='segal' ? `<div class="lab-math">${math('X_'+n+'\\simeq '+product)}</div><p>${rich(model)}</p>`:''}
      </div>
    </section>`;
  }
  function show(topic,values) {
    return Object.hasOwn(examples,topic) ? mapLab(topic,values) : modelsLab(topic,values);
  }
  function change(button) {
    const section=button.closest('[data-lab]');
    const {action,i,by}=button.dataset, topic=section.dataset.lab;
    const values=section.dataset.values.split(',').map(Number);
    if (action==='lab-shift') values[i]+=Number(by);
    if (action==='lab-select') values[i]=Number(by);
    const index=Array.from(section.querySelectorAll('button')).indexOf(button);
    const template=document.createElement('template');
    template.innerHTML=show(topic,action==='lab-reset'?undefined:values);
    const next=template.content.firstElementChild;
    section.replaceWith(next);
    const all=next.querySelectorAll('button');
    const target=all[index].disabled ? all[Number(by)>0?index-1:index+1] : all[index];
    target?.focus({preventScroll:true});
  }
  Object.assign(window.HADR,{decompose,experiment:show,changeExample:change});
})();

