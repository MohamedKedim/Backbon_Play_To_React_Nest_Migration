// Golden contract test: prove NestJS's POST /api/tasks output is
// indistinguishable from Play's. Creates one task through each backend and
// asserts identical JSON structure, types, and timestamp format.
//
// Usage (both backends must be running):
//   PLAY=http://localhost:9000 NEST=http://localhost:3000 node test/contract.mjs
//
// Exits non-zero on any mismatch.

const PLAY = process.env.PLAY ?? 'http://localhost:9000';
const NEST = process.env.NEST ?? 'http://localhost:3000';

// Java Instant.toString(): 'Z' suffix, optional fraction in 1..9 digits.
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?Z$/;

let failures = 0;
const check = (name, cond) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}: ${name}`);
  if (!cond) failures++;
};

async function post(base, body) {
  const res = await fetch(`${base}/api/tasks`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json() };
}

async function del(base, id) {
  await fetch(`${base}/api/tasks/${id}`, { method: 'DELETE' }).catch(() => {});
}

function shape(o) {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v]).sort());
}

const play = await post(PLAY, { title: 'contract-play' });
const nest = await post(NEST, { title: 'contract-nest' });

check('Play create returns 201', play.status === 201);
check('Nest create returns 201', nest.status === 201);

check('same key set + types',
  JSON.stringify(shape(play.json)) === JSON.stringify(shape(nest.json)));
console.log('  play shape:', JSON.stringify(shape(play.json)));
console.log('  nest shape:', JSON.stringify(shape(nest.json)));

check('id is a number (both)',
  typeof play.json.id === 'number' && typeof nest.json.id === 'number');
check('status defaults to TODO (both)',
  play.json.status === 'TODO' && nest.json.status === 'TODO');
check('Play createdAt matches ISO_INSTANT', ISO_INSTANT.test(play.json.createdAt));
check('Nest createdAt matches ISO_INSTANT', ISO_INSTANT.test(nest.json.createdAt));
check('Play updatedAt matches ISO_INSTANT', ISO_INSTANT.test(play.json.updatedAt));
check('Nest updatedAt matches ISO_INSTANT', ISO_INSTANT.test(nest.json.updatedAt));

// Validation parity: identical 400 body shape from both backends.
const playErr = await post(PLAY, { title: '' });
const nestErr = await post(NEST, { title: '' });
check('Play empty-title → 400', playErr.status === 400);
check('Nest empty-title → 400', nestErr.status === 400);
check('identical error body',
  JSON.stringify(playErr.json) === JSON.stringify(nestErr.json));
console.log('  play error:', JSON.stringify(playErr.json));
console.log('  nest error:', JSON.stringify(nestErr.json));

// Clean up both rows via Play (which owns DELETE).
await del(PLAY, play.json.id);
await del(PLAY, nest.json.id);

console.log(failures === 0 ? '\nALL CONTRACT CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
