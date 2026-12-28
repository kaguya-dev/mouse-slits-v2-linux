// node --test "app/test/*.test.js"
const test = require('node:test');
const assert = require('node:assert');
const S = require('../build/slits-protocol.js');

// Behaves like the chip: staged bytes only reach memory on op 9.
class FakeChip {
  constructor(mem) { this.mem = Uint8Array.from(mem); this.buf = new Uint8Array(8); this.out = 0; this.commits = []; this.broken = false; }
  async set(p) {
    assert.equal(p.length, 7); assert.equal(p[0], 0x18);
    const [, op, i, lo, hi, v, n] = p; const a = lo | hi << 8;
    if (op === 3) this.buf[i] = v;
    if (op === 5) this.out = this.mem[a + i];
    if (op === 9) { assert.equal(n, 7); this.commits.push(a); if (!this.broken) this.mem.set(this.buf, a); }
  }
  async get() { return this.out; }
}
const hex = s => Uint8Array.from(s.match(/../g).map(h => parseInt(h, 16)));
// Read from real mice that app versions 1.0.x had damaged.
const DAMAGED_A = hex('5a030000000000100102030405000006000000200868cdf2013f0600f7ff00000002dfef5f0000ff41fd10df00ffffff1010ff3f000000000000c90000000030000000620102030405000006000000000000010203040500000600000000000001020304050000060000000000000004040408040c040900000000a00f210802');
const DAMAGED_B = hex('000000000000000001020305040600000000000000000000003f0300677f00000000000c0e01' + '00'.repeat(0x80 - 0x26));

test('factory image decodes to the vendor defaults', () => {
  const c = S.decode(S.FACTORY);
  assert.deepEqual(c.buttons, [1, 2, 3, 5, 4, 6]);
  assert.deepEqual(c.stages.map(s => s.dpi), [1200, 1600, 2400, 3200, 4800, 7200]);
  assert.ok(c.stages.every(s => s.enabled));
  assert.equal(c.pollingHz, 1000);
  assert.deepEqual(c.led, { mode: 7, speed: 3, brightness: 7, direction: 0 });
});
test('encoding what was decoded changes nothing', () => {
  assert.deepEqual(S.encode(S.FACTORY, S.decode(S.FACTORY)), S.FACTORY);
});
for (const [name, img] of [['A', DAMAGED_A], ['B', DAMAGED_B]]) {
  test('factory reset repairs damaged mouse ' + name, async () => {
    const chip = new FakeChip(img);
    await new S.SlitsMemory(chip).write(S.FACTORY);
    assert.deepEqual(chip.mem, S.FACTORY);
  });
}
test('every write keeps the USB identity', () => {
  const img = S.encode(DAMAGED_A, S.decode(S.FACTORY));
  assert.deepEqual([...img.slice(0, 7)], [0x5a, 3, 0xa5, 0x40, 0x10, 0xfa, 0x30]);
});
test('all DPI values, rates and LED modes round-trip', () => {
  const base = S.decode(S.FACTORY);
  for (const dpi of Object.keys(S.DPI_CODES).map(Number)) for (let i = 0; i < 6; i++) {
    const c = structuredClone(base); c.stages[i].dpi = dpi; c.activeStage = i;
    assert.deepEqual(S.decode(S.encode(S.FACTORY, c)), c);
  }
  for (const hz of [125, 250, 500, 1000]) {
    assert.equal(S.decode(S.encode(S.FACTORY, { ...base, pollingHz: hz })).pollingHz, hz);
  }
  for (let mode = 0; mode <= 13; mode++) for (let speed = 1; speed <= 7; speed++) for (const direction of [0, 1]) {
    const got = S.decode(S.encode(S.FACTORY, { ...base, led: { mode, speed, brightness: 5, direction } })).led;
    assert.equal(got.mode, mode, `mode ${mode} speed ${speed}`);
    assert.equal(got.brightness, 5); assert.equal(got.direction, direction);
  }
});
test('only changed blocks are written, and nothing when equal', async () => {
  const chip = new FakeChip(S.FACTORY); const m = new S.SlitsMemory(chip);
  assert.equal(await m.write(S.FACTORY), 0);
  const c = S.decode(S.FACTORY); c.pollingHz = 500;
  assert.equal(await m.write(S.encode(S.FACTORY, c)), 1);
  assert.deepEqual(chip.commits, [0x18]);
});
test('a write the mouse does not keep is an error', async () => {
  const chip = new FakeChip(DAMAGED_A); chip.broken = true;
  await assert.rejects(new S.SlitsMemory(chip).write(S.FACTORY), /não confirmou/);
  assert.equal(chip.commits.length, 1);
});
test('unsafe settings are refused', () => {
  const c = S.decode(S.FACTORY);
  assert.throws(() => S.encode(S.FACTORY, { ...c, buttons: [0, 2, 3, 5, 4, 6] }), /esquerdo/);
  assert.throws(() => S.encode(S.FACTORY, { ...c, stages: c.stages.map(s => ({ ...s, enabled: false })) }), /estágio/);
  assert.throws(() => S.encode(S.FACTORY, { ...c, stages: c.stages.map(s => ({ ...s, dpi: 12800 })) }), /inválido/);
});
