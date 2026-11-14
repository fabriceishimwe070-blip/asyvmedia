<?php
/* TEMPORARY developer self-test for the Slideshow Studio.
   It pulls the production markup straight out of index.php, loads the real
   asyv_slideshow.css / asyv_slideshow.js, and drives them with synthetic files.
   Delete this file once the feature has been verified. */
$src = file_get_contents(__DIR__ . '/index.php');
$start = strpos($src, '  <!-- ========================================================
       SLIDESHOW STUDIO');
$end = strpos($src, '  <!-- Super Thanks Modal -->');
if ($start === false || $end === false || $end <= $start) {
    die('Could not locate the Slideshow Studio markup inside index.php.');
}
$studio = substr($src, $start, $end - $start);
?>
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Slideshow Studio self-test</title>
  <link rel="stylesheet" href="style.css">
  <link rel="stylesheet" href="asyv_slideshow.css">
</head>
<body style="background: #090a0f; color: #f8fafc; font-family: -apple-system, Segoe UI, Roboto, sans-serif;">
  <div id="log" style="max-width: 1000px; margin: 0 auto; padding: 18px;"></div>

  <?php echo $studio; ?>

  <script src="asyv_slideshow.js"></script>
  <script>
  (function () {
    var log = document.getElementById('log');
    var results = [];
    var errors = [];
    var startedAt = Date.now();
    window.onerror = function (m, s, l) { errors.push(m + ' @' + l); };

    function say(t, kind) {
      var d = document.createElement('div');
      d.style.cssText = 'padding:5px 8px;margin:3px 0;border-radius:6px;font-size:13px;white-space:pre-wrap;';
      d.style.background = kind === 'pass' ? 'rgba(34,197,94,.16)' : kind === 'fail' ? 'rgba(220,39,67,.2)' : 'rgba(148,163,184,.12)';
      d.textContent = t;
      log.appendChild(d);
    }
    function check(name, ok, detail) {
      results.push({ name: name, ok: !!ok, detail: detail || '' });
      say((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  ->  ' + detail : ''), ok ? 'pass' : 'fail');
    }
    function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
    function $(i) { return document.getElementById(i); }
    function txt(i) { var e = $(i); return e ? e.textContent.trim() : ''; }
    function click(i) { var e = typeof i === 'string' ? $(i) : i; if (e) e.click(); return !!e; }
    function counter() { return txt('asyvsslCounter'); }
    function idxNow() {
      var m = /Photo\s+(\d+)\s+of\s+(\d+)/i.exec(counter());
      return m ? { i: parseInt(m[1], 10), n: parseInt(m[2], 10) } : { i: -1, n: 0 };
    }
    function thumbs() { return Array.prototype.slice.call(document.querySelectorAll('#asyvsslThumbs .asyvssl-thumb')); }
    function names() { return thumbs().map(function (t) { return t.getAttribute('title').split(' (')[0]; }); }

    // ---------- synthetic media ----------
    function makeImage(seed, w, h) {
      return new Promise(function (res) {
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        var g = c.getContext('2d');
        g.fillStyle = 'hsl(' + (seed * 47) % 360 + ',70%,45%)';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff';
        g.font = 'bold ' + Math.round(h / 4) + 'px sans-serif';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(seed), w / 2, h / 2);
        c.toBlob(function (b) { res(new File([b], 'photo_' + seed + '.png', { type: 'image/png' })); }, 'image/png');
      });
    }

    function makeWav(seconds, freq) {
      var rate = 8000, n = rate * seconds;
      var buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
      function str(o, s) { for (var i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); }
      str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
      v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
      str(36, 'data'); v.setUint32(40, n * 2, true);
      for (var i = 0; i < n; i++) {
        var s = Math.sin(2 * Math.PI * freq * i / rate) * 0.25;
        v.setInt16(44 + i * 2, s * 32767, true);
      }
      return new File([buf], 'beat_test.wav', { type: 'audio/wav' });
    }

    function dropFiles(files) {
      var dt = new DataTransfer();
      files.forEach(function (f) { dt.items.add(f); });
      var ev = new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt });
      $('asyvsslStage').dispatchEvent(ev);
    }

    function feedInput(id, files) {
      var inp = $(id), dt = new DataTransfer();
      files.forEach(function (f) { dt.items.add(f); });
      inp.files = dt.files;
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function animNameOfIncoming() {
      // whichever layer is animating reports its keyframe name
      var L = [$('asyvsslLayerA'), $('asyvsslLayerB')];
      for (var i = 0; i < 2; i++) {
        var a = getComputedStyle(L[i]).animationName;
        if (a && a !== 'none' && /In$/.test(a)) return a;
      }
      return '(none)';
    }

    function clipOfIncoming() {
      var L = [$('asyvsslLayerA'), $('asyvsslLayerB')];
      for (var i = 0; i < 2; i++) {
        var st = getComputedStyle(L[i]);
        if (st.animationName && /In$/.test(st.animationName)) {
          return { clip: st.clipPath, transform: st.transform, anim: st.animationName };
        }
      }
      return { clip: 'none', transform: 'none', anim: '(none)' };
    }

    // ---------- the scenarios ----------
    async function run() {
      say('Slideshow Studio self-test — driving the real studio markup from index.php');

      AsyvSlideshow.open();
      check('1. studio opens', $('asyvsslModal').style.display === 'flex');

      var imgs = [];
      for (var i = 1; i <= 6; i++) imgs.push(await makeImage(i, 640, 360));
      imgs.push(new File(['not an image'], 'notes.txt', { type: 'text/plain' }));
      dropFiles(imgs);
      await wait(150);
      check('2. several photos selected at once (6 images + 1 bad file)',
        thumbs().length === 6, thumbs().length + ' thumbnails');
      check('3. invalid file rejected gracefully', /skipped/.test(txt('asyvsslStatus')), txt('asyvsslStatus'));
      check('4. first photo shown, position readable', counter() === 'Photo 1 of 6', counter());

      var more = [await makeImage(7, 640, 360), await makeImage(8, 640, 360)];
      dropFiles(more);
      await wait(120);
      check('5. add photos without losing the previous ones',
        thumbs().length === 8 && counter() === 'Photo 1 of 8', names().join(','));

      var before = names();
      thumbs()[0].querySelector('.t-x').click();
      await wait(120);
      check('6. remove an individual photo',
        thumbs().length === 7 && names()[0] === before[1], names().join(','));

      var after = names();
      thumbs()[0].querySelector('.t-move button:last-child').click();
      await wait(120);
      check('7. reorder with the move control',
        names()[0] === after[1] && names()[1] === after[0], names().join(','));

      $('asyvsslInterval').value = '2';
      $('asyvsslInterval').dispatchEvent(new Event('change', { bubbles: true }));
      await wait(60);
      check('8. interval setting applies', /2s/.test(txt('asyvsslStatus')) || /2s/.test($('asyvsslIntervalEcho').textContent), txt('asyvsslStatus'));

      // ---- audio ----
      feedInput('asyvsslPickAudio', [makeWav(3, 440)]);
      await wait(200);
      var aud = $('asyvsslAudio');
      check('9. background music chosen and named', /beat_test\.wav/.test(txt('asyvsslAudioName')), txt('asyvsslAudioName'));

      // ---- play + timing ----
      click('asyvsslPlayBtn');
      await wait(400);
      var playingOk = /Playing/.test(txt('asyvsslStatus'));
      check('10. Play starts the show', playingOk, txt('asyvsslStatus'));

      var audioAtStart = aud.currentTime;
      await wait(2300);
      var idx1 = idxNow().i;
      check('11. photo advanced after ~2s (one timer only)', idx1 === 2, counter());
      await wait(2100);
      var idx2 = idxNow().i;
      check('12. steady cadence, no double advance', idx2 === 3, counter());
      check('13. music keeps running across photo changes', !aud.paused && aud.currentTime > audioAtStart,
        'currentTime=' + aud.currentTime.toFixed(2) + ' was ' + audioAtStart.toFixed(2));

      // ---- each of the five animations, while playing ----
      var seen = {};
      var anims = ['fade', 'wave', 'up', 'left', 'zoom'];
      for (var a = 0; a < anims.length; a++) {
        var btn = document.querySelector('.asyvssl-anim[data-anim="' + anims[a] + '"]');
        btn.click();
        click('asyvsslNextBtn');
        await wait(90);
        var s = clipOfIncoming();
        seen[anims[a]] = s;
        check('14.' + (a + 1) + ' "' + anims[a] + '" runs a real effect',
          /In$/.test(s.anim) && (anims[a] === 'fade' ? s.anim === 'asyvsslFadeIn'
            : anims[a] === 'wave' ? /polygon/.test(s.clip)
            : s.transform !== 'none' && s.transform !== 'matrix(1, 0, 0, 1, 0, 0)'),
          s.anim + ' | clip=' + String(s.clip).slice(0, 34) + ' | tf=' + String(s.transform).slice(0, 30));
        await wait(1500);
      }
      var distinct = Object.keys(seen).filter(function (k) { return seen[k].anim !== 'asyvsslFadeIn'; }).length;
      check('15. five distinct animation names wired', Object.keys(seen).length === 5 && distinct === 4,
        Object.keys(seen).map(function (k) { return k + ':' + seen[k].anim; }).join(' '));

      // ---- pause / resume ----
      click('asyvsslPlayBtn');
      await wait(80);
      var pausedCounter = counter();
      check('16. Pause freezes the photos and the music', aud.paused && $('asyvsslPlayBtn').textContent.indexOf('Play') > -1, pausedCounter);
      await wait(2400);
      check('17. no photo changed while paused', counter() === pausedCounter, pausedCounter + ' was ' + pausedCounter);
      click('asyvsslPlayBtn');
      await wait(150);
      var resumeFrom = aud.currentTime;
      check('18. Resume continues (not restarted)', !aud.paused, 'currentTime=' + resumeFrom.toFixed(2));
      await wait(2300);
      check('19. audio resumed from its position, still playing', !aud.paused && $('asyvsslAudio').currentTime >= resumeFrom, $('asyvsslAudio').currentTime.toFixed(2));

      // ---- manual navigation ----
      click('asyvsslNextBtn'); await wait(700);
      var n1 = counter();
      click('asyvsslPrevBtn'); await wait(700);
      var n2 = counter();
      check('20. Next and Previous work', n1 !== n2, n2 + ' <- ' + n1);

      // ---- volume + loop ----
      $('asyvsslVolume').value = '30';
      $('asyvsslVolume').dispatchEvent(new Event('input', { bubbles: true }));
      await wait(50);
      check('21. volume control reaches the player', Math.abs(aud.volume - 0.3) < 0.02, String(aud.volume));
      $('asyvsslLoopMusic').checked = false;
      $('asyvsslLoopMusic').dispatchEvent(new Event('change', { bubbles: true }));
      await wait(50);
      check('22. loop switch reaches the player', aud.loop === false);

      // ---- fullscreen ----
      click('asyvsslFsBtn');
      await wait(600);
      var realFs = document.fullscreenElement === $('asyvsslStage');
      var theater = $('asyvsslStage').classList.contains('is-theater');
      check('23. Fullscreen engages', realFs || theater, realFs ? 'native fullscreen' : theater ? 'enlarged fallback' : 'nothing');
      check('24. button reflects the real state', /Exit Fullscreen/.test($('asyvsslFsBtn').textContent), $('asyvsslFsBtn').textContent.trim());
      var fsCounter = counter();
      await wait(300);
      check('25. current photo survives the mode change', counter() === fsCounter, counter());
      click('asyvsslFsBtn');
      await wait(600);
      check('26. Exit Fullscreen works', (document.fullscreenElement !== $('asyvsslStage')) && !$('asyvsslStage').classList.contains('is-theater'));

      // ---- stop on last photo ----
      $('asyvsslFinishMode').value = 'stop';
      $('asyvsslFinishMode').dispatchEvent(new Event('change', { bubbles: true }));
      var guard = 0;
      while (guard++ < 30 && !/Finished/.test(txt('asyvsslStatus'))) { click('asyvsslNextBtn'); await wait(650); }
      check('27. final photo handled by the playback mode', /Finished/.test(txt('asyvsslStatus')), txt('asyvsslStatus'));
      check('28. music stopped together with the show (loop off)', aud.paused === true);

      // ---- single photo + empty list ----
      click('asyvsslClearBtn');
      await wait(120);
      check('29. empty selection disables playback',
        $('asyvsslPlayBtn').disabled === true && $('asyvsslFsBtn').disabled === true && /No photos/.test(counter()), counter());

      feedInput('asyvsslPickPrimary', [await makeImage(99, 640, 360)]);
      await wait(200);
      click('asyvsslPlayBtn');
      await wait(2600);
      check('30. single-photo show holds the frame without errors',
        counter() === 'Photo 1 of 1' && /Holding/.test(txt('asyvsslStatus')), txt('asyvsslStatus'));

      // ---- object URL hygiene ----
      click('asyvsslClearBtn');
      await wait(150);
      check('31. clearing frees the list and the layers',
        thumbs().length === 0 && $('asyvsslLayerA').querySelector('img').getAttribute('src') === null,
        txt('asyvsslStatus'));

      AsyvSlideshow.close();
      await wait(150);
      check('32. closing the studio stops everything',
        $('asyvsslModal').style.display === 'none' && aud.paused && $('asyvsslAudio').getAttribute('src') === null);

      say('');
      say('SUMMARY: ' + results.filter(function (r) { return r.ok; }).length + ' passed, ' +
          results.filter(function (r) { return !r.ok; }).length + ' failed, in ' +
          Math.round((Date.now() - startedAt) / 1000) + 's');
      say('JavaScript errors captured: ' + errors.length + (errors.length ? ' -> ' + errors.join(' | ') : ''));
      say('FAILED CHECKS: ' + (results.filter(function (r) { return !r.ok; }).map(function (r) { return r.name; }).join('; ') || 'none'));
      document.title = 'SELFTEST DONE ' + results.filter(function (r) { return r.ok; }).length + '/' + results.length;
    }

    window.addEventListener('load', function () { setTimeout(run, 250); });
  })();
  </script>
</body>
</html>
