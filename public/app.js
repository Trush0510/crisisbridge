import { toggleMotion } from './scene.js';
import { badge, choice, date, esc, icon, logo, orb, ref, ring, tool } from './ui.js';

const main = document.querySelector('main');
const header = document.querySelector('header');
const modal = document.querySelector('dialog');
const notice = document.querySelector('#notice');
const starters = [
  ['family','Family emergency','There’s an emergency in my family and I need help with '],
  ['plane','Travel & visas','I need help with travel or immigration because '],
  ['wallet','Money worries','I’m worried about paying for '],
  ['cap','Academic support','I need academic support because '],
  ['heart','Wellbeing','I’ve been feeling ']
];
let user, departments, categories, page, rows, filter, query, selectedCase, task;
let pendingLogin, working = false, toastTimer;
let chat = emptyChat();
const student = () => !user || user.role === 'student';
const queueLabel = () => ({reviewer:'Department queue', coordinator:'Cases', approver:'Approvals'})[user?.role] || 'My cases';

function emptyChat() {
  return {
    messages:[], replies:[], overrides:{}, teamChoices:new Map(),
    proposal:null, draft:'', requestId:crypto.randomUUID()
  };
}

function notify(message) {
  clearTimeout(toastTimer);
  notice.textContent=message;
  toastTimer=setTimeout(()=>notice.textContent='',5000);
}

async function api(path, data) {
  const response = await fetch('/api/'+path, data === undefined ? {} : {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
  });
  const value=await response.json();
  if (!response.ok) {
    if (response.status===401 && user && path!=='login') {
      user=null;
      modal.close();
      home();
      signIn('home');
    }
    throw Error(value.error || 'Unable to complete your request.');
  }
  return value;
}

function navigation() {
  const still=document.documentElement.classList.contains('still');
  const initials=user?.name.split(' ').slice(0,2).map(word=>word[0]).join('');
  header.innerHTML=`<div class="bar">
    <button class="brand" data-do="home" aria-label="CrisisBridge home">${logo}CrisisBridge</button>
    <nav>
      ${student()?`<button class="${page==='home'?'active':''}" data-do="home">${icon('chat')}Support chat</button>`:''}
      <button class="${page!=='home'?'active':''}" data-do="list">${icon('folder')}${queueLabel()}</button>
    </nav>
    <div class="row actions">
      ${tool('motion',still?'play':'pause',still?'Play animations':'Pause animations')}
      ${user?`<button class="account" data-do="account" aria-label="Account settings">${esc(initials)}</button>`:
      `<button class="signin" data-do="signin">Sign in ${icon('arrow',17)}</button>`}
    </div></div>`;
}
function showPage(name) {
  page=name;
  document.body.dataset.view=name==='home' && !chat.messages.length?'welcome':'workspace';
  navigation();
  window.scrollTo(0,0);
}
function dialog(title, body) {
  modal.innerHTML=`<div class="between"><h2 id="dialog-title">${esc(title)}</h2>${tool('dismiss','close','Close')}</div>${body}`;
  modal.setAttribute('aria-labelledby','dialog-title');
  if (!modal.open) modal.showModal();
}
function signIn(next) {
  pendingLogin=next;
  dialog('Sign in to CrisisBridge',`<p>Use your campus account to ${next==='submit'?'continue with your draft':'open your workspace'}.</p>
    <form id="login">
      <label>Email address<input name="email" type="email" autocomplete="username" placeholder="you@campus.local" required autofocus></label>
      <label>Password<span class="password"><input name="password" type="password" required autocomplete="current-password" placeholder="Enter your password">${tool('reveal','eye','Show password')}</span></label>
      <div class="error" role="alert"></div>
      <button class="primary">Sign in ${icon('arrow')}</button>
    </form>`);
}

