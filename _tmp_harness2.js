/* Temporary: run the lightbox full-screen code exactly as it ships inside
   index.php against a small fake DOM, and assert the photo stage really
   responds (native fullscreen, fallback, label, bridge to the studio). */
'use strict';
const fs = require('fs');
const vm = require('vm');

const php = fs.readFileSync('index.php', 'utf8');
const A = php.indexOf('// ------------------------------------------------------------ full screen');
const B = php.indexOf('    async function loadPostComments');
if (A < 0 || B < 0 || B <= A) { console.log('MARKERS NOT FOUND - cannot verify'); process.exit(2); }
const BLOCK = php.slice(A, B);
console.log('extracted ' + BLOCK.split(/\r?\n/).length + ' lines of lightbox code');

/* ---------------- tiny fake DOM ---------------- */
function escapeHtml(v) { return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
class El {
  constructor(tag, cls) {
    this.tagName = String(tag).toUpperCase();
    this._cls = (cls || '').split(/\s+/).filter(Boolean);
    this._attrs = {}; this._kids = []; this._html = ''; this._text = '';
    this.style = {}; this._listeners = {}; this.value = ''; this.disabled = false;
  }
  get classList() {
    const s = this;
    return {
      add(c) { if (!s._cls.includes(c)) s._cls.push(c); },
      remove(c) { s._cls = s._cls.filter(x => x !== c); },
      contains(c) { return s._cls.includes(c); },
      toggle(c, on) { if (on === undefined) on = !s._cls.includes(c); on ? this.add(c) : this.remove(c); return on; }
    };
  }
  setAttribute(k, v) { this._attrs[k] = String(v); }
  getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; }
  appendChild(c) { this._kids.push(c); return c; }
  addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); }
  set innerHTML(v) { this._html = String(v); this._kids = []; }
  get innerHTML() { return this._html; }
  set textContent(v) { this._text = String(v); this._html = escapeHtml(this._text); }
  get textContent() { return this._text; }
  descendants() { return this._kids.reduce((a, k) => a.concat(k, k.descendants()), []); }
  matches(sel) { return sel[0] === '.' ? this._cls.includes(sel.slice(1)) : this.tagName === sel.toUpperCase(); }
  querySelectorAll(sel) { return this.descendants().filter(n => n.matches(sel)); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
const els = {
  lightboxPhotoStage: new El('div', 'asyv-photo-stage'),
  lightboxPhotoImg: new El('img'),
  lightboxPhotoFsBtn: new El('button', 'icon-button'),
  lightboxPhotoFsExit: new El('button', 'asyv-photo-fs-exit'),
  photoLightboxModal: new El('div', 'modal-backdrop')
};
els.lightboxPhotoFsBtn.appendChild(new El('span', 'asyv-photo-fs-label'));
els.lightboxPhotoStage.appendChild(els.lightboxPhotoImg);
els.lightboxPhotoStage.appendChild(els.lightboxPhotoFsBtn); // button lives inside the stage
const doc = {
  fullscreenElement: null,
  _listeners: {},
  getElementById(id) { return els[id] || null; },
  addEventListener(t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); },
  dispatch(t, ev) { (this._listeners[t] || []).slice().forEach(f => f(Object.assign({ type: t, preventDefault() {} }, ev || {}))); }
};
let OPENED = null;
const win = { AsyvSlideshow: { openWith(list) { OPENED = list; } } };

const sandbox = {
  document: doc, window: win, console, setTimeout, clearTimeout, Promise,
  Object, Array, String, Number, Boolean, Math, JSON, RegExp, Error
};
vm.createContext(sandbox);
// Expose the shipped helpers so the harness can drive them with a post object.
vm.runInContext('window.__make = function (post) { return (function (activePhotoPost) {\n' + BLOCK + '\nreturn { lightboxPhotoFullscreen: lightboxPhotoFullscreen, lightboxExitPhotoFullscreen: lightboxExitPhotoFullscreen, lightboxPhotoIsFullscreen: lightboxPhotoIsFullscreen, syncPhotoFsLabel: syncPhotoFsLabel, playPhotoInSlideshow: playPhotoInSlideshow };})(post); };', sandbox);

const results = [];
function check(name, ok, detail) { results.push({ name, ok: !!ok, detail: detail === undefined ? '' : String(detail) }); }
const label = () => els.lightboxPhotoFsBtn.querySelector('.asyv-photo-fs-label').textContent;
const stage = els.lightboxPhotoStage;

