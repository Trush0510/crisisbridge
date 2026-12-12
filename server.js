import { assess, prepareModel } from './triage.js';
import { caseTypes, installWorkflow } from './workflow.js';
import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { database, departments, hash, verify, transaction } from './db.js';

const assets = new Map(['index.html','app.js','style.css','scene.js','ui.js'].map(name => [name, readFileSync(new URL('./public/' + name, import.meta.url))]));
const digest = value => createHash('sha256').update(value).digest('hex');
function fail(status, message) { throw Object.assign(new Error(message), {status}); }
function field(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail(400, 'Check the length of your entries.');
  return value.trim();
}
async function body(req) {
  if (req.headers['content-type'] !== 'application/json') fail(415, 'JSON required.');
  let size = 0; const chunks = [];
  for await (const chunk of req) {
    size += chunk.length; if (size > 24000) fail(413, 'Request is too large.');
    chunks.push(chunk);
  }
  try { const data = JSON.parse(Buffer.concat(chunks)); if (data && typeof data === 'object' && !Array.isArray(data)) return data; }
  catch {}
  fail(400, 'Invalid request.');
}
export function app(db, classify) {
  installWorkflow(db);
  let nextTriage = 0;
  const dummy = hash(randomBytes(16).toString('hex'));
  let attempts = 0, windowEnd = 0;
  const event = (id,actor,message) => db.prepare('INSERT INTO events(case_id,actor,message) VALUES(?,?,?)').run(id,actor,message);
  function visible(user,id) {
    const c = db.prepare('SELECT c.*,u.name AS student FROM cases c JOIN users u ON u.id=c.owner WHERE c.id=?').get(id);
    if (user.role === 'approver') fail(403,'Use the approvals queue.');
    if (!c || (user.role === 'student' && c.owner !== user.id) || (user.role === 'reviewer' && !db.prepare('SELECT id FROM tasks WHERE case_id=? AND dept=?').get(id,user.dept))) fail(404,'Case unavailable.');
    return c;
  }
  return createServer(async (req,res) => {
    const path = req.url;
    const send = (code,data) => { res.writeHead(code, {'Content-Type':'application/json'}); res.end(JSON.stringify(data)); };
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    try {
      if (!['127.0.0.1','localhost'].includes((req.headers.host || '').split(':')[0])) fail(403,'Local access only.');
      const asset = path === '/' ? 'index.html' : path.slice(1);
      if (req.method === 'GET' && assets.has(asset)) {
        res.writeHead(200,{'Content-Type':{'index.html':'text/html; charset=utf-8','style.css':'text/css','app.js':'application/javascript','scene.js':'application/javascript','ui.js':'application/javascript'}[asset]});
        return res.end(assets.get(asset));
      }
      if (req.method === 'POST' && req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) fail(403,'Origin rejected.');
      const input = req.method === 'POST' ? await body(req) : {};
      if (path === '/api/triage' && req.method === 'POST') {
        const details = field(input.details, 3000);
        if (Date.now() < nextTriage) fail(429,'Please wait a moment and try again.');
        nextTriage = Date.now() + 600;
        return send(200, await assess(details, classify));
      }
      if (path === '/api/login' && req.method === 'POST') {
        if (Date.now() >= windowEnd) { attempts = 0; windowEnd = Date.now()+60000; }
        if (++attempts > 30) fail(429,'Try again in one minute.');
        const email = field(input.email,200).toLowerCase();
        const u = db.prepare('SELECT * FROM users WHERE email=?').get(email);
        if (!verify(field(input.password,256),u?.hash || dummy) || !u) fail(401,'Check your email and password.');
        const token = randomBytes(32).toString('hex');
        db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
        db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),u.id,Date.now()+8*3600000);
        res.setHeader('Set-Cookie','cb2='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800');
        return send(200,{ok:true});
      }
      const token = digest(/(?:^|; )cb2=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1] || '');
      const u = db.prepare('SELECT u.id,u.name,u.role,u.dept FROM users u JOIN sessions s ON s.user=u.id WHERE s.token=? AND s.expires>?').get(token,Date.now());
      if (req.method === 'GET' && path === '/api/config') return send(200,{departments,caseTypes,user:u || null});
      if (!u) fail(401,'Please sign in.');
      if (req.method === 'GET' && path === '/api/me') return send(200,{user:u,departments,caseTypes});
      if (req.method === 'POST' && path === '/api/logout') {
        db.prepare('DELETE FROM sessions WHERE token=?').run(token);
        res.setHeader('Set-Cookie','cb2=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict');
        return send(200,{ok:true});
      }
      if (path === '/api/approvals' && u.role === 'approver') {
        if (req.method === 'GET') return send(200,db.prepare('SELECT a.*,t.dept,t.case_id FROM approvals a JOIN tasks t ON t.id=a.task_id ORDER BY a.id DESC').all());
        if (req.method === 'POST') {
          if (!['Approved','Declined'].includes(input.outcome)) fail(400,'Choose a decision.');
          transaction(db,()=>{
            const row=db.prepare('SELECT t.case_id FROM approvals a JOIN tasks t ON t.id=a.task_id WHERE a.id=?').get(Number(input.id));
            if (!row) fail(404,'Approval unavailable.');
            if (!db.prepare("UPDATE approvals SET outcome=?,note=? WHERE id=? AND outcome='Pending'").run(input.outcome,field(input.note,1000),Number(input.id)).changes) fail(409,'Decision already recorded.');
            event(row.case_id,u.id,'Approval decision: '+input.outcome);
          });
          return send(200,{ok:true});
        }
      }
      if (path === '/api/cases' && req.method === 'GET') {
        const rows = db.prepare(`SELECT c.id,c.title,c.priority,c.state,c.created,u.name AS student,
          i.category, CASE WHEN ?='reviewer' THEN MAX(t.state) END AS taskState,
          COUNT(t.id) AS total, COUNT(CASE WHEN t.state!='Pending' THEN 1 END) AS finished
          FROM cases c JOIN users u ON u.id=c.owner LEFT JOIN intake i ON i.case_id=c.id
          LEFT JOIN tasks t ON t.case_id=c.id AND (?!='reviewer' OR t.dept=?)
          WHERE ?='coordinator' OR (?='student' AND c.owner=?) OR (?='reviewer' AND EXISTS(SELECT 1 FROM tasks t WHERE t.case_id=c.id AND t.dept=?)) GROUP BY c.id ORDER BY c.id DESC`).all(u.role,u.role,u.dept,u.role,u.role,u.id,u.role,u.dept);
        return send(200,rows);
      }
      if (path === '/api/cases' && req.method === 'POST') {
        if (u.role !== 'student') fail(403,'Student access required.');
        if (!['Standard','Urgent'].includes(input.priority)) fail(400,'Choose a priority.');
        const id = transaction(db, () => {
          if (input.requestId !== undefined) {
            if (!/^[a-f0-9-]{36}$/.test(input.requestId)) fail(400,'Invalid request identifier.');
            const existing = db.prepare('SELECT case_id FROM submissions WHERE owner=? AND token=?').get(u.id,input.requestId);
            if (existing) return existing.case_id;
          }
          const row = db.prepare('INSERT INTO cases(owner,title,details,priority) VALUES(?,?,?,?)').run(u.id,field(input.title,120),field(input.details,3000),input.priority);
          const id = Number(row.lastInsertRowid); event(id,u.id,'Submitted the support request');
          if (input.requestId) db.prepare('INSERT INTO submissions VALUES(?,?,?)').run(u.id,input.requestId,id);
          const needs=input.needs ?? [];
          if (!Array.isArray(needs) || needs.some(d=>!departments.includes(d))) fail(400,'Choose valid support teams.');
          const category=input.category ?? 'Other';
          if (!caseTypes.includes(category)) fail(400,'Choose a case category.');
          db.prepare('INSERT INTO intake VALUES(?,?)').run(id,category);
          for (const dept of new Set(needs)) {
            db.prepare('INSERT INTO tasks(case_id,dept,request) VALUES(?,?,?)').run(id,dept,'Review '+category.toLowerCase()+' support needs and record the outcome.');
            event(id,u.id,'Requested support from '+dept);
          }
          if(needs.length) db.prepare("UPDATE cases SET state='In review' WHERE id=?").run(id);
          return id;
        });
        return send(201,{id});
      }
      const match = /^\/api\/cases\/(\d+)(?:\/(route|decide|close|approval|followup|complete|priority))?$/.exec(path);
      if (!match) fail(404,'Page unavailable.');
      const id = Number(match[1]), action = match[2];
      const c = visible(u,id);
      if (req.method === 'GET' && !action) {
        const tasks = db.prepare("SELECT * FROM tasks WHERE case_id=? AND (?!='reviewer' OR dept=?) ORDER BY id").all(id,u.role,u.dept);
        const events = u.role === 'reviewer' ? [] : db.prepare('SELECT e.message,e.created,u.name FROM events e JOIN users u ON u.id=e.actor WHERE e.case_id=? ORDER BY e.id DESC').all(id);
        return send(200,{...c,tasks,events,category:db.prepare('SELECT category FROM intake WHERE case_id=?').get(id)?.category || 'Other',approvals:db.prepare("SELECT a.*,t.dept FROM approvals a JOIN tasks t ON t.id=a.task_id WHERE t.case_id=? AND (?!='reviewer' OR t.dept=?)").all(id,u.role,u.dept),followups:u.role==='reviewer'?[]:db.prepare('SELECT * FROM followups WHERE case_id=? ORDER BY due').all(id)});
      }
      if (req.method !== 'POST' || !action) fail(405,'Method unavailable.');
      transaction(db, () => {
        if (c.state === 'Closed') fail(409,'This case is closed.');
        if (action === 'priority') {
          if (u.role !== 'coordinator') fail(403,'Coordinator access required.');
          if (!['Standard','Urgent'].includes(input.priority)) fail(400,'Choose a priority.');
          db.prepare('UPDATE cases SET priority=? WHERE id=?').run(input.priority,id);
          event(id,u.id,'Set priority to ' + input.priority);
        } else if (action === 'approval') {
          if (u.role !== 'reviewer') fail(403,'Reviewer access required.');
          const task=db.prepare("SELECT id FROM tasks WHERE case_id=? AND dept=? AND state='Pending'").get(id,u.dept);
          if (!task || !db.prepare('INSERT INTO approvals(task_id,request) VALUES(?,?) ON CONFLICT DO NOTHING').run(task.id,field(input.request,1000)).changes) fail(409,'Approval unavailable or already requested.');
          event(id,u.id,'Submitted an approval request for '+u.dept);
        } else if (action === 'followup' || action === 'complete') {
          if (u.role !== 'coordinator') fail(403,'Coordinator access required.');
          if(action === 'followup'){
            if(!/^\d{4}-\d{2}-\d{2}$/.test(input.due) || !Number.isFinite(Date.parse(input.due)) || new Date(input.due).toISOString().slice(0,10)!==input.due) fail(400,'Choose a valid date.');
            db.prepare('INSERT INTO followups(case_id,due,plan) VALUES(?,?,?)').run(id,input.due,field(input.plan,1000));
          }else if(!db.prepare('UPDATE followups SET completed=1 WHERE id=? AND case_id=? AND completed=0').run(Number(input.followup),id).changes) fail(409,'Follow-up unavailable.');
          event(id,u.id,action==='complete'?'Completed return-to-study follow-up':'Scheduled return-to-study follow-up');
        } else if (action === 'route') {
          if (u.role !== 'coordinator') fail(403,'Coordinator access required.');
          if (!departments.includes(input.dept)) fail(400,'Choose a department.');
          const result = db.prepare('INSERT INTO tasks(case_id,dept,request) VALUES(?,?,?) ON CONFLICT(case_id,dept) DO NOTHING').run(id,input.dept,field(input.request,1000));
          if (!result.changes) fail(409,'That department already has a request.');
          db.prepare("UPDATE cases SET state='In review' WHERE id=?").run(id);
          event(id,u.id,'Requested a decision from ' + input.dept);
        } else if (action === 'decide') {
          if (u.role !== 'reviewer') fail(403,'Reviewer access required.');
          if (!['Approved','Declined'].includes(input.decision)) fail(400,'Choose a decision.');
          if(db.prepare("SELECT a.id FROM approvals a JOIN tasks t ON t.id=a.task_id WHERE t.case_id=? AND t.dept=? AND a.outcome='Pending'").get(id,u.dept)) fail(409,'Awaiting approval decision.');
          const result = db.prepare("UPDATE tasks SET state=?,reason=? WHERE case_id=? AND dept=? AND state='Pending'").run(input.decision,field(input.reason,1000),id,u.dept);
          if (!result.changes) fail(409,'Decision already recorded.');
          event(id,u.id,u.dept + ' recorded a decision: ' + input.decision);
        } else {
          if (u.role !== 'coordinator') fail(403,'Coordinator access required.');
          if (db.prepare("SELECT id FROM tasks WHERE case_id=? AND state='Pending'").get(id)) fail(409,'A department decision is still pending.');
          if(db.prepare('SELECT id FROM followups WHERE case_id=? AND completed=0').get(id)) fail(409,'Complete the scheduled follow-up first.');
          db.prepare("UPDATE cases SET state='Closed' WHERE id=?").run(id);
          event(id,u.id,'Closed case: ' + field(input.reason,1000));
        }
      });
      send(200,{ok:true});
    } catch (err) { if (!err.status) console.error(err); send(err.status || 500,{error:err.status ? err.message : 'Unexpected server error.'}); }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  prepareModel();
  const port = Number(process.env.PORT || 4174);
  app(database()).listen(port,'127.0.0.1',() => console.log('CrisisBridge running at http://127.0.0.1:' + port));
}