function composer(active=false) {
  const hint=active?'Add more details or correct something…':'Tell me what’s happening…';
  const used=chat.messages.join('\n').length+(active?1:0);
  return `<form class="composer" id="chat">
    <div class="inputrow">${orb}<textarea name="message" aria-label="Message Bridge assistant" rows="2" maxlength="${3000-used}" placeholder="${hint}" required>${esc(chat.draft)}</textarea></div>
    <div class="between">
      <button type="button" class="privacy" data-do="privacy">${icon('lock',15)}Private until you submit</button>
      <span class="row"><small id="limit"></small><button class="primary send" aria-label="Send message">${active?'Update':'Send'} ${icon('up',19)}</button></span>
    </div></form>`;
}
function home() {
  if(!student()) return list();
  showPage('home');
  if (!chat.messages.length) {
    main.innerHTML=`<section class="intro enter">
      ${user?`<div class="greeting">Hi, ${esc(user.name.split(' ')[0])}</div>`:''}
      <h1>How can we<br><span>help you today?</span></h1>
      <p>Share what’s going on. I’ll help you find the right support.</p>
      </section>
      ${composer()}
      <section class="starters enter">
        <h2>Or start with a topic</h2>
        <div class="tiles">${starters.map(([symbol,label],i)=>`<button class="tile colour-${i}" data-do="starter" data-value="${i}">
          <span class="between"><span class="glyph">${icon(symbol,22)}</span>${icon('diagonal',17)}</span>${label}</button>`).join('')}</div>
      </section>`;
  } else {
    main.innerHTML=`<div class="between heading"><h1>Support chat</h1><button class="ghost" data-do="reset">${icon('plus',17)}New chat</button></div>
      <section class="thread" aria-live="polite">
      ${chat.messages.map((text,i)=>`<div class="bubble">${esc(text)}</div>
        ${chat.replies[i]?`<p class="ack">${esc(chat.replies[i])}</p>`:''}`).join('')}
      ${chat.proposal?review():`<div class="row thinking">${orb} Finding the right support<span>•••</span></div>`}
      </section>
      ${chat.proposal && chat.messages.join('\n').length<2999 ? composer(true):''}`;
    if (chat.messages.length>1 || chat.messages[0].length>450) {
      main.querySelector('.answer, .thinking')?.scrollIntoView({block:'start'});
    }
  }
  sizeInput();
}
function review() {
  const p=chat.proposal;
  return `<div class="answer enter">
    <div class="row">${orb}<div><strong>Bridge assistant</strong><small>${esc(p.source)} · Suggested plan</small></div></div>
    <p>${chat.overrides.priority?'':esc(p.rationale)} ${esc(p.question)}</p>
    <section class="panel plan">
      <div class="between"><h2>${esc(p.title)}</h2>${tool('edit','edit','Edit your message')}</div>
      <div id="options">${planChoices()}</div>
      <div class="between submitline"><small>Your coordinator and selected teams will see your messages.</small>
        <button class="primary" data-do="submit">${user?'Submit request':'Sign in to submit'} ${icon('arrow')}</button></div>
    </section></div>`;
}
function planChoices() {
  const p=chat.proposal;
  const teamOptions=departments.map((d,i)=>choice('team',d,i,p.needs.includes(d))).join('');
  return `<div class="choices"><b>Priority</b>${['Standard','Urgent'].map(v=>choice('priority',v,v,p.priority===v)).join('')}</div>
    <div class="choices"><b>Support teams</b>${teamOptions}</div>
    <details><summary>Category · ${esc(p.category)}</summary>
      <div class="choices">${categories.map(v=>choice('category',v,v,p.category===v)).join('')}</div>
    </details>`;
}
function sizeInput() {
  const box=main.querySelector('textarea');
  if (!box) return;
  box.style.height='auto';
  box.style.height=Math.min(box.scrollHeight,170)+'px';
  const counter=main.querySelector('#limit');
  if(counter) counter.textContent=box.maxLength-box.value.length<200?(box.maxLength-box.value.length)+' left':'';
}
async function analyse(message) {
  const before=chat;
  const messages=[...chat.messages,message];
  const replies=before.proposal ? [...before.replies, before.proposal.question] : [];
  chat={...emptyChat(),messages,replies,overrides:before.overrides,teamChoices:before.teamChoices};
  home();
  try {
    const proposal=await api('triage',{details:messages.join('\n')});
    proposal.needs=departments.filter(team=>chat.teamChoices.get(team) ?? proposal.needs.includes(team));
    chat.proposal={...proposal,...chat.overrides};
  } catch(error) {
    chat=before;
    throw error;
  } finally {
    home();
  }
}
async function submitCase() {
  if (chat.draft.trim()) {
    main.querySelector('textarea').focus();
    return notify('Send your latest message or clear it before submitting.');
  }
  if (!user) return signIn('submit');
  const {title,category,priority,needs}=chat.proposal;
  const result=await api('cases',{title,category,priority,needs,details:chat.messages.join('\n'), requestId:chat.requestId});
  chat=emptyChat();
  await detail(result.id);
  notify(ref(result.id)+' submitted');
}

