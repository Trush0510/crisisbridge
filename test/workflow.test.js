import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { app } from '../server.js';
import { database,hash } from '../db.js';

test('case lifecycle, isolation and durable department decisions through the HTTP API',async t=>{
  const db=database(':memory:');
  const password='local-test-only';
  for(const [name,role,dept] of [['student','student',null],['other','student',null],['coordinator','coordinator',null],['finance','reviewer','Student finance'],['academic','reviewer','Academic services'],['approver','approver',null]]){
    db.prepare('INSERT INTO users(email,name,role,dept,hash) VALUES(?,?,?,?,?)').run(name,name,role,dept,hash(password));
  }
  const server=app(db);
  t.after(()=>db.close());
  const cookies={};
  async function call(actor,path,data,status=200){
    const req=Readable.from(data ? [Buffer.from(JSON.stringify(data))] : []);
    req.method=data?'POST':'GET';
    req.url='/api/'+path;
    req.headers={host:'localhost',cookie:cookies[actor] || '','content-type':'application/json'};
    const headers=new Map();
    let code,body;
    const res={
      setHeader(name,value){headers.set(name,value);},
      writeHead(value){code=value;},
      end(value){body=JSON.parse(value);}
    };
    await server.listeners('request')[0](req,res);
    assert.equal(code,status,path);
    if(headers.has('Set-Cookie'))cookies[actor]=headers.get('Set-Cookie').split(';')[0];
    return body;
  }
  await call('student','cases',null,401);
  for(const email of ['student','other','coordinator','finance','academic','approver'])await call(email,'login',{email,password});
  const {id}=await call('student','cases',{title:'Travel home',details:'I need help arranging leave.',priority:'Urgent'},201);
  const path='cases/'+id;
  await call('other',path,null,404);
  await call('finance',path,null,404);
  const route={dept:'Student finance',request:'Review emergency fare support'};
  await call('student',path+'/route',route,403);
  await call('coordinator',path+'/route',route);
  await call('coordinator',path+'/route',route,409);
  await call('academic',path,null,404);
  assert.equal((await call('finance','cases')).length,1);
  await call('coordinator',path+'/close',{reason:'Done'},409);
  const decision={decision:'Approved',reason:'Fare support granted'};
  await call('finance',path+'/decide',decision);
  await call('finance',path+'/decide',decision,409);
  assert.equal((await call('student',path)).tasks[0].reason,decision.reason);
  await call('coordinator',path+'/close',{reason:'Aarav has received the decision.'});
  const closed=await call('student',path);
  assert.equal(closed.state,'Closed');assert.equal(closed.events.length,4);
  await call('coordinator',path+'/route',{...route,dept:'Academic services'},409);
  const payload={requestId:crypto.randomUUID(),title:'Urgent journey',details:'Travel and emergency funding',priority:'Urgent',category:'Travel',needs:['Student finance','Academic services','Student finance']};
  const routed=await call('student','cases',payload,201);
  assert.deepEqual(await call('student','cases',payload,201), routed);
  assert.equal((await call('student','cases')).length,2);
  assert.equal((await call('student','cases'))[0].total,2);
  assert.equal((await call('finance','cases'))[0].total,1);
  const routedPath='cases/'+routed.id;
  await call('student',routedPath+'/priority',{priority:'Standard'},403);
  await call('coordinator',routedPath+'/priority',{priority:'Standard'});
  assert.equal((await call('student',routedPath)).priority,'Standard');
  assert.equal((await call('student',routedPath)).tasks.length,2);
  await call('finance',routedPath+'/approval',{request:'Authorise fare contribution'});
  const [approval]=await call('approver','approvals');
  assert.equal(approval.case_id,routed.id);
  await call('finance',routedPath+'/decide',decision,409);
  await call('approver','approvals',{id:approval.id,outcome:'Approved',note:'Contribution authorised'});
  assert.equal((await call('student',routedPath)).approvals[0].outcome,'Approved');
  await call('academic',routedPath+'/decide',decision);
  await call('finance',routedPath+'/decide',decision);
  await call('coordinator',routedPath+'/followup',{due:'2027-01-15',plan:'Review return to campus'});
  await call('coordinator',routedPath+'/close',{reason:'Resolved'},409);
  const [followup]=(await call('student',routedPath)).followups;
  await call('coordinator',routedPath+'/complete',{followup:followup.id});
  await call('coordinator',routedPath+'/close',{reason:'Returned to campus'});
  await call('student','logout',{});
  await call('student','cases',null,401);
});
