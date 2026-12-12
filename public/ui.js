const paths = {
  chat:'M20 15a4 4 0 0 1-4 4H9l-6 3 1.1-5A5 5 0 0 1 3 14V8a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5v6z M8 9h8m-8 4h5',
  folder:'M3 19V5a1 1 0 0 1 1-1h6l2 3h8a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z M3 10h18',
  arrow:'M5 12h14m-6-6 6 6-6 6',
  back:'M19 12H5m6-6-6 6 6 6',
  up:'M12 20V4m-7 7 7-7 7 7',
  diagonal:'M6 18 18 6M6 6h12v12',
  spark:'M10 3C9 9 8 10 2 11c6 1 7 2 8 9 1-7 2-8 8-9-6-1-7-2-8-8Z M19 2v5m-2.5-2.5h5 M19 16v5m-2.5-2.5h5',
  lock:'M6 10h12a2 2 0 0 1 2 2v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a2 2 0 0 1 2-2z M7 10V7a5 5 0 0 1 10 0v3m-5 5v2',
  pause:'M8 5v14M16 5v14',
  play:'M6 4v16l13-8z',
  plane:'m3 5 3-1 8 4 4-4q4-3 3 1l-4 6 3 8-2 2-5-7-5 4 .1 3-1 1-2-3-3-2 1-1 3 .1 4-5z',
  heart:'M20.4 5.8a5.5 5.5 0 0 0-8.4.6 5.5 5.5 0 0 0-8.4-.6C-1 11 6.5 16.8 12 21c5.5-4.2 13-10 8.4-15.2Z M6 12h3l1.5-2 2.5 5 1.5-3H18',
  wallet:'M20 8H5a2 2 0 0 1-.4-4l12-2v6 M3 6v12a2 2 0 0 0 2 2h15V8M21 12h-5a2 2 0 0 0 0 4h5Z',
  cap:'m2 9 10-5 10 5-10 5z M6 11v6q6 5 12 0v-6m4-2v7',
  home:'M3 11 12 3l9 8v9H3zm6 9v-7h6v7',
  family:'M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 5 0 0 1 14 0M16 4a4 4 0 0 1 0 8m2 3q4 .5 4 5',
  plus:'M5 12h14M12 5v14',
  close:'m6 6 12 12M6 18 18 6',
  tick:'m4 12 5 5L20 6',
  down:'m6 9 6 6 6-6',
  exit:'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  clock:'M21 12A9 9 0 1 1 3 12a9 9 0 1 1 18 0M12 7v5l3 2',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  reload:'M20 10A8 8 0 1 0 19 17M20 4v6h-6',
  calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',
  info:'M21 12A9 9 0 1 1 3 12a9 9 0 1 1 18 0M12 11v5m0-9v.25',
  edit:'m4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zm10-10 4 4',
  shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6z M8 12l3 3 5-6',
  eye:'M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0'
};
export function icon(name, size=19) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}
export const logo = `<svg class="mark" viewBox="0 0 54 42" aria-hidden="true" fill="none" stroke-linecap="round">
  <defs><linearGradient id="brand"><stop stop-color="#65cdff"/><stop offset=".49" stop-color="#818cff"/><stop offset="1" stop-color="#cf8cff"/></linearGradient></defs>
  <g stroke="url(#brand)" stroke-width="3.4">
    <path d="M3 24Q10 22 15 6Q27 36 39 6Q44 22 51 24M3 29Q27 22 51 29"/>
    <path d="M15 4V34M39 4V34" stroke="#9b99ff"/>
    <path d="M5 36Q27 28 49 36" stroke-width="2.3"/>
  </g>
  <path stroke="#97acff" stroke-width="1.7" d="M9 20v7m12-11v10m6-5v4m6-9v10m12-6v7"/>
</svg>`;
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const ref = id => 'CB-' + String(id).padStart(4,'0');
export const date = value => new Date(value.replace(' ','T')+'Z').toLocaleString('en-GB', {dateStyle:'medium',timeStyle:'short'});
export const badge = value => `<span class="badge ${esc(value.toLowerCase().split(' ')[0])}">${esc(value)}</span>`;
export function tool(action, symbol, label) {
  return `<button type="button" class="tool" data-do="${action}" aria-label="${label}" title="${label}">${icon(symbol)}</button>`;
}
export function choice(action,label,value,selected) {
  return `<button type="button" class="choice" data-do="${action}" data-value="${esc(value)}" aria-pressed="${selected}">${selected?icon('tick',15):''}${esc(label)}</button>`;
}
export function ring(done,total) {
  const fraction = total ? done/total : 0;
  return `<span class="ring" aria-label="${done} of ${total} responses"><svg viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="17"/><circle class="progress" cx="20" cy="20" r="17" pathLength="100" stroke-dasharray="${fraction*100} 100"/></svg>${done}/${total}</span>`;
}
export const orb = `<span class="orb">${icon('spark',22)}</span>`;