function status(row) {
  if (user.role==='reviewer') return row.taskState;
  return row.outcome || row.state;
}
function queue() {
  return api(user.role==='approver'?'approvals':'cases');
}
async function list() {
  if (!user) return signIn('list');
  rows=await queue();
  filter='All';
  query='';
  showPage('list');
  main.innerHTML=`<section class="enter">
    <div class="kicker">${esc(user.dept || user.name)}</div>
    <div class="between heading"><h1>${queueLabel()}</h1><div class="row">${tool('list','reload','Refresh queue')}
    ${student()?`<button class="primary" data-do="home">${icon('chat')}Support chat</button>`:''}</div></div>
    <div class="stats"></div>
    <div class="panel register">
      <div class="between"><h2 id="count"></h2><label class="search">${icon('search',17)}<input type="search" placeholder="Search cases" aria-label="Search cases"></label></div>
      <div id="rows"></div>
    </div></section>`;
  renderStats();
  renderRows();
}
function renderStats() {
  const decisions=['approver','reviewer'].includes(user.role);
  const states=decisions?['Pending','Approved','Declined']:['Open','In review','Closed'];
  const symbols=decisions?['clock','tick','close']:['folder','clock','tick'];
  main.querySelector('.stats').innerHTML=states.map((state,i)=>`
    <button class="stat colour-${i}" data-do="filter" data-value="${state}">
      <span class="glyph">${icon(symbols[i],22)}</span>
      <span>${state}<strong>${rows.filter(r=>status(r)===state).length}</strong></span>
    </button>`).join('');
}
function renderRows() {
  const visible=rows.filter(r=>(filter==='All'||filter===status(r)) &&
    [ref(r.case_id||r.id),r.title,r.student,r.dept,r.request,r.priority].join(' ').toLowerCase().includes(query));
  main.querySelector('#count').textContent=filter+' ('+visible.length+')';
  main.querySelectorAll('.stat').forEach(b=>b.setAttribute('aria-pressed',b.dataset.value===filter));
  main.querySelector('#rows').innerHTML=visible.map(r=>`<button class="caseRow" data-do="${r.outcome?'review':'detail'}" data-value="${r.id}">
    ${r.total?ring(r.finished,r.total):`<span class="glyph">${icon('folder')}</span>`}
    <span class="grow"><small>${ref(r.case_id||r.id)} · ${esc(r.dept||r.student)}${r.created?' · '+date(r.created):''}</small>
    <strong>${esc(r.title||r.request)}</strong></span>
    <span class="row">${r.priority?badge(r.priority):''}${user.role==='reviewer' && r.state==='Closed'?badge('Closed'):''}${badge(status(r))}</span>${icon('arrow')}</button>`).join('') ||
    `<div class="empty">${icon('folder',32)}<p>${filter!=='All'||query?'No matches. Try another search or filter.':student()?'Your submitted requests will appear here.':'Your queue is clear.'}</p></div>`;
}

