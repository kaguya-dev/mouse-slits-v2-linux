// Config memory of the Clanm Mouse Slits V2 (Instant A825), as the vendor's Windows app lays it out.
// Used by index.html and, through module.exports, by the tests.
(function (root) {
  'use strict';

  const SIZE = 0x80;
  const BLOCK = 8; // the vendor never writes more than 8 bytes at a time

  // Vendor defaults (DeviceFeature.ini). Bytes 2..6 are the marker A5 + PID 1040 + VID 30fa: without
  // them the chip enumerates as 30fa:1201, which the vendor's Windows app does not recognize.
  const FACTORY = Uint8Array.from((
    '5a03a54010fa3010' + '0102030405000006' + '000000200868cdf2' + '003f0600f3ff0000' +
    '0002dfef5f0000ff' + '41fd10df00ffffff' + '1010ff3f00000000' + '0000090000000000' +
    '0000006201020304' + '0500000600000000' + '0000010203040500' + '0006000000000000' +
    '0102030405000006' + '0000000000000004' + '040408040c040900' + '000000a00f210802'
  ).match(/../g).map(h => parseInt(h, 16)));

  // K1..K6 -> slot in the button table at 0x08 ([KEYMAP] K1_MAP..K6_MAP, minus 1)
  const BUTTON_SLOTS = [0, 1, 2, 4, 3, 7];

  // DPI -> 5-bit code ([Chip] table). There is no code 11. DPI_GEAR_NUM=17, so 7200 is the top.
  const DPI_CODES = {
    200: 1, 400: 2, 600: 3, 800: 4, 1000: 5, 1200: 6, 1400: 7, 1600: 8, 1800: 9, 2000: 10,
    2400: 12, 3200: 13, 4000: 14, 4800: 15, 5600: 16, 6400: 17, 7200: 18
  };
  const CODE_TO_DPI = Object.fromEntries(Object.entries(DPI_CODES).map(([d, c]) => [c, +d]));

  const POLLING = { 125: 7, 250: 3, 500: 1, 1000: 0 };
  const LED_RESPONSE = 12, LED_OFF = 13;

  const hex2 = v => v.toString(16).padStart(2, '0');

  function decode(img) {
    const nibbles = [img[0x15] >> 4, img[0x15] & 15, img[0x16] >> 4, img[0x16] & 15, img[0x17] >> 4, img[0x17] & 15];
    const stages = nibbles.map((low, i) => {
      const rgb = [0, 1, 2].map(k => (15 - (img[0x20 + 3 * i + k] & 15)) * 17); // active-low
      return {
        dpi: CODE_TO_DPI[low | ((img[0x13] >> i) & 1) << 4] ?? null,
        color: '#' + rgb.map(hex2).join(''),
        enabled: !!((img[0x19] >> i) & 1)
      };
    });
    const b = img[0x1C];
    const low3 = (b >> 4) & 7, speed = b & 7;
    let mode = low3 + (img[0x33] & 0x80 ? 8 : 0);
    if (b & 8) mode = LED_RESPONSE;
    else if (mode === 0 && speed === 7) mode = LED_OFF;
    const poll = Object.keys(POLLING).find(hz => POLLING[hz] === img[0x1E]);
    return {
      buttons: BUTTON_SLOTS.map(s => img[0x08 + s] & 0x1F),
      stages,
      activeStage: img[0x18] & 7,
      pollingHz: poll ? +poll : null,
      led: { mode, speed, brightness: 7 - ((img[0x3F] >> 4) & 7), direction: (img[0x3A] >> 4) & 3 }
    };
  }

  function check(cfg) {
    if (!cfg.buttons.includes(1)) throw new Error('Pelo menos um botão precisa ser o clique esquerdo');
    if (!cfg.stages.some(s => s.enabled)) throw new Error('Pelo menos um estágio de DPI deve ficar ativo');
    if (!cfg.stages[cfg.activeStage]?.enabled) throw new Error('O estágio de DPI atual está desativado');
    cfg.stages.forEach(s => { if (!(s.dpi in DPI_CODES)) throw new Error('Valor de DPI inválido: ' + s.dpi); });
    if (!(cfg.pollingHz in POLLING)) throw new Error('Taxa USB inválida: ' + cfg.pollingHz);
  }

  // Returns a copy of img with cfg applied. Bits this app does not manage keep their value.
  function encode(img, cfg) {
    check(cfg);
    const out = Uint8Array.from(img);
    out.set(FACTORY.subarray(0x00, 0x07), 0x00); // signature, profile 1, USB identity
    cfg.buttons.forEach((code, i) => {
      const a = 0x08 + BUTTON_SLOTS[i];
      out[a] = (out[a] & 0xE0) | (code & 0x1F);
    });
    const codes = cfg.stages.map(s => DPI_CODES[s.dpi]);
    out[0x13] = (out[0x13] & 0xC0) | codes.reduce((m, c, i) => m | (c >> 4) << i, 0);
    for (let i = 0; i < 3; i++) out[0x15 + i] = (codes[2 * i] & 15) << 4 | (codes[2 * i + 1] & 15);
    out[0x18] = (out[0x18] & 0xF8) | cfg.activeStage;
    out[0x19] = (out[0x19] & 0xC0) | cfg.stages.reduce((m, s, i) => m | (s.enabled ? 1 << i : 0), 0);
    out[0x1E] = POLLING[cfg.pollingHz];
    cfg.stages.forEach((s, i) => {
      for (let k = 0; k < 3; k++) {
        const v = parseInt(s.color.slice(1 + 2 * k, 3 + 2 * k), 16);
        const a = 0x20 + 3 * i + k;
        out[a] = (out[a] & 0xF0) | (15 - (v >> 4));
      }
    });
    const { mode, brightness, direction } = cfg.led;
    let speed = Math.max(0, Math.min(7, cfg.led.speed));
    if (mode === LED_OFF) out[0x1C] = 0x87;
    else if (mode === LED_RESPONSE) out[0x1C] = 0x98 | speed;
    else {
      if (mode === 0 && speed === 7) speed = 6; // mode 0 at speed 7 means "off"
      out[0x1C] = 0x80 | (mode & 7) << 4 | speed;
    }
    out[0x33] = (out[0x33] & 0x7F) | (mode >= 8 && mode <= 11 ? 0x80 : 0);
    out[0x3A] = (out[0x3A] & 0xCF) | (direction & 3) << 4;
    out[0x3F] = (out[0x3F] & 0x8F) | (7 - Math.max(0, Math.min(7, brightness))) << 4;
    return out;
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));

  // transport: { set(Uint8Array(7)), get() -> value byte of feature report 7 }
  class SlitsMemory {
    constructor(transport) { this.t = transport; }

    cmd(op, index, addr, value, tail) {
      return this.t.set(Uint8Array.of(0x18, op, index, addr & 0xFF, addr >> 8, value, tail));
    }

    async readBlock(addr) {
      const out = new Uint8Array(BLOCK);
      for (let i = 0; i < BLOCK; i++) await this.cmd(0x03, i, addr, 0, BLOCK - 1);
      await wait(3);
      await this.cmd(0x00, 0, addr, 0, 0);
      for (let i = 0; i < BLOCK; i++) {
        await this.cmd(0x05, i, addr, 0, BLOCK - 1);
        await wait(2);
        out[i] = await this.t.get();
      }
      await this.cmd(0x00, 0, addr, 0, 0);
      return out;
    }

    async read() {
      const img = new Uint8Array(SIZE);
      for (let a = 0; a < SIZE; a += BLOCK) img.set(await this.readBlock(a), a);
      return img;
    }

    async writeBlock(addr, bytes) {
      for (let i = 0; i < BLOCK; i++) await this.cmd(0x03, i, addr, bytes[i], BLOCK - 1);
      await wait(5);
      await this.cmd(0x09, 0, addr, 0, BLOCK - 1);
      await wait(15);
      await this.cmd(0x00, 0, addr, 0, 0);
      await wait(5);
    }

    // Writes only the blocks that differ, checks each one, then makes the mouse load them.
    async write(wanted) {
      const current = await this.read();
      let blocks = 0;
      for (let a = 0; a < SIZE; a += BLOCK) {
        const want = wanted.slice(a, a + BLOCK);
        if (want.every((v, i) => v === current[a + i])) continue;
        await this.writeBlock(a, want);
        const got = await this.readBlock(a);
        if (!want.every((v, i) => v === got[i])) {
          throw new Error('o mouse não confirmou a gravação no endereço 0x' + hex2(a));
        }
        blocks++;
      }
      await this.cmd(0x10, 0, 0, 0, 0);
      await wait(10);
      await this.cmd(0x00, 0, 0, 0, 0);
      return blocks;
    }
  }

  const api = { SIZE, FACTORY, DPI_CODES, POLLING, decode, encode, SlitsMemory };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Slits = api;
})(typeof window !== 'undefined' ? window : globalThis);
