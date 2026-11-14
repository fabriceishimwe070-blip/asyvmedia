// ================= Resumable, idempotent upload (uses existing api.php endpoints) =================
    const UP_RETRY_STATUS = [408, 425, 429, 500, 502, 503, 504];
    const upSleep = ms => new Promise(r => setTimeout(r, ms));
    const upOnline = () => navigator.onLine ? Promise.resolve() : new Promise(r => window.addEventListener('online', r, { once: true }));
    const upHex = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    let upBusy = false;
    window.addEventListener('beforeunload', e => { if (upBusy) { e.preventDefault(); e.returnValue = ''; } });

    // Calls api.php with timeout, exponential backoff and retry only for temporary errors.
    async function upCall(url, fd, setNote, opts = {}) {
      const maxTries = opts.tries || 8;
      for (let attempt = 0; ; attempt++) {
        await upOnline();
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), opts.timeout || 120000);
        let res = null, data = null, netErr = false;
        try {
          res = await fetch(url, { method: fd ? 'POST' : 'GET', body: fd || undefined, signal: ctl.signal, credentials: 'same-origin' });
          try { data = await res.json(); } catch (_) {}
        } catch (_) { netErr = true; }
        clearTimeout(timer);
        if (res && res.ok && data && !data.error) return data;
        if (res && res.status === 409 && opts.allow409 && data) return { conflict: true, data };
        const retryable = netErr || (res && UP_RETRY_STATUS.includes(res.status)) || (data && data.retryable);
        const permanent = data && data.permanent;
        if (!retryable || permanent || attempt >= maxTries) {
          const err = new Error((data && data.error) || (netErr ? 'Network error - connection lost.' : 'Request failed (HTTP ' + (res && res.status) + ').'));
          err.status = res && res.status; err.data = data;
          throw err;
        }
        const delay = Math.min(30000, 1000 * Math.pow(2, attempt)) + Math.random() * 500;
        setNote('Connection issue - retrying in ' + Math.round(delay / 1000) + 's (attempt ' + (attempt + 1) + '/' + maxTries + ')...');
        await upSleep(delay);
      }
    }

    // Uploads the file in small pieces; resumes from whatever the server already holds.
    async function chunkedUpload(file, setNote) {
      const fpKey = 'asyv_up:' + file.name + '|' + file.size + '|' + file.lastModified;
      let id = null;
      try { id = localStorage.getItem(fpKey); } catch (_) {}
      if (!id || !/^[a-f0-9]{32}$/.test(id)) {
        id = upHex();
        try { localStorage.setItem(fpKey, id); } catch (_) {}
      }
      const info = await upCall('api.php?action=upload_info', null, setNote);
      const csz = Math.max(262144, Math.min(info.max_chunk_bytes || 1048576, 4 * 1048576));

      const sfd = new FormData(); sfd.append('upload_id', id);
      const st = await upCall('api.php?action=upload_status', sfd, setNote);
      let offset = st.received || 0;
      if (offset > file.size) {            // server copy does not belong to this file: start a fresh upload id
        id = upHex(); offset = 0;
        try { localStorage.setItem(fpKey, id); } catch (_) {}
      }
      const t0 = Date.now(), startOffset = offset;
      while (offset < file.size) {
        const end = Math.min(file.size, offset + csz);
        const cfd = new FormData();
        cfd.append('upload_id', id);
        cfd.append('offset', offset);
        cfd.append('total_size', file.size);
        cfd.append('chunk', file.slice(offset, end), 'chunk.bin');
        const r = await upCall('api.php?action=upload_chunk', cfd, setNote, { allow409: true });
        if (r.conflict) { offset = r.data.received || 0; continue; }   // server is ahead/behind: resync
        offset = Math.min(file.size, Math.max(end, r.received || end));
        const pct = Math.floor(offset / file.size * 100);
        const speed = (offset - startOffset) / Math.max(1, (Date.now() - t0) / 1000);
        setNote('Uploading ' + pct + '% (' + (offset / 1048576).toFixed(1) + ' / ' + (file.size / 1048576).toFixed(1) + ' MB' +
                (speed > 0 ? ', ' + (speed / 1048576).toFixed(2) + ' MB/s' : '') + ')');
      }
      return { id, fpKey, alreadyPublished: st.post_id || null };
    }

    async function handleMediaPublish(e) {
      e.preventDefault();
      const btn = document.getElementById('btnPublish');
      if (btn.disabled) return;                       // blocks double-click submit
      btn.disabled = true; upBusy = true;
      const setNote = t => { btn.innerText = t; };
      setNote('Preparing...');
      let upInfo = null;
      try {
        const fd = new FormData();
        fd.append('title', document.getElementById('postTitle').value);
        fd.append('category', document.getElementById('postCategory').value);
        fd.append('description', document.getElementById('postDescription').value);
        fd.append('duration_seconds', document.getElementById('postDurationSeconds').value);
        fd.append('media_type', document.getElementById('manualMediaType').value);

        const fileInput = document.getElementById('mediaFileInput');
        if (fileInput.files.length > 0) {
          const f = fileInput.files[0];
          upInfo = await chunkedUpload(f, setNote);
          fd.append('chunk_upload_id', upInfo.id);
          fd.append('chunk_total_size', f.size);
          fd.append('chunk_original_name', f.name);
        } else {
          if (!window._asyvPubToken) window._asyvPubToken = upHex();
          fd.append('publish_token', window._asyvPubToken);
          fd.append('media_url', document.getElementById('mediaUrlInput').value);
        }

        setNote('Publishing...');
        // Safe to retry: the server publishes each upload/token only once and keeps the saved file.
        const data = await upCall('api.php?action=create_post', fd, setNote, { tries: 5, timeout: 300000 });
        if (upInfo) { try { localStorage.removeItem(upInfo.fpKey); } catch (_) {} }
        window._asyvPubToken = null;
        alert(data.message || 'Published!');
        document.getElementById('studioUploadForm').reset();
        loadStudioData();
      } catch (err) {
        if (upInfo && err.status === 400) { try { localStorage.removeItem(upInfo.fpKey); } catch (_) {} }
        alert((err.message || 'Upload failed.') + (upInfo && err.status !== 400 ? '\n\nYour progress is saved. Click Publish again to continue - it will not restart or create a duplicate.' : ''));
      }
      upBusy = false; btn.disabled = false;
      btn.innerText = 'Publish to ASYVMEDIA';
    }