(async function () {
  const post = { id: 171, media_url: 'uploads/images/media_demo.png', title: 'Kigali night', creator_name: 'ISHIMWE FABRICE' };

  // --- 1. native fullscreen path ---
  let requested = 0, exited = 0;
  stage.requestFullscreen = function () { requested++; doc.fullscreenElement = stage; return Promise.resolve(); };
  doc.exitFullscreen = function () { exited++; doc.fullscreenElement = null; return Promise.resolve(); };
  let t = vm.runInContext('window.__make(' + JSON.stringify(post) + ')', sandbox);
  t.lightboxPhotoFullscreen();
  await new Promise(r => setTimeout(r, 20));
  check('01 Full Screen button requests native fullscreen on the photo stage', requested === 1 && doc.fullscreenElement === stage, 'requested=' + requested);
  check('02 label flips to Exit Full Screen', label() === 'Exit Full Screen', label());
  check('03 button is marked active', els.lightboxPhotoFsBtn.classList.contains('is-active'));
  check('04 isFullscreen reports true', t.lightboxPhotoIsFullscreen() === true);
  t.lightboxPhotoFullscreen();
  await new Promise(r => setTimeout(r, 20));
  check('05 pressing it again leaves fullscreen', exited === 1 && doc.fullscreenElement === null, 'exited=' + exited);
  check('06 label returns to Full Screen', label() === 'Full Screen', label());

  // --- 2. browser without the API: fallback must still fill the screen ---
  stage.requestFullscreen = undefined;
  t = vm.runInContext('window.__make(' + JSON.stringify(post) + ')', sandbox);
  t.lightboxPhotoFullscreen();
  await new Promise(r => setTimeout(r, 20));
  check('07 fallback pins the stage when the API is missing', stage.classList.contains('is-fs'), 'is-fs=' + stage.classList.contains('is-fs'));
  check('08 fallback is reported as fullscreen', t.lightboxPhotoIsFullscreen() === true);
  t.lightboxExitPhotoFullscreen();
  check('09 fallback can be left again', !stage.classList.contains('is-fs') && !t.lightboxPhotoIsFullscreen());

  // --- 3. browser refuses the request (iframe / gesture policy) ---
  stage.requestFullscreen = function () { return Promise.reject(new Error('not allowed')); };
  doc.fullscreenElement = null;
  t = vm.runInContext('window.__make(' + JSON.stringify(post) + ')', sandbox);
  t.lightboxPhotoFullscreen();
  await new Promise(r => setTimeout(r, 40));
  check('10 a refused request still falls back to the pinned stage', stage.classList.contains('is-fs') || doc.fullscreenElement === stage, 'is-fs=' + stage.classList.contains('is-fs'));
  t.lightboxExitPhotoFullscreen();

  // --- 4. fullscreenchange keeps the label honest ---
  check('11 fullscreenchange listener registered', (doc._listeners.fullscreenchange || []).length > 0, (doc._listeners.fullscreenchange || []).length + ' handler(s)');
  stage.requestFullscreen = function () { doc.fullscreenElement = stage; return Promise.resolve(); };
  t = vm.runInContext('window.__make(' + JSON.stringify(post) + ')', sandbox);
  t.lightboxPhotoFullscreen();
  await new Promise(r => setTimeout(r, 20));
  doc.fullscreenElement = null;                     // the user pressed Esc in the browser chrome
  doc.dispatch('fullscreenchange', {});
  check('12 label follows the browser when Esc leaves fullscreen', label() === 'Full Screen' && !els.lightboxPhotoFsBtn.classList.contains('is-active'), label());

  // --- 5. bridge to the Slideshow Studio (library photo, no device file) ---
  OPENED = null;
  t = vm.runInContext('window.__make(' + JSON.stringify(post) + ')', sandbox);
  t.playPhotoInSlideshow();
  check('13 Slideshow button opens the studio with this photo', Array.isArray(OPENED) && OPENED.length === 1, OPENED ? OPENED.length : 'not called');
  check('14 the picture handed over is the app URL', OPENED && OPENED[0].url === post.media_url, OPENED && OPENED[0].url);
  check('15 name and creator travel with it', OPENED && OPENED[0].name === post.title && OPENED && OPENED[0].by === post.creator_name, OPENED && OPENED[0].name + ' / ' + OPENED && OPENED[0].by);
  check('16 nothing device-local is passed', OPENED && String(OPENED[0].url).indexOf('blob:') !== 0 && String(OPENED[0].url).indexOf('file:') !== 0, OPENED && OPENED[0].url);

  // --- 7. static markup / CSS guarantees ----
  const html = php;
  check('17 the photo lives in an id-tagged stage', /id="lightboxPhotoStage"/.test(html));
  check('18 an exit control sits inside that stage', html.indexOf('id="lightboxPhotoFsExit"') > html.indexOf('id="lightboxPhotoStage"') && html.indexOf('id="lightboxPhotoFsExit"') < html.indexOf('<div style="padding: 16px 20px; background: var(--bg-card); border-top'));
  check('19 fullscreen CSS lets the picture fill the screen', /#lightboxPhotoStage:fullscreen #lightboxPhotoImg/.test(html) && /max-height: calc\(100vh/.test(html));
  check('20 fallback CSS exists for browsers without the API', /#lightboxPhotoStage\.is-fs \{\s*\r?\n\s*position: fixed;/.test(html));
  check('21 Escape leaves fullscreen before closing the lightbox', /if \(lightboxPhotoIsFullscreen\(\)\) \{ lightboxExitPhotoFullscreen\(\); return; \}/.test(html));
  check('22 the lightbox still keeps like, dislike, comment, download, flowers', ['lightboxLikeBtn', 'lightboxDislikeBtn', 'lightboxCommentInput', 'downloadFromLightbox(this)', 'openLightboxFlowers()'].every(s => html.indexOf(s) !== -1));
  check('23 the studio keeps all five transitions', ['a-fade-in', 'a-wave-in', 'a-up-in', 'a-left-in', 'a-zoom-in'].every(s => fs.readFileSync('asyv_slideshow.css', 'utf8').indexOf(s) !== -1));

  const pass = results.filter(r => r.ok).length;
  results.forEach(r => console.log((r.ok ? 'PASS  ' : 'FAIL  ') + r.name + (r.detail ? '   [' + r.detail + ']' : '')));
  console.log('\n' + pass + '/' + results.length + ' lightbox checks passed');
  process.exitCode = pass === results.length ? 0 : 1;
})();
