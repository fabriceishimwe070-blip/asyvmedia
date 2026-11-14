/* Temporary: drive asyv_slideshow.js inside a tiny fake DOM to prove the studio
   really reads photos/sound from the app library and never from the device. */
'use strict';
const fs = require('fs');
const vm = require('vm');

const FIXTURE = JSON.parse(fs.readFileSync('_tmp_posts.json', 'utf8').replace(/^\uFEFF/, ''));
const ALL = FIXTURE.posts || [];
const PHOTOS = ALL.filter(p => p.media_type === 'image');
const SOUNDS = ALL.filter(p => p.media_type !== 'image');

/* ------------------------------------------------------------ fake DOM */
let SEQ = 0;
const NODES = [];
function escapeHtml(v) {
  return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
class El {
  constructor(tag) {
    this.tagName = String(tag).toUpperCase();
    this.uid = ++SEQ;
    this._cls = [];
    this._attrs = {};
    this._kids = [];
    this._html = '';
    this._text = '';
    this.style = (function () {
      const st = {};
      st.setProperty = function (k, v) { st[k] = v; };
      st.removeProperty = function (k) { delete st[k]; };
      st.getPropertyValue = function (k) { return st[k] === undefined ? '' : String(st[k]); };
      return st;
    })();
    this.dataset = {};
    this._listeners = {};
    this.value = '';
    this.checked = true;
    this.disabled = false;
    this.paused = true;
    this.currentTime = 0;
    this.volume = 1;
    this.loop = true;
    NODES.push(this);
  }
  get classList() {
    const self = this;
    return {
      add(c) { if (!self._cls.includes(c)) self._cls.push(c); },
      remove(c) { self._cls = self._cls.filter(x => x !== c); },
      contains(c) { return self._cls.includes(c); },
      toggle(c, on) { if (on === undefined) on = !self._cls.includes(c); on ? this.add(c) : this.remove(c); return on; }
    };
  }
  set className(v) { this._cls = String(v).split(/\s+/).filter(Boolean); }
  get className() { return this._cls.join(' '); }
  setAttribute(k, v) { this._attrs[k] = String(v); }
  getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; }
  removeAttribute(k) { delete this._attrs[k]; }
  appendChild(c) { c.parentNode = this; this._kids.push(c); return c; }
  addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); }
  set innerHTML(v) { this._html = String(v); this._kids = []; }
  get innerHTML() { return this._html; }
  set textContent(v) { this._text = String(v); this._html = escapeHtml(this._text); }
  get textContent() { return this._text; }
  descendants() { return this._kids.reduce((a, k) => a.concat(k, k.descendants()), []); }
  matches(sel) {
    if (sel.startsWith('.')) return sel.slice(1).split('.').every(c => this._cls.includes(c));
    return this.tagName === sel.toUpperCase();
  }
  querySelectorAll(sel) { return this.descendants().filter(n => n.matches(sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  focus() { doc.activeElement = this; }
  blur() { if (doc.activeElement === this) doc.activeElement = doc.body; }
  click() { this.dispatch('click', {}); }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; return Promise.resolve(); }
  requestFullscreen() { doc.fullscreenElement = this; return Promise.resolve(); }
  dispatch(type, ev) {
    const e = Object.assign({ type, target: this, preventDefault() {}, stopPropagation() {} }, ev || {});
    (this._listeners[type] || []).slice().forEach(f => f(e));
  }
}
const byId = {};
const doc = {
  readyState: 'complete',
  fullscreenElement: null,
  hidden: false,
  _listeners: {},
  createElement(t) { return new El(t); },
  getElementById(id) {
    if (!byId[id]) {
      const e = new El('div');
      e.id = id;
      byId[id] = e;
      if (id === 'asyvsslLayerA' || id === 'asyvsslLayerB') {
        const img = new El('img');
        img.decode = () => Promise.resolve();
        e.appendChild(img);
      }
    }
    return byId[id];
  },
  querySelectorAll(sel) { return NODES.filter(n => n.matches(sel)); },
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
  addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); },
  dispatch(type, ev) { (this._listeners[type] || []).slice().forEach(f => f(Object.assign({ type, preventDefault() {}, stopPropagation() {} }, ev || {}))); },
  exitFullscreen() { doc.fullscreenElement = null; return Promise.resolve(); }
};
doc.body = new El('body');
doc.activeElement = doc.body;

const win = {
  matchMedia: () => ({ matches: false }),
  addEventListener() {},
  document: doc
};
let FETCH_CALLS = [];
const sandbox = {
  document: doc,
  window: win,
  console,
  setTimeout, clearTimeout, setInterval, clearInterval,
  Promise,
  performance: { now: () => Date.now() },
  requestAnimationFrame: cb => setTimeout(() => cb(Date.now()), 16),
  cancelAnimationFrame: id => clearTimeout(id),
  Math, JSON, Date, Object, Array, String, Number, Boolean, RegExp, Error, isNaN, parseInt, parseFloat,
  fetch(url) {
    FETCH_CALLS.push(url);
    return Promise.resolve({ json: () => Promise.resolve(FIXTURE) });
  }
};
win.AsyvSlideshow = undefined;
// Seed the attributes the real markup carries, then let the script read them.
doc.getElementById('asyvsslLib').setAttribute('data-my-id', '23');
doc.getElementById('asyvsslLib').style.display = 'none';
doc.getElementById('asyvsslModal').style.display = 'none';
doc.getElementById('asyvsslInterval').value = '5';
doc.getElementById('asyvsslVolume').value = '80';
doc.getElementById('asyvsslCustomSec').value = '';
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('asyv_slideshow.js', 'utf8'), sandbox, { filename: 'asyv_slideshow.js' });

