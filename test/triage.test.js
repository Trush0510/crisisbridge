import test from 'node:test';
import assert from 'node:assert/strict';
import { assess } from '../triage.js';
import { database } from '../db.js';
import { app } from '../server.js';
import { once } from 'node:events';

const modelAnswer = {
  title:'Emergency fare request', category:'Travel', urgent:true, academics:false,
  international:true, finance:true, housing:false, wellbeing:false,
  rationale:'The journey is time sensitive.'
};

test('validated on-device output drives priority and team selection', async () => {
  const result = await assess('Can you look at my situation?', async () => modelAnswer);
  assert.equal(result.source, 'Apple Intelligence');
  assert.equal(result.priority, 'Urgent');
  assert.deepEqual(result.needs, ['International support', 'Student finance']);
  const urgent = await assess('My flight is tomorrow', async () => ({...modelAnswer,urgent:false}));
  assert.equal(urgent.priority,'Urgent');
});

test('unavailable or malformed models return an editable local assessment', async () => {
  const input = 'Family emergency. I need money to fly home tomorrow and will miss exams.';
  for (const classify of [async () => { throw Error('offline'); }, async () => ({...modelAnswer,finance:'yes'})]) {
    const result = await assess(input,classify);
    assert.equal(result.source,'Local rules');
    assert.equal(result.priority,'Urgent');
    assert.equal(result.category,'Family emergency');
    assert.deepEqual(result.needs,['Academic services','International support','Student finance']);
  }
  const normal = await assess('I need a deadline extension. It is not urgent.', async () => null);
  assert.equal(normal.priority, 'Standard');
  assert.match(normal.question,/deadline/);
});

test('preview is accessible before sign-in and creates no student record', async t => {
  const db = database(':memory:');
  const server = app(db,async () => modelAnswer).listen(0,'127.0.0.1');
  t.after(async () => {
    await new Promise(resolve=>server.close(resolve));
    db.close();
  });
  await once(server,'listening');
  const base = 'http://127.0.0.1:'+server.address().port;
  const post = (path,details) => fetch(base+'/api/'+path,{
    method:'POST',headers:{'Content-Type':'application/json', Origin:base},body:JSON.stringify({details})
  });
  assert.equal((await post('triage','')).status,400);
  assert.equal((await post('triage','A'.repeat(3001))).status,400);
  const result = await post('triage','Travel issue');
  assert.equal((await result.json()).source,'Apple Intelligence');
  assert.equal((await post('cases','Travel issue')).status,401);
  assert.equal(db.prepare('SELECT count(*) AS n FROM cases').get().n,0);
});