function heading(title,subtitle) {
  return `<button class="back" data-do="list">${icon('back')}${queueLabel()}</button>
    <div class="kicker">${esc(subtitle)}</div><h1 class="caseTitle">${esc(title)}</h1>`;
}
function startAction(action,label,value='') {
  return `<button class="ghost" data-do="action" data-value="${action}" data-key="${value}">${label} ${icon('arrow',16)}</button>`;
}
function reviewApproval(id) {
  selectedCase=rows.find(row=>row.id===id);
  showPage('approval');
  const a=selectedCase;
  main.innerHTML=`${heading('Approval request',ref(a.case_id)+' · '+a.dept)}
    <article class="panel">${badge(a.outcome)}<p class="preserve">${esc(a.request)}</p>
      ${a.note?`<strong>Decision note</strong><p>${esc(a.note)}</p>`:''}
    </article><div id="respond"></div>`;
  if(a.outcome==='Pending') actionPrompt('review');
}
function caseActions(c) {
  if(c.state==='Closed' || student()) return '';
  const options=[];
  const pending=c.tasks.some(t=>t.state==='Pending');
  if(user.role==='coordinator') {
    if(c.tasks.length<departments.length) options.push(startAction('route','Add a team'));
    options.push(startAction('priority','Change priority'),startAction('followup','Plan check-in'));
    if(!pending && c.followups.every(f=>f.completed)) options.push(startAction('close','Close case'));
  } else if(pending) {
    if(!c.approvals.length) options.push(startAction('approval','Request approval'));
    if(!c.approvals.some(a=>a.outcome==='Pending')) options.push(startAction('decide','Record decision'));
    else return '<p>Waiting for the authorisation decision.</p>';
  }
  return `<div class="row wrap caseActions">${options.join('')}</div>`;
}
async function detail(id) {
  const c=await api('cases/'+id);
  selectedCase=c;
  showPage('detail');
  const completed=c.tasks.filter(t=>t.state!=='Pending').length;
  main.innerHTML=`<section class="enter">
    ${heading(c.title,ref(id)+' · '+c.student+' · '+c.category)}
    <div class="row">${badge(c.priority)}${badge(c.state)}${tool('refresh','reload','Refresh case')}</div>
    ${caseActions(c)}<div id="respond"></div>
    <div class="columns">
      <div class="stack">
        <article class="panel"><div class="between"><h2>Request</h2><small>${date(c.created)}</small></div>
          <p class="preserve">${esc(c.details)}</p></article>
        <article class="panel"><div class="between"><h2>Team responses</h2>${c.tasks.length?ring(completed,c.tasks.length):''}</div>
          ${c.tasks.map(t=>`<div class="entry"><div class="between">${badge(t.dept)}${badge(t.state)}</div>
          <p>${esc(t.request)}</p>${t.reason?`<p class="quote">${esc(t.reason)}</p>`:''}</div>`).join('')||'<p>Awaiting coordinator review.</p>'}</article>
        ${c.approvals.length?`<article class="panel"><h2>Approvals</h2>${c.approvals.map(a=>`<div class="entry">
          <div class="between">${badge(a.dept)}${badge(a.outcome)}</div><p>${esc(a.request)}</p>
          ${a.note?`<p class="quote">${esc(a.note)}</p>`:''}</div>`).join('')}</article>`:''}
      </div>
      <div class="stack">
        ${c.followups.length?`<article class="panel"><h2>Return to study</h2>${c.followups.map(f=>`<div class="entry">
          <div class="row">${icon('calendar')}${esc(f.due)} ${badge(f.completed?'Completed':'Scheduled')}</div><p>${esc(f.plan)}</p>
          ${!f.completed&&user.role==='coordinator'?startAction('complete','Mark complete',f.id):''}</div>`).join('')}</article>`:''}
        ${c.events.length?`<article class="panel"><h2>Activity</h2><ol>${c.events.map(e=>`<li>${esc(e.message)}<small>${esc(e.name)} · ${date(e.created)}</small></li>`).join('')}</ol></article>`:''}
      </div>
    </div></section>`;
}
const prompts={
  route:['Which team can help?', 'What do you need them to do?', 'Send request', 'request'],
  priority:['Which priority should this case have?', '', 'Update priority'],
  followup:['When would you like to check in?', 'Describe the return-to-study plan…', 'Schedule check-in','plan'],
  complete:['Has this check-in taken place?', '', 'Confirm completion'],
  approval:['What needs authorisation?', 'Explain what the approver needs to decide…', 'Request approval','request'],
  review:['What’s your decision?', 'Add a note for the student and team…', 'Record decision','note'],
  decide:['What’s the team’s decision?', 'Explain your decision to the student…', 'Record decision','reason'],
  close:['How was this case resolved?', 'Share a resolution with the student…', 'Close case','reason']
};
function actionPrompt(name,key) {
  const [question,hint,label]=prompts[name];
  const options={
    route:departments.filter(d=>!selectedCase.tasks?.some(t=>t.dept===d)),
    priority:['Standard','Urgent'], review:['Approved','Declined'], decide:['Approved','Declined']
  }[name];
  task={name,key,options};
  const box=main.querySelector('#respond');
  main.querySelectorAll('.caseActions, .entry .ghost').forEach(control=>control.hidden=true);
  box.innerHTML=`<form class="panel response enter" id="reply">
    <div class="between"><div class="row">${orb}<h2>${question}</h2></div>${tool('cancel','close','Cancel')}</div>
    ${options?`<div class="choices">${options.map(option=>choice('select',option,option,false)).join('')}</div>`:''}
    ${name==='followup'?'<input aria-label="Check-in date" type="date" name="due" required>':''}
    ${hint?`<textarea name="text" maxlength="1000" required aria-label="${hint}" placeholder="${hint}"></textarea>`:''}
    <button class="primary" ${options?'disabled':''}>${label}${icon('arrow')}</button></form>`;
  box.scrollIntoView({block:'nearest'});
}
async function saveAction(form) {
  const {name,key,selection}=task;
  const data={};
  if (name==='complete') data.followup=key;
  if (name==='followup') data.due=form.get('due');
  if (name==='review') data.id=selectedCase.id;
  const optionKey={route:'dept',decide:'decision',review:'outcome',priority:'priority'}[name];
  if(optionKey) data[optionKey]=selection;
  if(prompts[name][3]) data[prompts[name][3]]=form.get('text');
  if(name==='review') {
    await api('approvals',data);
    await list();
  } else {
    await api('cases/'+selectedCase.id+'/'+name,data);
    await detail(selectedCase.id);
  }
  notify('Update saved');
}
async function authenticate(form) {
  await api('login',Object.fromEntries(form));
  user=(await api('me')).user;
  modal.close();
  if(!student()) chat=emptyChat();
  if(!student() || pendingLogin==='list') return list();
  home();
  if(pendingLogin==='submit') notify('Signed in. Review your plan and submit when ready.');
}
async function click(button) {
  const {do:action,value,key}=button.dataset;
  const id=Number(value);
  switch(action) {
    case 'retry': return init();
    case 'motion': toggleMotion(); navigation(); break;
    case 'home': return home();
    case 'list': return list();
    case 'signin': return signIn('home');
    case 'account':
      return dialog(user.name,`<p>${esc(user.dept||user.role)}</p><button class="ghost" data-do="logout">${icon('exit')}Sign out</button>`);
    case 'privacy':
      return dialog('Your conversation',`<p>The assistant processes your messages on this Mac. It uses Apple Intelligence when available and local rules otherwise.</p>
        <p>Only when you submit will your coordinator and the teams you choose receive your messages. Refreshing clears an unsent draft.</p>`);
    case 'reveal': {
      const input=modal.querySelector('[name=password]');
      input.type=input.type==='password'?'text':'password';
      button.title=input.type==='password'?'Show password':'Hide password';
      button.setAttribute('aria-label',button.title);
      break;
    }
    case 'dismiss': return modal.close();
    case 'logout':
      await api('logout',{});
      modal.close();
      user=selectedCase=rows=task=null;
      chat=emptyChat();
      return home();
    case 'reset':
      return dialog('Start a new chat?', '<p>This clears the unsent conversation.</p><button class="primary" data-do="clear">Start new chat</button>');
    case 'clear': modal.close(); chat=emptyChat(); return home();
    case 'starter': {
      const input=main.querySelector('textarea');
      if(!input.value.trim()) input.value=starters[id][2];
      else if(input.value.length+starters[id][2].length+1<=input.maxLength) input.value+='\n'+starters[id][2];
      chat.draft=input.value;
      sizeInput();
      input.focus();
      break;
    }
    case 'edit':
      chat={...emptyChat(),draft:[...chat.messages,chat.draft].filter(Boolean).join('\n'),
        overrides:chat.overrides,teamChoices:chat.teamChoices};
      home();
      main.querySelector('textarea').focus();
      break;
    case 'priority':
    case 'category':
    case 'team': {
      const p=chat.proposal;
      if(action==='team') {
        const team=departments[id];
        const selected=!p.needs.includes(team);
        chat.teamChoices.set(team,selected);
        p.needs=selected?[...p.needs,team]:p.needs.filter(t=>t!==team);
      } else {
        p[action]=value;
        chat.overrides[action]=value;
      }
      if(action==='priority') main.querySelector('.answer>p').textContent=p.question;
      main.querySelector('#options').innerHTML=planChoices();
      if(action==='category') main.querySelector('summary').focus();
      else main.querySelector(`[data-do="${action}"][data-value="${value}"]`)?.focus({preventScroll:true});
      break;
    }
    case 'submit': return submitCase();
    case 'filter': filter=filter===value?'All':value; renderRows(); break;
    case 'detail': return detail(id);
    case 'refresh': return detail(selectedCase.id);
    case 'review': return reviewApproval(id);
    case 'action': return actionPrompt(value,key);
    case 'cancel':
      if (page==='approval') return list();
      main.querySelector('#respond').replaceChildren();
      main.querySelectorAll('.caseActions, .entry .ghost').forEach(control=>control.hidden=false);
      break;
    case 'select':
      task.selection=value;
      button.parentNode.innerHTML=task.options.map(v=>choice('select',v,v,v===value)).join('');
      main.querySelector('#reply .primary').disabled=false;
      break;
  }
}
async function run(operation,button) {
  if (working) return;
  working=true;
  notice.textContent='';
  button?.classList.add('loading');
  try { await operation(); }
  catch (err) {
    const field=modal.querySelector('.error');
    if(modal.open && field) field.textContent=err.message;
    else notify(err.message);
  } finally {
    button?.classList.remove('loading');
    working=false;
  }
}
document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-do]');
  if (button?.dataset.do==='motion') return click(button);
  if(button) run(()=>click(button),button);
});
document.addEventListener('input',event=>{
  const field=event.target;
  if(field.name==='message') chat.draft=field.value;
  if(field.tagName==='TEXTAREA') sizeInput();
  if(field.type==='search') {query=field.value.toLowerCase().trim(); renderRows();}
});
document.addEventListener('keydown',event=>{
  if(event.target.name==='message' && event.key==='Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    event.target.form.requestSubmit();
  }
});
document.addEventListener('submit',event=>{
  event.preventDefault();
  const form=event.target, data=new FormData(form);
  run(async()=>{
    if(form.id==='login') return authenticate(data);
    if(form.id==='reply') return saveAction(data);
    const message=data.get('message').trim();
    if(message) return analyse(message);
  },form.querySelector('.primary'));
});
// Refresh only the visible queue. Never replace a case action or chat in progress.
let refreshing=false;
async function refreshQueue() {
  if (document.hidden || page!=='list' || working || refreshing || modal.open) return;
  refreshing=true;
  const previous=rows;
  try {
    const next=await queue();
    if (page!=='list' || working || rows!==previous || JSON.stringify(next)===JSON.stringify(previous)) return;
    rows=next;
    renderStats();
    renderRows();
    notify('Queue updated');
  } catch(error) {
    notify(error.message);
  } finally {
    refreshing=false;
  }
}
setInterval(refreshQueue,15000);
document.addEventListener('visibilitychange',refreshQueue);
async function init() {
  const config=await api('config');
  departments=config.departments;
  categories=config.caseTypes;
  user=config.user;
  await home();
}
init().catch(error=>{notify(error.message); main.innerHTML='<button class="primary" data-do="retry">Try again</button>';});