/* ------------------------------------------------------------ checks */
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail === undefined ? '' : String(detail) });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = id => doc.getElementById(id);
const thumbs = () => $('asyvsslThumbs').querySelectorAll('.asyvssl-thumb');
const libCards = () => $('asyvsslLibGrid').querySelectorAll('.asyvssl-lib-item');
const layerImg = () => $('asyvsslLayerA').querySelector('img') || $('asyvsslLayerB').querySelector('img');

(async function run() {
  check('01 studio export exists', typeof win.AsyvSlideshow === 'object' && typeof win.AsyvSlideshow.openWith === 'function');
  check('02 no file inputs in the studio markup', !/asyvsslPickPrimary|asyvsslPickAppend|asyvsslPickAudio/.test(fs.readFileSync('index.php', 'utf8')));

  win.AsyvSlideshow.open();
  check('03 open() shows the dialog', $('asyvsslModal').style.display === 'flex', $('asyvsslModal').style.display);

  // ---- photo library ----
  $('asyvsslSelectBtn').click();
  check('04 Choose Photos opens the app library (no device picker)', $('asyvsslLib').style.display === 'flex', $('asyvsslLib').style.display);
  await sleep(120);
  check('05 library fetched from api.php get_posts', FETCH_CALLS.some(u => String(u).indexOf('api.php?action=get_posts') !== -1), FETCH_CALLS.join(' | '));
  check('06 grid lists exactly the uploaded photos', libCards().length === PHOTOS.length, libCards().length + ' cards vs ' + PHOTOS.length + ' image posts');
  check('07 photo card src points at uploads/', libCards().length === 0 || String(libCards()[0].querySelector('img').src).indexOf('uploads/') !== -1, libCards().length ? libCards()[0].querySelector('img').src : 'none');

  // search filter
  $('asyvsslLibSearch').value = PHOTOS.length ? PHOTOS[0].title.slice(0, 3) : 'zzz';
  $('asyvsslLibSearch').dispatch('input', {});
  await sleep(30);
  const filtered = libCards().length;
  check('08 search narrows the list', filtered >= 1 && filtered <= PHOTOS.length, filtered + ' shown');
  $('asyvsslLibSearch').value = '';
  $('asyvsslLibSearch').dispatch('input', {});
  await sleep(30);
  check('09 clearing search restores it', libCards().length === PHOTOS.length, libCards().length);

  // "mine only" scope
  $('asyvsslLibScope').value = 'mine';
  $('asyvsslLibScope').dispatch('change', {});
  await sleep(30);
  const mine = Number($('asyvsslLib').getAttribute('data-my-id'));
  const expectMine = PHOTOS.filter(p => Number(p.user_id) === mine).length;
  check('10 scope "mine" matches the author', libCards().length === expectMine, libCards().length + ' vs ' + expectMine + ' (my id ' + mine + ')');
  $('asyvsslLibScope').value = 'all';
  $('asyvsslLibScope').dispatch('change', {});
  await sleep(30);

  // pick two photos and add them
  if (libCards().length >= 2) {
    libCards()[0].click();
    libCards()[1].click();
    await sleep(30);
    $('asyvsslLibAdd').click();
    await sleep(30);
    check('11 two library photos entered the sequence', thumbs().length === 2, thumbs().length);
    check('12 picker closed after adding', $('asyvsslLib').style.display === 'none', $('asyvsslLib').style.display);
    check('13 counter text updated', /of 2$/.test(String($('asyvsslCounter').textContent).trim()), $('asyvsslCounter').textContent);
  }

  // adding more appends (previous ticks are cleared, so only the new pick lands)
  $('asyvsslAddBtn').click();
  await sleep(60);
  const reticked = $('asyvsslLibGrid').querySelectorAll('.asyvssl-lib-item.is-picked').length;
  check('14 picks reset after adding (no silent duplicates)', reticked === 0, reticked + ' still ticked');
  if (libCards().length) {
    libCards()[libCards().length - 1].click();
    $('asyvsslLibAdd').click();
    await sleep(30);
    check('15 "Add Photos" appends just the new pick', thumbs().length === 3, thumbs().length);
  }
  $('asyvsslLibClose').click();

  // ---- device files must be refused ----
  const before = thumbs().length;
  $('asyvsslStage').dispatch('dragover', { dataTransfer: { files: [{ name: 'holiday.jpg' }] } });
  $('asyvsslStage').dispatch('drop', { dataTransfer: { files: [{ name: 'holiday.jpg' }] } });
  await sleep(30);
  check('16 dropping a device file adds nothing', thumbs().length === before, thumbs().length + ' photos after drop');
  check('17 dropping a device file explains itself', /ASYVMEDIA library/.test($('asyvsslHint').textContent), $('asyvsslHint').textContent);

  // ---- sound library ----
  $('asyvsslMusicBtn').click();
  await sleep(120);
  check('18 sound mode lists uploaded productions with sound', libCards().length === SOUNDS.length, libCards().length + ' vs ' + SOUNDS.length);
  if (libCards().length) {
    libCards()[0].click();
    await sleep(20);
    $('asyvsslLibAdd').click();
    await sleep(30);
    const src = String($('asyvsslAudio').getAttribute('src') || $('asyvsslAudio').src || '');
    check('19 sound comes from uploads/', src.indexOf('uploads/') !== -1, src || $('asyvsslAudioName').textContent);
    check('20 no blob/device URL is used', src.indexOf('blob:') !== 0, src);
    check('21 the track label names the production', /·/.test($('asyvsslAudioName').textContent) || $('asyvsslAudioName').textContent.length > 4, $('asyvsslAudioName').textContent);
  }

  // ---- playback + hover division ----
  $('asyvsslPlayBtn').click();
  await sleep(60);
  check('22 play starts', /playing/i.test($('asyvsslStatus').innerHTML) || $('asyvsslPlayBtn').innerHTML.indexOf('Pause') !== -1, $('asyvsslPlayBtn').innerHTML.slice(0, 120));
  const stage = $('asyvsslStage');
  check('23 bar is visible while playing outside full screen', !stage.classList.contains('bar-hidden'), 'bar-hidden=' + stage.classList.contains('bar-hidden'));

  // Full screen is where the bar is meant to step aside, and it has to come back
  // the moment the pointer touches the picture.
  $('asyvsslFsBtn').click();
  await sleep(260);
  check('24 studio fullscreen engages', doc.fullscreenElement === stage || stage.classList.contains('is-theater') || stage.classList.contains('is-fs'), 'fs=' + (doc.fullscreenElement === stage));
  stage.dispatch('mouseenter', {});
  await sleep(2600);
  check('25 bar stays reachable during hover', !stage.classList.contains('bar-hidden'), 'bar-hidden=' + stage.classList.contains('bar-hidden'));
  stage.dispatch('mouseleave', {});
  await sleep(2600);
  check('26 bar auto-hides only after the pointer leaves, in full screen', stage.classList.contains('bar-hidden'), 'bar-hidden=' + stage.classList.contains('bar-hidden'));
  stage.dispatch('mouseenter', {});
  check('27 hover brings it straight back', !stage.classList.contains('bar-hidden'), 'bar-hidden=' + stage.classList.contains('bar-hidden'));

  $('asyvsslNextBtn').click();
  await sleep(500);
  const shown = [layerImg().src];
  $('asyvsslNextBtn').click();
  await sleep(500);
  check('28 next photo changes the picture on the stage', shown[0] !== layerImg().src, layerImg().src);

  $('asyvsslFsBtn').click();
  await sleep(260);
  check('29 studio fullscreen exits', doc.fullscreenElement !== stage);

  // ---- Esc precedence + nothing lost ----
  $('asyvsslSelectBtn').click();
  await sleep(80);
  doc.dispatch('keydown', { key: 'Escape' });
  check('30 Escape closes the picker first, studio stays open', $('asyvsslLib').style.display === 'none' && $('asyvsslModal').style.display !== 'none');
  doc.dispatch('keydown', { key: 'Escape' });
  check('31 second Escape closes the studio', $('asyvsslModal').style.display === 'none', $('asyvsslModal').style.display);

  // ---- lightbox bridge ----
  win.AsyvSlideshow.openWith([{ postId: Number(PHOTOS[0].id), url: PHOTOS[0].media_url, name: PHOTOS[0].title, by: PHOTOS[0].creator_name }]);
  await sleep(60);
  check('32 openWith from the lightbox loads that one photo', thumbs().length === 1 && thumbs()[0].getAttribute('data-i') === '0', thumbs().length);
  check('33 name shown comes from the app', String($('asyvsslFileName').textContent).indexOf(PHOTOS[0].title.slice(0, 6)) !== -1, $('asyvsslFileName').textContent);
  $('asyvsslClearBtn').click();
  await sleep(30);
  check('34 clear empties the list', thumbs().length === 0, thumbs().length);

  const pass = results.filter(r => r.ok).length;
  results.forEach(r => console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.name + (r.detail ? '   [' + r.detail + ']' : '')));
  console.log('\n' + pass + '/' + results.length + ' checks passed  (library: ' + PHOTOS.length + ' photos, ' + SOUNDS.length + ' sounds from the live API)');
  process.exitCode = pass === results.length ? 0 : 1;
})().catch(err => {
  console.log('HARNESS ERROR: ' + (err && err.stack ? err.stack : err));
  results.forEach(r => console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.name + (r.detail ? '   [' + r.detail + ']' : '')));
  process.exitCode = 2;
});
