(() => {
  'use strict';
  const {lessons} = window.HADR;
  const ids = lesson => lesson.steps.map(q => q.id);
  const steps = lessons.flatMap(l => l.steps);
  const all = steps.map(q => q.id);
  const bank = new Map(steps.map(q => [q.id, q]));
  const lessonFor = id => lessons.find(l => ids(l).includes(id));
  const points = 5;
  const storageKey = 'hadr.patterns.1';
  const UNIT = 'HADR/algebraic-patterns';
  const fresh = () => ({
    unit:UNIT, version:1, savedAt:null,
    solved:[], mistakes:[], days:[], lesson:null, practice:null
  });
  const invalid = '这份存档的数据不完整或格式有误。';
  function ensure(condition, message = invalid) {
    if (!condition) throw new Error(message);
  }
  const same = (a,b) => a.length === b.length && a.every((v,i) => v === b[i]);
  const contains = (a,b) => a.every(id => b.includes(id));
  const completed = p => lessons.filter(l => contains(ids(l),p.solved)).length;
  const question = r => bank.get(r.items[r.at]);
  const finalAnswer = r => !!r && r.at === r.items.length-1 && r.status === 'right';
  const activeLesson = p => lessons[completed(p)];
  function dayKey(d = new Date()) {
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  }
  function dayOffset(today, offset) {
    const day = new Date(today);
    day.setHours(12,0,0,0);
    day.setDate(day.getDate()+offset);
    return day;
  }
  function streak(p, today = new Date()) {
    const days = new Set(p.days);
    let offset = days.has(dayKey(today)) ? 0 : -1;
    let count = 0;
    while (days.has(dayKey(dayOffset(today,offset--)))) count++;
    return count;
  }
  const unique = a => new Set(a).size === a.length;
  const idList = x => Array.isArray(x) && x.length <= all.length && unique(x) && contains(x,all);
  const isMulti = q => ['vertices','edges','multiple','parts'].includes(q.kind);
  const limit = q => q.kind === 'order' ? q.answer.length : isMulti(q) ? (q.count || Infinity) : 1;
  function size(q) {
    if (q.options) return q.options.length;
    const n = q.diagram.chain;
    return q.kind === 'edges' ? n : q.kind === 'parts' ? n*2+1 : n+1;
  }
  function canSubmit(q,pick) {
    return pick.length > 0 && (limit(q) === Infinity || pick.length === limit(q));
  }
  function correct(q,pick) {
    return isMulti(q) ? pick.length === q.answer.length && contains(pick,q.answer) : same(pick,q.answer);
  }
  // Reconstruct only known fields. Imported strings never become markup, formulas or URLs.
  function readRun(r,slot,p) {
    if (r === null) return null;
    ensure(r && typeof r === 'object' && !Array.isArray(r));
    const {kind,items,at,pick,status,hint,missed} = r;
    ensure((slot === 'lesson' ? ['learn'] : ['again','mix','errors']).includes(kind));
    ensure(idList(items) && items.length && Number.isInteger(at) && at >= 0 && at < items.length);
    ensure(['ask','wrong','right'].includes(status) && typeof hint === 'boolean');
    ensure(idList(missed) && contains(missed,items.slice(0,at+1)));
    const q = question(r);
    ensure(Array.isArray(pick) && unique(pick) && pick.length <= limit(q));
    ensure(pick.every(i => Number.isInteger(i) && i >= 0 && i < size(q)));
    if (status !== 'ask') ensure(canSubmit(q,pick) && correct(q,pick) === (status === 'right'));
    if (status === 'wrong') ensure(missed.includes(q.id));
    if (kind === 'learn' || kind === 'again') ensure(same(items,ids(lessonFor(items[0]))));
    if (kind === 'learn') {
      ensure(all.indexOf(items[0]) + at + Number(status === 'right') === p.solved.length);
    } else {
      ensure(contains(items,p.solved));
    }
    return {kind,items:[...items],at,pick:[...pick],status,hint,missed:[...missed]};
  }
  function parse(raw) {
    let data;
    try { data = JSON.parse(raw); } catch { throw new Error('文件不是有效的 JSON 存档。'); }
    ensure(data && data.unit === UNIT, '请选择 HADR「代数模式」单元导出的存档。');
    ensure(data.version === 1, '当前课程无法读取这个版本的存档。');
    ensure(data.savedAt === null || (typeof data.savedAt === 'string' &&
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(data.savedAt) && Number.isFinite(Date.parse(data.savedAt))));
    ensure(idList(data.solved) && same(data.solved, all.slice(0,data.solved.length)));
    ensure(idList(data.mistakes) && contains(data.mistakes, all.slice(0,data.solved.length+1)));
    ensure(Array.isArray(data.days) && data.days.length <= 20000 && unique(data.days));
    for (const d of data.days) {
      ensure(typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && dayKey(new Date(d+'T12:00:00')) === d);
    }
    const p = fresh();
    p.solved = data.solved.slice();
    p.mistakes = data.mistakes.slice();
    p.days = data.days.slice().sort();
    p.savedAt = data.savedAt;
    p.lesson = readRun(data.lesson,'lesson',p);
    p.practice = readRun(data.practice,'practice',p);
    ensure(p.lesson || !activeLesson(p) || !ids(activeLesson(p)).some(id => p.solved.includes(id)));
    ensure(!p.solved.length || p.days.length);
    return p;
  }
  function start(kind,items) {
    return {kind,items:[...items],at:0,pick:[],status:'ask',hint:false,missed:[]};
  }
  function choose(r,index) {
    if (r.status !== 'ask') return;
    const q = question(r);
    if (!Number.isInteger(index) || index < 0 || index >= size(q)) return;
    if (r.pick.includes(index)) r.pick = r.pick.filter(i => i !== index);
    else if (limit(q) === 1) r.pick = [index];
    else if (r.pick.length < limit(q)) r.pick.push(index);
  }
  function check(p,r,now = new Date()) {
    const q = question(r);
    if (r.status !== 'ask' || !canSubmit(q,r.pick)) return false;
    const day = dayKey(now);
    if (!p.days.includes(day)) p.days.push(day);
    if (correct(q,r.pick)) {
      if (r.kind === 'learn') {
        ensure(q.id === all[p.solved.length]);
        p.solved.push(q.id);
      } else if (!r.missed.includes(q.id)) {
        // A later independent correct answer retires a mistake, never the immediate retry.
        p.mistakes = p.mistakes.filter(id => id !== q.id);
      }
      r.status = 'right';
    } else {
      r.status = 'wrong';
      if (!r.missed.includes(q.id)) r.missed.push(q.id);
      if (!p.mistakes.includes(q.id)) p.mistakes.push(q.id);
    }
    return true;
  }
  function next(r) {
    if (r.status === 'ask' || finalAnswer(r)) return;
    if (r.status === 'right') {
      r.at++;
      r.hint = false;
    }
    r.pick = [];
    r.status = 'ask';
  }
  function shuffled(values, n) {
    const copy = values.slice();
    for (let i = copy.length-1; i > 0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [copy[i],copy[j]] = [copy[j],copy[i]];
    }
    return copy.slice(0,n);
  }
  Object.assign(window.HADR, {storageKey,points,ids,steps,all,bank,lessonFor,completed,activeLesson,
    fresh,question,finalAnswer,dayKey,dayOffset,streak,isMulti,limit,size,canSubmit,correct,
    parse,start,choose,check,next,shuffled});
})();

