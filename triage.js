import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { departments } from './db.js';
import { caseTypes } from './workflow.js';

const flags = ['academics', 'international', 'finance', 'wellbeing', 'housing'];
const signals = [
  /\b(exams?|lectures?|academic|classes|class|deadlines?|extensions?|assignments?|absence|leave of absence|study|coursework|dissertation|seminars?|assessments?)\b/i,
  /\b(visa\w*|passport\w*|travel\w*|flights?|fly|flying|abroad|immigration|border|embassy|overseas|go home|return home)\b/i,
  /\b(pay\w*|fund\w*|tuition|money|costs?|fees?|financial\w*|afford\w*|budget|fare|broke|rent|cash|loan\w*|hardship|bills?)\b/i,
  /\b(mental|wellbeing|overwhelmed|stress\w*|anxi\w*|afraid|lonely|panic\w*|grie\w*|counsell?\w*|distress\w*|depress\w*|struggling|scared|unsafe|suicid\w*|self[- ]harm)\b/i,
  /\b(housing|accommodation|evict\w*|rent|landlord|homeless\w*|halls?|tenan\w*|dorm|shelter|place to stay|nowhere to (stay|sleep|go))\b/i
];
const critical = /\b(urgently?|urgent|emergenc\w*|tonight|today|tomorrow|immediately|asap|right now|stranded|unsafe|in danger|homeless|nowhere to (stay|sleep|go)|evicted|suicid\w*|self[- ]harm|within (24|48) hours|in \d+ hours?)\b/i;

function categoryFor(text, teams) {
  if (/\b(died|death|bereavement|funeral|passed away|grief)\b/i.test(text)) return 'Bereavement';
  if (/\b(family|mum|mom|mother|dad|father|parent|brother|sister|grandparent)\b/i.test(text)) return 'Family emergency';
  if (/\b(medical|sick|ill|hospital\w*|injur\w*|surgery|health)\b/i.test(text)) return 'Medical';
  if (/passport/i.test(text)) return 'Passport';
  if (teams[4]) return 'Accommodation';
  if (teams[1]) return 'Travel';
  if (teams[2]) return 'Financial';
  return 'Other';
}

function fallback(text) {
  const teams = signals.map(pattern => pattern.test(text));
  const category = categoryFor(text, teams);
  if (['Bereavement', 'Medical'].includes(category)) teams[3] = true;
  const title = category === 'Other' ? (teams[0] ? 'Academic support' : teams[3] ? 'Wellbeing support' : 'Student support request') : category + ' support';
  return { title, category, urgent: false, needs: departments.filter((_,i) => teams[i]), source: 'Local rules' };
}

function parseAssessment(value) {
  if (!caseTypes.includes(value?.category) || typeof value.urgent !== 'boolean' ||
      !flags.every(key => typeof value[key] === 'boolean') ||
      typeof value.title !== 'string' || !value.title.trim() || typeof value.rationale !== 'string') {
    throw Error('Incomplete assessment');
  }
  return {
    title: value.title.trim().slice(0,120), category: value.category, urgent: value.urgent,
    needs: departments.filter((_,i) => value[flags[i]]), source: 'Apple Intelligence',
    rationale: value.rationale.trim().slice(0,250)
  };
}

function execute(binary, args, input, timeout) {
  return new Promise((resolve, reject) => {
    const child = execFile(binary, args, {timeout, maxBuffer: 65536}, (error, output) => {
      if (error) reject(error);
      else resolve(output);
    });
    child.stdin.on('error', reject);
    child.stdin.end(input);
  });
}

let compiler;
async function buildModel() {
  const dir = mkdtempSync(join(tmpdir(), 'crisisbridge-'));
  process.once('exit', () => rmSync(dir, {force:true,recursive:true}));
  const binary = join(dir, 'assess');
  const source = fileURLToPath(new URL('./Triage.swift', import.meta.url));
  await execute('/usr/bin/swiftc', ['-parse-as-library', '-module-cache-path', join(dir,'modules'), source, '-o', binary], '', 60000);
  return binary;
}

export function prepareModel() {
  if (process.platform !== 'darwin' || process.env.CRISISBRIDGE_RULES_ONLY === '1') return Promise.resolve(null);
  compiler ??= buildModel().catch(() => null);
  return compiler;
}

let busy = false;
async function infer(text) {
  if (busy) return null;
  busy = true;
  try {
    const binary = await prepareModel();
    if (!binary) return null;
    return JSON.parse(await execute(binary, [], text, 18000));
  } finally {
    busy = false;
  }
}

function followUp(text, needs) {
  if (!needs.length) return 'What would help most right now? You can also send this directly to your coordinator.';
  if (!/\b(today|tonight|tomorrow|within|next|yesterday|now|this week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\d/i.test(text)) {
    return 'Is there a date or deadline the team should know about?';
  }
  if (needs.includes('Academic services') && !/\b(module|course|semester|maths|biology|chemistry|physics)\b/i.test(text)) {
    return 'Which course or module will be affected?';
  }
  if (needs.includes('Student finance') && !/[£$€]|\bpounds\b/i.test(text)) {
    return 'Do you know roughly how much funding would help?';
  }
  return 'Is there anything else you’d like the team to know before you submit?';
}

export async function assess(text, classify = infer) {
  let result;
  try {
    result = parseAssessment(await classify(text));
  } catch {
    result = fallback(text);
  }
  const timeSensitive = critical.test(text.replace(/\b(not|no|isn't|isn’t) (an? )?(urgent|emergency)\b/gi,''));
  const urgent = timeSensitive || result.urgent;
  const rationale = timeSensitive ? 'I’ve flagged this as urgent because timing may be critical.'
    : result.rationale || 'You can change the priority or teams before submitting.';
  return {
    title: result.title, category: result.category, priority: urgent ? 'Urgent' : 'Standard',
    needs: result.needs, source: result.source, rationale, question: followUp(text, result.needs)
  };
}
