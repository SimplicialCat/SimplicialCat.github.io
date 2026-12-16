(() => {
  'use strict';
  const H = window.HADR;
  const {lessons, sources, icon, sticker, explorer, rich, formula, diagram, options, ids, completed, activeLesson, lessonFor} = H;
  const root = document.getElementById('app');
  const modal = document.getElementById('modal');
  const notice = document.getElementById('notice');
  const input = document.getElementById('load-file');
  let p = H.fresh();
  let memoryOnly = false;
  let badSource = false;
  let imported = null;
  let toastTimer;
  let cardIndex;
  let feedbackAudio;
  let audioOn = false;
  const audioKey = 'hadr.audio';
  const lessonNumber = l => lessons.indexOf(l)+1;
  const XP = () => p.solved.length * H.points;
  const errList = () => p.mistakes.filter(id => p.solved.includes(id));
  const currentCard = () => Math.min(completed(p),lessons.length-1);
  const week = ['一','二','三','四','五','六','日'];
  try {
    audioOn = localStorage.getItem(audioKey) === 'on';
    const raw = localStorage.getItem(H.storageKey);
    if (raw) {
      try { p = H.parse(raw); }
      catch { badSource = true; }
    } else {
      localStorage.setItem(H.storageKey,JSON.stringify(p));
    }
  } catch { memoryOnly = true; }

  function toast(message) {
    clearTimeout(toastTimer);
    notice.textContent = message;
    notice.classList.add('visible');
    toastTimer = setTimeout(() => { notice.classList.remove('visible'); notice.textContent=''; },3500);
  }
  function save() {
    p.savedAt = new Date().toISOString();
    if (badSource) return;
    try {
      localStorage.setItem(H.storageKey,JSON.stringify(p));
      memoryOnly = false;
    } catch {
      if (!memoryOnly) toast('浏览器未能保存进度。请在离开前导出存档。');
      memoryOnly = true;
    }
  }
  function dateTime(iso) {
    return iso ? new Date(iso).toLocaleString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}) : '尚未开始';
  }
  function sound(ok) {
    if (!audioOn) return;
    try {
      const ctx = feedbackAudio ||= new AudioContext();
      if (ctx.state === 'suspended') ctx.resume();
      const start = ctx.currentTime;
      (ok ? [622.25,830.61,1046.5] : [369.99,311.13]).forEach((f,i) => {
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        const time = start+i*.078;
        osc.frequency.value = f;
        gain.gain.setValueAtTime(.001,time);
        gain.gain.exponentialRampToValueAtTime(.063,time+.018);
        gain.gain.exponentialRampToValueAtTime(.001,time+.25);
        osc.connect(gain).connect(ctx.destination);
        osc.start(time); osc.stop(time+.26);
      });
    } catch { audioOn=false; toast('当前浏览器无法播放提示音。'); }
  }
  function header(active) {
    const nav = [['learn','route','学习路径'],['review','review','复习'],['book','book','概念手册']];
    return `<header class="sitehead">
      <div class="shell topline">
        <a href="#learn" class="brand" aria-label="HADR 学习首页"><img alt="" src="fox.svg" width="44" height="40">HADR</a>
        <nav aria-label="主要导航">${nav.map(([hash,glyph,name])=>`<a href="#${hash}" ${active===hash?'aria-current="page"':''}>${icon(glyph,21)}<span>${name}</span>${hash==='review'&&errList().length ? `<b class="bubble">${errList().length}</b>`:''}</a>`).join('')}</nav>
        <div class="tools">
          <button class="metric" data-action="stats" aria-label="连续学习 ${H.streak(p)} 天，查看学习记录">${sticker('flame',25)}<span>${H.streak(p)} 天</span></button>
          <button class="metric xp" data-action="stats" aria-label="${XP()} 点经验，查看学习记录">${sticker('xp',24)}<span>${XP()}<span class="xp-label"> XP</span></span></button>
          <i class="vline"></i>
          <button class="store-link" data-action="archive">${icon('archive',21)}存档</button>
        </div>
      </div>
    </header>`;
  }
  function warning() {
    if (!memoryOnly && !badSource) return '';
    const msg = badSource ? '本地旧存档无法读取。请先导出备份，再选择如何保存新进度。' : '浏览器未开放本地存储。离开前请导出存档。';
    return `<button class="warning" data-action="archive">${icon('alert',18)}<span>${msg}</span></button>`;
  }
  function bar(value,max,desc) {
    return `<div class="progress" role="progressbar" aria-label="${desc}" aria-valuenow="${value}" aria-valuemin="0" aria-valuemax="${max}"><span style="width:${value*100/max}%"></span></div>`;
  }
  function weekly() {
    const today = new Date();
    const start = -((today.getDay()+6)%7);
    return `<div class="week">${week.map((s,i)=>{
      const date = H.dayKey(H.dayOffset(today,start+i));
      const studied = p.days.includes(date);
      return `<div class="weekday ${studied?'studied':''} ${start+i===0?'today':''}" aria-label="${date}，${studied?'已学习':'无记录'}">
        <span>${s}</span><i>${studied?icon('check',16):''}</i>
      </div>`;
    }).join('')}</div>`;
  }
  function progressCard() {
    const done = completed(p);
    return `<section class="panel progress-panel" aria-label="单元进度">
      <div class="line-between"><h2>单元进度</h2><span class="ratio"><strong>${done}</strong> / ${lessons.length} 课</span></div>
      ${bar(p.solved.length,H.all.length,'已完成的题目')}
      <div class="rule"></div>
      <div class="line-between"><h3>本周学习</h3><span class="streak-info">${sticker('flame',19)}连续 ${H.streak(p)} 天</span></div>
      ${weekly()}
    </section>`;
  }
  function conceptCard() {
    const index = cardIndex ?? currentCard(), c = lessons[index].card;
    return `<section class="panel concept-panel" aria-label="概念卡片">
      <div class="line-between"><h2>${sticker('stack',27)}概念卡片</h2><button class="small-link" data-action="swap">${icon('refresh',16)}换一张</button></div>
      <div aria-live="polite" class="term"><h3>${rich(c[0])}</h3><p>${rich(c[1])}</p></div>
      <a class="text-link" href="#book/${lessons[index].id}">查看详解</a>
    </section>`;
  }
  function hero() {
    const done = completed(p);
    const finished = done === lessons.length;
    const label = finished ? '单元复习' : (p.lesson || p.solved.length) ? '继续学习' : '开始学习';
    return `<section class="hero">
      <img src="ridge.svg" alt="" class="landscape">
      ${explorer()}
      <div class="hero-text">
        <div class="eyebrow">${icon('flag',18)}第 1 单元</div>
        <h1>代数模式</h1>
        <p>从词的拼接到 Segal 条件</p>
        <button class="primary hero-button" data-action="${finished?'mix':'start'}">${icon(finished?'review':'play',20)}${label}</button>
      </div>
    </section>`;
  }
  function track() {
    const done = completed(p);
    const shifts = [0, .89, .53,-.54,-.88,0];
    return `<div class="trail" aria-label="第 1 单元学习路径">
      <img class="scene woods" src="woods.svg" alt="">
      <img class="scene camp" src="camp.svg" alt="">
      <ol>${lessons.map((l,i)=>{
        const state = i < done ? 'done' : i===done ? 'current' : 'locked';
        const title = ({done:'已完成，重新练习',current:'当前课程',locked:'尚未解锁，查看本课简介'})[state];
        const a = 120+shifts[i]*100, b = 120+shifts[i+1]*100;
        const fraction = l.steps.filter(s=>p.solved.includes(s.id)).length/l.steps.length;
        const path = i === lessons.length-1 ? '' : `<svg class="trail-line" viewBox="0 0 240 130" preserveAspectRatio="none" aria-hidden="true">
          <path d="M${a} 0C${a} 55 ${b} 75 ${b} 130"/></svg>`;
        return `<li class="stop ${state}" style="--shift:${shifts[i]}">
          ${path}
          <button data-action="open-lesson" data-i="${i}" aria-label="第 ${i+1} 课，${l.title}，${title}" ${state==='current'?'aria-current="step"':''}>
            <span class="coin-ring" style="--fraction:${fraction*360}deg"><span class="coin">${icon(({done:'check',current:'star',locked:'lock'})[state],state==='locked'?32:38)}</span></span>
            <span class="stop-copy">
              <span class="stop-meta">第 ${i+1} 课<span class="meta-dot"></span>${state==='done'?'已完成':l.minutes+' 分钟'}</span>
              <span class="stop-title">${l.title}</span>
            </span>
          </button>
        </li>`;
      }).join('')}</ol>
      <button class="finish-mark ${done===lessons.length?'achieved':''}" data-action="stats" aria-label="查看本单元学习成果">${sticker('trophy',58)}</button>
    </div>`;
  }
  function home() {
    return `${header('learn')}<main class="shell home">
      ${warning()}${hero()}
      <div class="route-layout">
        ${track()}
        <aside>${progressCard()}${conceptCard()}</aside>
      </div>
    </main>`;
  }
  function review() {
    const errors = errList();
    const done = lessons.slice(0,completed(p));
    const resume = p.practice;
    const resumeBox = resume ? `<section class="panel resume">
      <div><h2>${practiceName(resume)}</h2><p>你上次练到了第 ${resume.at+1} 题，共 ${resume.items.length} 题。</p></div>
      <button class="primary" data-action="resume">继续复习</button></section>` : '';
    return `${header('review')}<main class="shell page review-page">${warning()}
      <h1>复习</h1>
      ${resumeBox}
      <div class="review-cards">
        <section class="panel"><div class="line-between"><h2>错题回顾</h2>${sticker('target',50)}</div>
          <p>${errors.length ? `你还有 ${errors.length} 道错题需要复习。下次独立答对后，题目会移出此处。` : p.mistakes.length?'请先在课程中订正当前的错题。':'目前没有待复习的错题。答错的题目会在订正后出现在这里。'}</p>
          ${errors.length ? '<button class="primary" data-action="errors">复习错题</button>':''}</section>
        <section class="panel"><div class="line-between"><h2>混合练习</h2>${sticker('stack',50)}</div>
          <p>${p.solved.length ? `系统将从已学的 ${p.solved.length} 道题中随机选取 ${Math.min(5,p.solved.length)} 道。复习不会重复计算经验值。` : '每完成一道题，这道题就会加入混合练习。你可以先从第一课开始。'}</p>
          <button class="primary" data-action="${p.solved.length?'mix':'start'}">${p.solved.length?'开始练习':'开始学习'}</button></section>
      </div>
      ${done.length ? `<h2 class="review-heading">按课复习</h2>
        <div class="panel review-list">${done.map((l,i)=>`<button data-action="again" data-i="${i}">
          <span class="tick">${icon('check',19)}</span><span><small>第 ${i+1} 课</small>${l.title}</span>
          <span class="small-link">${icon('refresh',16)}重练</span>
        </button>`).join('')}</div>` : ''}
    </main>`;
  }
  function article(l) {
    return `<article class="prose">
      <div class="eyebrow">第 ${lessonNumber(l)} 课</div>
      <h2>${l.title}</h2>
      ${l.notes.map(([title,...body])=>`<section><h3>${rich(title)}</h3>
        ${body.map(part=>typeof part==='string'?`<p>${rich(part)}</p>`:diagram(part)).join('')}
      </section>`).join('')}
      <footer class="refs"><h3>参考资料</h3>
        <p>${l.citation}</p>
        ${l.refs.map(id=>`<p><a target="_blank" rel="noopener noreferrer" href="${sources[id][2]}">${sources[id][0]}</a>，${sources[id][1]}。</p>`).join('')}
      </footer>
    </article>`;
  }
  function book(l) {
    const index = lessons.indexOf(l), done = completed(p);
    return `${header('book')}<main class="shell page handbook">
      <h1>概念手册</h1>
      <div class="book-layout">
        <nav class="panel toc" aria-label="各课手册">${lessons.map((item,i)=>`<a href="#book/${item.id}" ${l===item?'aria-current="page"':''}><span>${i+1}</span>${item.title}</a>`).join('')}</nav>
        <div class="panel book-sheet">${article(l)}
          <div class="book-actions">
            ${index <= done ? `<button data-action="open-lesson" data-i="${index}" class="primary">${index<done?'复习本课':'学习本课'}</button>`:''}
            ${index+1<lessons.length ? `<a class="secondary" href="#book/${lessons[index+1].id}">下一课手册</a>` : '<a class="secondary" href="#learn">返回学习路径</a>'}
          </div>
        </div>
      </div>
    </main>`;
  }
  function practiceName(r) {
    return r.kind === 'again' ? '重练 · '+lessonFor(r.items[0]).title : r.kind === 'mix' ? '混合练习' : '错题回顾';
  }
  function feedback(q,r) {
    const ok = r.status === 'right';
    const text = ok ? q.why : q.reasons?.[r.pick[0]] || q.wrong || q.hint;
    return `<div class="explanation" role="status"><div class="result-icon">${icon(ok?'check':'close',23)}</div>
      <div><h2>${ok ? (r.missed.includes(q.id)?'这次答对了！':'答对了！') : '再试一次'}
      ${ok && r.kind==='learn' ? `<span class="earned">+${H.points} XP</span>`:''}</h2>
      <p>${rich(text)}</p></div></div>`;
  }
  function task(r) {
    const q = H.question(r), l = lessonFor(q.id);
    const isLesson = r.kind === 'learn';
    const length = r.items.length;
    const chosen = r.status !== 'ask';
    const label = H.finalAnswer(r) ? '查看结果' : r.status === 'right' ? '继续' : r.status === 'wrong' ? '重新作答':'检查答案';
    return `<div class="lesson-shell ${r.status}">
      <header class="task-head">
        <button class="icon-btn" data-action="leave" title="保存并退出" aria-label="保存并退出">${icon('close',25)}</button>
        ${bar(r.at + Number(r.status==='right'),length,'本次练习')}
        <span class="question-count">${r.at+1} / ${length}</span>
        <button class="icon-btn" data-action="audio" title="${audioOn?'关闭':'开启'}答题提示音" aria-label="答题提示音" aria-pressed="${audioOn}">${icon(audioOn?'sound':'muted',23)}</button>
      </header>
      <main class="exercise">
        ${warning()}
        <div class="line-between task-sub">
          <div class="eyebrow">${isLesson?'第 '+lessonNumber(l)+' 课':practiceName(r)}<span class="meta-dot"></span>${r.kind==='again'?'第 '+lessonNumber(l)+' 课':l.title}</div>
          <button class="small-link" data-action="read" data-i="${lessons.indexOf(l)}">${icon('book',18)}手册</button>
        </div>
        <h1 tabindex="-1">${rich(q.prompt)}</h1>
        <p class="context">${rich(q.text)}</p>
        ${q.formula?formula(q.formula):''}
        ${diagram(q.diagram,q,r)}
        ${options(q,r)}
        ${!chosen && r.hint ? `<div class="hint" role="status">${icon('tip',22)}<p>${rich(q.hint)}</p></div>`:''}
      </main>
      <footer class="task-footer"><div class="foot-inner">
        ${chosen ? feedback(q,r) : `<button class="secondary hint-toggle" data-action="hint" aria-expanded="${r.hint}">${icon('tip',21)}${r.hint?'收起提示':'提示'}</button>`}
        <button class="primary submit" data-action="submit" ${!chosen && !H.canSubmit(q,r.pick)?'disabled':''}>${label}</button>
      </div></footer>
    </div>`;
  }
  function results(r) {
    const isLesson = r.kind === 'learn', l = lessonFor(r.items[0]);
    const last = isLesson && !activeLesson(p);
    const action = !isLesson ? 'to-review' : last ? errList().length ? 'errors' : 'finish' : 'start';
    const title = !isLesson?'复习完成！':last?'你完成了整个单元！':'本课完成！';
    const label = isLesson ? last?'第 1 单元 · 代数模式':'第 '+lessonNumber(l)+' 课 · '+l.title : practiceName(r);
    const next = !isLesson ? '返回复习' : last ? errList().length?'复习错题':'查看学习成果' : '学习下一课';
    const detail = isLesson ? `<p class="summary-text">${rich(l.card[1])}</p>` :
      `<p class="summary-text">${errList().length?'你还有 '+errList().length+' 道题可以在「错题回顾」中复习。':'目前没有待复习的错题。'}</p>`;
    return `<main class="summary"><div class="award">${sticker('trophy',105)}</div>
      <div class="eyebrow">${label}</div><h1>${title}</h1>
      <div class="result-stats">
        <div><span>首次答对</span><strong>${r.items.length-r.missed.length} / ${r.items.length}</strong></div>
        ${isLesson?`<div><span>本课经验</span><strong>${sticker('xp',22)} +${r.items.length*H.points} XP</strong></div>`:''}
        <div><span>连续学习</span><strong>${sticker('flame',22)}${H.streak(p)} 天</strong></div>
      </div>${detail}
      <div class="actions"><a class="secondary" href="#learn">学习路径</a>
        <button data-action="${action}" class="primary">${next}</button></div>
    </main>`;
  }
  function showDialog(title, html, style='') {
    modal.className = style;
    modal.innerHTML = `<div class="modal-bar"><h2 id="dialog-title">${title}</h2>
      <button class="icon-btn" aria-label="关闭" data-action="close">${icon('close',23)}</button></div>
      <div class="modal-body">${html}</div>`;
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    modal.querySelector('[data-action=close]').focus({preventScroll:true});
  }
  function stats() {
    showDialog('学习记录', `<div class="stats-banner">${sticker('trophy',64)}<div><h3>代数模式</h3>
      <p>你已学完 ${completed(p)} 课，答对了 ${p.solved.length} 道题。</p></div></div>
      ${bar(p.solved.length,H.all.length,'已完成的题目')}
      <h3 class="stat-title">${sticker('flame',23)}连续学习 ${H.streak(p)} 天</h3>
      ${weekly()}
      <p>每天在课程或复习中提交一次答案，系统就会记录这一天的学习。日期以设备的本地时间为准。</p>
      <h3 class="stat-title">${sticker('xp',23)}${XP()} XP</h3>
      <p>你在课程中每答对一道新题，就会获得 ${H.points} 点经验值。重复练习不会额外增加经验值。</p>
      <div class="actions"><button class="secondary" data-action="archive">${icon('archive')}管理存档</button></div>`);
  }
  function fileDetails(s) {
    const current = s.lesson && !H.finalAnswer(s.lesson) ? `第 ${lessonNumber(lessonFor(s.lesson.items[0]))} 课，第 ${s.lesson.at+1} 题` :
      activeLesson(s)?'第 '+(completed(s)+1)+' 课':'本单元已完成';
    return `<dl class="save-info"><div><dt>课程进度</dt><dd>${current}</dd></div>
      <div><dt>答对题数</dt><dd>${s.solved.length} / ${H.all.length}</dd></div>
      <div><dt>待复习错题</dt><dd>${s.mistakes.filter(id=>s.solved.includes(id)).length} 道</dd></div>
      <div><dt>保存时间</dt><dd>${dateTime(s.savedAt)}</dd></div></dl>`;
  }
  function archive() {
    const title = badSource?'浏览器中的旧存档无法读取。':memoryOnly?'进度暂时只保存在当前页面。':'进度已自动保存在此浏览器。';
    showDialog('学习存档', `
      <div class="save-status ${badSource||memoryOnly?'trouble':''}">${icon(badSource||memoryOnly?'alert':'correct',20)}${title}</div>
      ${fileDetails(p)}
      <p>你可以导出 JSON 存档。换浏览器或设备时，请在课程中导入这个文件，继续上次的学习。</p>
      <div class="actions">
        <button class="secondary" data-action="import">${icon('upload',19)}导入存档</button>
        <button class="primary" data-action="export">${icon('download',19)}导出存档</button>
      </div>
      ${badSource?'<p>原来的记录仍保存在浏览器中。你可以先备份旧记录。</p><div class="actions"><button class="secondary" data-action="backup">备份旧记录</button><button class="secondary" data-action="recover">启用新存档</button></div>':''}
      <div class="file-error" role="alert"></div>`);
  }
  function download(raw, name) {
    const a = document.createElement('a');
    const url = URL.createObjectURL(new Blob([raw],{type:'application/json;charset=utf-8'}));
    a.href=url; a.download= name+'-'+H.dayKey()+'.json';
    document.body.append(a);
    a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  input.addEventListener('change', async ()=>{
    const file = input.files[0];
    input.value='';
    if (!file || !modal.open) return;
    try {
      if (file.size > 524288) throw new Error('这个文件过大。请选择小于 512 KB 的课程存档。');
      const data = H.parse((await file.text()).replace(/^\uFEFF/,''));
      if (!modal.open) return;
      imported = data;
      showDialog('确认导入', `<p>以下是文件中的进度。</p>${fileDetails(data)}
        <p>导入后，文件中的进度将替换当前进度（已答对 ${p.solved.length} 题）。你可以先<button data-action="export" class="inline-link">导出当前存档</button>。</p>
        <div class="actions"><button class="secondary" data-action="archive">取消</button>
        <button class="primary" data-action="confirm-import">确认导入</button></div>`);
    } catch(error) {
      if (!modal.open) return;
      archive();
      modal.querySelector('.file-error').textContent = error instanceof Error && !(error instanceof DOMException) ? error.message : '无法读取这个文件。请检查存档后重试。';
    }
  });
  function openLesson(index) {
    const l = lessons[index];
    if (index < completed(p)) begin('again',index);
    else if (index === completed(p)) begin('learn');
    else {
      showDialog('第 '+(index+1)+' 课', `<div class="intro"><h3>${l.title}</h3>
        <div class="stop-meta">${icon('time',17)}${l.minutes} 分钟<span class="meta-dot"></span>${l.steps.length} 道题</div>
        <p>${l.goal}</p><p>完成第 ${index} 课后，你就可以开始本课练习。你也可以提前阅读手册。</p></div>
        <div class="actions"><button class="secondary" data-action="preview" data-i="${index}">预习手册</button>
          <button class="primary" data-action="start">${p.solved.length?'继续学习':'开始学习'}</button></div>`);
    }
  }

  let lastResult;
  const locationParts = () => location.hash.slice(1).split('/');
  const activeRun = () => ['lesson','practice'].includes(locationParts()[0]) ? p[locationParts()[0]] : null;
  function go(page,afterRender) {
    if (modal.open) modal.close();
    if (location.hash !== '#'+page) {
      try { history.pushState(null,'','#'+page); }
      catch {
        // Local files and restricted views may only support fragment navigation.
        if (afterRender) window.addEventListener('hashchange',afterRender,{once:true});
        location.hash=page;
        return;
      }
    }
    render();
    afterRender?.();
  }
  function begin(kind, index, replace=false) {
    if (kind==='learn') {
      const l = activeLesson(p);
      if (!l) return go('review');
      if (!p.lesson || p.lesson.items[0] !== l.steps[0].id) p.lesson=H.start(kind,ids(l));
      save();
      go('lesson');
      return;
    }
    const items = kind==='again'?ids(lessons[index]):kind==='mix'?H.shuffled(p.solved,5):errList();
    if (!items.length) return go('review');
    if (p.practice && !replace) {
      const old = p.practice;
      if (old.kind === kind && (kind!=='again' || items[0]===old.items[0])) return go('practice');
      showDialog('还有未完成的复习',`<p>你上次在「${practiceName(old)}」中练到了第 ${old.at+1} 题。新练习会替换这次复习，已完成的课程和错题记录都会保留。</p>
        <div class="actions"><button class="secondary" data-action="resume">继续上次复习</button>
          <button class="primary" data-action="replace-run" data-kind="${kind}" data-i="${index??0}">开始新练习</button></div>`);
      return;
    }
    p.practice = H.start(kind,items);
    save();
    go('practice');
  }
  function render(freshPage=true) {
    const [page,id] = locationParts();
    const previousY = window.scrollY;
    const r = activeRun();
    let html, title;
    if (modal.open) modal.close();
    if (r) {
      html = task(r);
      title = lessonFor(H.question(r).id).title;
    } else if (page === 'complete' && lastResult) {
      html = results(lastResult);
      title = '练习结果';
    } else if (page === 'book') {
      const l = lessons.find(lesson=>lesson.id===id) || lessons[currentCard()];
      html = book(l);
      title = l.title + ' · 概念手册';
    } else if (page === 'review') {
      html=review(); title='复习';
    } else {
      html=home(); title='代数模式';
    }
    document.title = title+' · HADR';
    root.innerHTML=html;
    document.body.classList.toggle('in-task',!!r || (page==='complete' && !!lastResult));
    if (freshPage) {
      window.scrollTo(0,0);
      const heading = root.querySelector('h1');
      heading?.setAttribute('tabindex','-1');
      heading?.focus({preventScroll:true});
    } else window.scrollTo(0,previousY);
  }
  function pickIndex(index) {
    const r = activeRun();
    if (!r || r.status !== 'ask') return;
    const q = H.question(r);
    if (!r.pick.includes(index) && r.pick.length === H.limit(q) && H.limit(q)>1) {
      toast('请先取消一个已选项。');
      return;
    }
    H.choose(r,index);
    save();
    render(false);
    root.querySelector(`[data-pick="${index}"]:not(:disabled)`)?.focus({preventScroll:true});
  }
  function submit() {
    const r = activeRun();
    if (!r) return;
    if (r.status === 'ask') {
      if (!H.check(p,r)) return;
      sound(r.status === 'right');
      save();
      render(false);
      const submitButton = root.querySelector('.submit');
      submitButton.focus({preventScroll:true});
      if (submitButton.getBoundingClientRect().bottom > window.innerHeight-8) {
        root.querySelector('.task-footer').scrollIntoView({block:'end'});
      }
      return;
    }
    if (H.finalAnswer(r)) {
      lastResult=r;
      p[r.kind==='learn'?'lesson':'practice']=null;
      cardIndex = undefined;
      save();
      go('complete');
      return;
    }
    H.next(r);
    save();
    render();
  }
  function dispatch(button) {
    if (button.disabled) return;
    const d = button.dataset;
    const i = Number(d.i);
    if (d.pick !== undefined) return pickIndex(Number(d.pick));
    switch(d.action) {
      case 'lab-shift': case 'lab-select': case 'lab-reset': H.changeExample(button); break;
      case 'close': modal.close(); break;
      case 'start': begin('learn'); break;
      case 'open-lesson': openLesson(i); break;
      case 'again': begin('again',i); break;
      case 'mix': case 'errors': begin(d.action); break;
      case 'resume': go('practice'); break;
      case 'replace-run': begin(d.kind,i,true); break;
      case 'to-review': go('review'); break;
      case 'leave': go(activeRun()?.kind==='learn'?'learn':'review'); break;
      case 'swap':
        cardIndex = ((cardIndex ?? currentCard())+1)%lessons.length;
        root.querySelector('.concept-panel').outerHTML=conceptCard();
        root.querySelector('[data-action=swap]').focus({preventScroll:true});
        break;
      case 'read': showDialog('概念手册', article(lessons[i]),'reader'); break;
      case 'preview': go('book/'+lessons[i].id); break;
      case 'hint': {
        const r = activeRun();
        r.hint=!r.hint;
        save(); render(false);
        root.querySelector('.hint-toggle').focus({preventScroll:true});
        if (r.hint) root.querySelector('.hint').scrollIntoView({block:'nearest'});
        break;
      }
      case 'audio':
        audioOn=!audioOn;
        try {localStorage.setItem(audioKey,audioOn?'on':'off');} catch {}
        if (audioOn) sound(true);
        render(false);
        root.querySelector('[data-action=audio]').focus({preventScroll:true});
        break;
      case 'submit': submit(); break;
      case 'finish': go('learn',stats); break;
      case 'stats': stats(); break;
      case 'archive': archive(); break;
      case 'import': input.click(); break;
      case 'export':
        download(JSON.stringify({...p,savedAt:p.savedAt||new Date().toISOString()},null,2),'HADR-代数模式');
        break;
      case 'backup':
        try {download(localStorage.getItem(H.storageKey),'HADR-旧存档');}
        catch {toast('未能读取旧记录。');}
        break;
      case 'recover':
        showDialog('启用新存档','<p>启用后，当前进度将覆盖无法读取的旧记录。</p><div class="actions"><button class="secondary" data-action="archive">取消</button><button class="primary" data-action="confirm-recover">覆盖旧记录</button></div>');
        break;
      case 'confirm-recover': badSource=false; save(); archive(); break;
      case 'confirm-import':
        if (!imported) break;
        p=imported; imported=null; lastResult=null; cardIndex=undefined; badSource=false;
        save(); go('learn');
        toast(memoryOnly ? '已载入存档，当前浏览器无法长期保存。' : '已导入学习进度。');
        break;
    }
  }
  document.addEventListener('click', event=>{
    const button=event.target.closest('button');
    if (button) dispatch(button);
    if (event.target===modal) {
      const rect=modal.getBoundingClientRect();
      if (event.clientX<rect.left || event.clientY<rect.top || event.clientX>rect.right || event.clientY>rect.bottom) modal.close();
    }
  });
  document.addEventListener('keydown', e=>{
    const r=activeRun();
    if (!r || modal.open || e.altKey || e.metaKey || e.ctrlKey || e.isComposing || e.repeat) return;
    if (e.key==='Escape') { e.preventDefault(); go(r.kind==='learn'?'learn':'review'); }
    else if (e.key==='Enter' && (!e.target.closest('button') || e.target.closest('[data-pick][aria-pressed="true"]'))) {
      e.preventDefault(); submit();
    }
    else if (/^[1-9]$/.test(e.key) && Number(e.key)<=H.size(H.question(r))) {
      e.preventDefault(); pickIndex(Number(e.key)-1);
    }
  });
  window.addEventListener('hashchange',()=>render());
  window.addEventListener('storage',event=>{
    if (event.key!==H.storageKey || !event.newValue || memoryOnly) return;
    try {
      const latest=H.parse(event.newValue);
      p=latest; cardIndex=undefined; lastResult=null; badSource=false;
      render(false);
      toast('已同步本浏览器其他标签页的进度。');
    } catch {}
  });
  window.addEventListener('pageshow',e=>{
    if (!e.persisted || memoryOnly) return;
    try {
      const raw = localStorage.getItem(H.storageKey);
      if (raw) p=H.parse(raw);
    } catch {}
    render(false);
  });
  render();
})();

