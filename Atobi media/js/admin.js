/* ============================================
   ATOBI MEDIA — Admin panel
   Auth, media upload to Supabase Storage,
   showcase item management.
   ============================================ */

(() => {
  const cfg = window.ATOBI_SUPABASE;
  const adminCfg = window.ATOBI_ADMIN || {};
  const codeLength = Number(adminCfg.codeLength) || 6;
  const codePattern = new RegExp(`^\\d{${codeLength}}$`);
  const loginUrl = String(cfg.url).replace(/\/$/, '') +
    (adminCfg.loginFunction || '/functions/v1/admin-login');
  const root = document.getElementById('dashView');

  if (!cfg || !window.supabase || !root) {
    document.body.innerHTML = '<p style="padding:40px;font-family:sans-serif">Admin could not start: Supabase failed to load. Check your connection and refresh.</p>';
    return;
  }

  const db = window.supabase.createClient(cfg.url, cfg.key);
  const labels = window.ATOBI_CATEGORIES || {};
  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));

  const el = {
    loadingView: $('loadingView'),
    loginView: $('loginView'),
    dashView: $('dashView'),
    loginForm: $('loginForm'),
    loginCode: $('loginCode'),
    loginError: $('loginError'),
    loginBtn: $('loginBtn'),
    adminWho: $('adminWho'),
    signOutBtn: $('signOutBtn'),
    statTotal: $('statTotal'),
    statLive: $('statLive'),
    statHidden: $('statHidden'),
    dropzone: $('dropzone'),
    fileInput: $('fileInput'),
    queue: $('queue'),
    uploadActions: $('uploadActions'),
    uploadBtn: $('uploadBtn'),
    uploadProgress: $('uploadProgress'),
    clearQueueBtn: $('clearQueueBtn'),
    items: $('items'),
    emptyState: $('emptyState'),
    refreshBtn: $('refreshBtn'),
    bulkBar: $('bulkBar'),
    selectAll: $('selectAll'),
    selectedCount: $('selectedCount'),
    deleteSelectedBtn: $('deleteSelectedBtn'),
    clearSelectionBtn: $('clearSelectionBtn'),
    codeForm: $('codeForm'),
    newCode: $('newCode'),
    confirmCode: $('confirmCode'),
    codeMsg: $('codeMsg'),
    toast: $('toast')
  };

  const state = { items: [], queue: [], selected: new Set(), busy: false, toastTimer: null };

  /* =================== AUTH =================== */
  db.auth.getSession().then(({ data }) => handleSession(data.session));

  db.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') showLogin();
  });

  function handleSession(session) {
    if (session && session.user?.app_metadata?.portfolio_admin === true) {
      showDashboard(session.user);
    } else if (session) {
      db.auth.signOut();
      showLogin('That account does not have access to this panel.');
    } else {
      showLogin();
    }
  }

  function showLogin(message) {
    el.loadingView.hidden = true;
    el.dashView.hidden = true;
    el.loginView.hidden = false;
    el.signOutBtn.hidden = true;
    el.adminWho.textContent = '';
    el.loginCode.value = '';
    if (message) showError(el.loginError, message);
  }

  function showDashboard(user) {
    el.loadingView.hidden = true;
    el.loginView.hidden = true;
    el.dashView.hidden = false;
    el.signOutBtn.hidden = false;
    el.adminWho.textContent = user.email || '';
    loadItems();
  }

  el.loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showError(el.loginError, '');

    const code = el.loginCode.value.trim();
    if (!codePattern.test(code)) {
      showError(el.loginError, `Enter exactly ${codeLength} digits.`);
      return;
    }
    el.loginBtn.disabled = true;
    el.loginBtn.textContent = 'Signing in…';

    let result;
    try {
      const response = await fetch(loginUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: cfg.key },
        body: JSON.stringify({ code })
      });
      result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Sign-in failed.');
    } catch (error) {
      el.loginBtn.disabled = false;
      el.loginBtn.textContent = 'Sign in';
      showError(el.loginError, error.message || 'Sign-in failed.');
      return;
    }

    const { error: sessionError } = await db.auth.setSession({
      access_token: result.access_token,
      refresh_token: result.refresh_token
    });

    el.loginBtn.disabled = false;
    el.loginBtn.textContent = 'Sign in';

    if (sessionError) {
      showError(el.loginError, sessionError.message);
      return;
    }
    el.loginForm.reset();
    showDashboard(result.user);
  });

  el.signOutBtn.addEventListener('click', async () => {
    await db.auth.signOut();
    showLogin();
  });

  /* =================== DATA =================== */
  async function loadItems() {
    const { data, error } = await db
      .from('portfolio_items')
      .select('*')
      .order('sort_order', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      toast('Could not load items: ' + error.message, true);
      return;
    }
    state.items = data || [];
    state.selected.clear();
    renderItems();
    updateStats();
  }

  function updateStats() {
    const live = state.items.filter((item) => item.is_published).length;
    el.statTotal.textContent = String(state.items.length);
    el.statLive.textContent = String(live);
    el.statHidden.textContent = String(state.items.length - live);
  }

  function categoryOptions(selected) {
    return Object.entries(labels).map(([value, label]) =>
      `<option value="${value}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`
    ).join('');
  }

  function renderItems() {
    updateBulkBar();

    if (!state.items.length) {
      el.items.innerHTML = '';
      el.emptyState.hidden = false;
      return;
    }
    el.emptyState.hidden = true;

    el.items.innerHTML = state.items.map((item) => {
      const thumb = item.media_type === 'video'
        ? `<video src="${esc(item.media_url)}"${item.poster_url ? ` poster="${esc(item.poster_url)}"` : ''} muted playsinline preload="metadata"></video>`
        : `<img src="${esc(item.media_url)}" alt="" loading="lazy">`;

      return `
        <article class="item-card${state.selected.has(item.id) ? ' is-selected' : ''}" data-id="${esc(item.id)}">
          <div class="item-thumb">
            ${thumb}
            <label class="item-select" title="Select for bulk delete">
              <input type="checkbox" data-action="select" aria-label="Select ${esc(item.title)}"${state.selected.has(item.id) ? ' checked' : ''}>
            </label>
            <span class="item-type">${esc(item.media_type)}</span>
          </div>
          <div class="item-main">
            <div class="item-head">
              <h3>${esc(item.title)}</h3>
              <span class="badge">${esc(labels[item.category] || item.category)}</span>
              <span class="badge${item.is_published ? '' : ' is-hidden'}">${item.is_published ? 'Live' : 'Hidden'}</span>
            </div>
            <p class="item-caption">${esc(item.caption) || 'No caption yet.'}</p>
            <div class="item-actions">
              <label class="switch">
                <input type="checkbox" data-action="publish"${item.is_published ? ' checked' : ''}>
                <span></span>Show on site
              </label>
              <button type="button" data-action="up" title="Move up" aria-label="Move up">&uarr;</button>
              <button type="button" data-action="down" title="Move down" aria-label="Move down">&darr;</button>
              <button type="button" data-action="edit">Edit</button>
              <button type="button" data-action="delete" class="danger">Delete</button>
            </div>
            <form class="item-edit" hidden>
              <div class="item-edit-row">
                <label class="field"><span>Title</span><input name="title" value="${esc(item.title)}" required></label>
                <label class="field"><span>Category</span><select name="category">${categoryOptions(item.category)}</select></label>
              </div>
              <label class="field"><span>Caption</span><textarea name="caption" placeholder="Short description shown in the lightbox">${esc(item.caption || '')}</textarea></label>
              <div class="item-edit-actions">
                <button type="submit" class="btn btn-primary">Save changes</button>
                <button type="button" class="admin-ghost" data-action="cancel">Cancel</button>
              </div>
            </form>
          </div>
        </article>`;
    }).join('');
  }

  /* =================== ITEM ACTIONS =================== */
  el.items.addEventListener('change', async (event) => {
    const select = event.target.closest('input[data-action="select"]');
    if (select) {
      const card = select.closest('.item-card');
      const id = card?.dataset.id;
      if (!id) return;
      if (select.checked) state.selected.add(id);
      else state.selected.delete(id);
      card.classList.toggle('is-selected', select.checked);
      updateBulkBar();
      return;
    }

    const input = event.target.closest('input[data-action="publish"]');
    if (!input) return;

    const id = input.closest('.item-card').dataset.id;
    const item = state.items.find((row) => row.id === id);
    if (!item) return;

    const next = input.checked;
    const { error } = await db.from('portfolio_items').update({ is_published: next }).eq('id', id);
    if (error) {
      input.checked = !next;
      toast('Could not update: ' + error.message, true);
      return;
    }
    item.is_published = next;
    renderItems();
    updateStats();
    toast(next ? 'Now live on the site.' : 'Hidden from the site.');
  });

  el.items.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button) return;

    const card = button.closest('.item-card');
    const id = card?.dataset.id;
    const action = button.dataset.action;

    if (action === 'edit') {
      const form = card.querySelector('.item-edit');
      form.hidden = !form.hidden;
      if (!form.hidden) form.querySelector('[name="title"]').focus();
      return;
    }

    if (action === 'cancel') {
      card.querySelector('.item-edit').hidden = true;
      return;
    }

    if (action === 'up') return moveItem(id, -1);
    if (action === 'down') return moveItem(id, 1);
    if (action === 'delete') return deleteItem(id);
  });

  el.items.addEventListener('submit', async (event) => {
    const form = event.target.closest('.item-edit');
    if (!form) return;
    event.preventDefault();

    const card = form.closest('.item-card');
    const id = card.dataset.id;
    const payload = {
      title: form.querySelector('[name="title"]').value.trim(),
      category: form.querySelector('[name="category"]').value,
      caption: form.querySelector('[name="caption"]').value.trim() || null
    };
    if (!payload.title) return;

    const { error } = await db.from('portfolio_items').update(payload).eq('id', id);
    if (error) {
      toast('Could not save: ' + error.message, true);
      return;
    }
    const item = state.items.find((row) => row.id === id);
    if (item) Object.assign(item, payload);
    renderItems();
    toast('Item updated.');
  });

  async function moveItem(id, direction) {
    const index = state.items.findIndex((row) => row.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= state.items.length) return;

    [state.items[index], state.items[target]] = [state.items[target], state.items[index]];
    state.items.forEach((row, position) => { row.sort_order = state.items.length - position; });
    renderItems();

    const results = await Promise.all(state.items.map((row) =>
      db.from('portfolio_items').update({ sort_order: row.sort_order }).eq('id', row.id)
    ));
    const failed = results.find((result) => result.error);
    if (failed) toast('Order may not have saved: ' + failed.error.message, true);
  }

  async function deleteItem(id) {
    const item = state.items.find((row) => row.id === id);
    if (!item) return;
    if (!window.confirm(`Delete "${item.title}"?\n\nThe file is removed from storage too. This cannot be undone.`)) return;

    if (item.storage_path) {
      await db.storage.from('portfolio').remove([item.storage_path]);
    }
    const { error } = await db.from('portfolio_items').delete().eq('id', id);
    if (error) {
      toast('Could not delete: ' + error.message, true);
      return;
    }
    state.items = state.items.filter((row) => row.id !== id);
    state.selected.delete(id);
    renderItems();
    updateStats();
    toast('Item deleted.');
  }

  /* ---------- bulk selection / delete ---------- */
  function updateBulkBar() {
    const count = state.selected.size;
    el.bulkBar.hidden = !state.items.length;
    el.selectedCount.textContent = `${count} selected`;
    el.deleteSelectedBtn.disabled = count === 0;
    const allChecked = state.items.length > 0 && state.items.every((row) => state.selected.has(row.id));
    el.selectAll.checked = allChecked;
    el.selectAll.indeterminate = !allChecked && count > 0;
  }

  el.selectAll.addEventListener('change', () => {
    if (el.selectAll.checked) state.items.forEach((row) => state.selected.add(row.id));
    else state.selected.clear();
    renderItems();
  });

  el.clearSelectionBtn.addEventListener('click', () => {
    state.selected.clear();
    renderItems();
  });

  el.deleteSelectedBtn.addEventListener('click', async () => {
    const targets = state.items.filter((row) => state.selected.has(row.id));
    if (!targets.length || state.busy) return;

    const noun = targets.length === 1 ? 'item' : 'items';
    if (!window.confirm(`Delete ${targets.length} ${noun}?\n\nThe files are removed from storage too. This cannot be undone.`)) return;

    setBusy(true);
    let failed = 0;

    for (const item of targets) {
      if (item.storage_path) {
        await db.storage.from('portfolio').remove([item.storage_path]);
      }
      const { error } = await db.from('portfolio_items').delete().eq('id', item.id);
      if (error) {
        failed += 1;
        toast(`${item.title}: ${error.message}`, true);
      }
    }

    setBusy(false);
    state.selected.clear();
    await loadItems();

    if (!failed) toast(`${targets.length} ${noun} deleted.`);
    else toast(`${targets.length - failed} deleted, ${failed} failed.`, true);
  });

  /* =================== UPLOAD QUEUE =================== */
  function openPicker() { el.fileInput.click(); }

  el.dropzone.addEventListener('click', openPicker);
  el.dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openPicker();
    }
  });
  el.dropzone.addEventListener('dragover', (event) => {
    event.preventDefault();
    el.dropzone.classList.add('is-dragging');
  });
  el.dropzone.addEventListener('dragleave', () => el.dropzone.classList.remove('is-dragging'));
  el.dropzone.addEventListener('drop', (event) => {
    event.preventDefault();
    el.dropzone.classList.remove('is-dragging');
    addFiles(event.dataTransfer.files);
  });
  el.fileInput.addEventListener('change', () => {
    addFiles(el.fileInput.files);
    el.fileInput.value = '';
  });

  function titleFromName(name) {
    return name
      .replace(/\.[^.]+$/, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^./, (character) => character.toUpperCase())
      .slice(0, 80);
  }

  function addFiles(fileList) {
    const files = Array.from(fileList || []);
    const allowed = [
      'image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif',
      'video/mp4', 'video/quicktime', 'video/webm'
    ];
    const maxBytes = 50 * 1024 * 1024;

    const media = [];
    let rejected = 0;
    let tooBig = 0;
    let heic = 0;

    files.forEach((file) => {
      if (file.type === 'image/heic' || file.type === 'image/heif' || /\.heic$/i.test(file.name)) {
        heic += 1;
        return;
      }
      if (!allowed.includes(file.type)) {
        rejected += 1;
        return;
      }
      if (file.size > maxBytes) {
        tooBig += 1;
        return;
      }
      media.push(file);
    });

    if (heic) {
      toast('iPhone HEIC photos are not supported — export as JPG or PNG first.', true);
    } else if (tooBig) {
      toast(`${tooBig} file${tooBig > 1 ? 's are' : ' is'} over 50 MB and was skipped.`, true);
    } else if (!media.length) {
      if (rejected) toast('Only JPG, PNG, WEBP, AVIF, GIF, MP4, MOV and WEBM files can be uploaded.', true);
      return;
    } else if (rejected) {
      toast(`${rejected} unsupported file${rejected > 1 ? 's were' : ' was'} skipped.`, true);
    }

    if (!media.length) return;

    media.forEach((file) => {
      state.queue.push({
        id: crypto.randomUUID(),
        file,
        title: titleFromName(file.name),
        category: Object.keys(labels)[0] || 'event',
        caption: '',
        preview: URL.createObjectURL(file),
        isVideo: file.type.startsWith('video/')
      });
    });
    renderQueue();
    toast(`${media.length} file${media.length > 1 ? 's' : ''} added — add titles, then publish.`);
  }

  function renderQueue() {
    el.queue.hidden = !state.queue.length;
    el.uploadActions.hidden = !state.queue.length;

    el.queue.innerHTML = state.queue.map((entry) => `
      <div class="queue-item" data-qid="${entry.id}">
        <div class="queue-thumb">
          ${entry.isVideo
            ? `<video src="${entry.preview}" muted playsinline preload="metadata"></video>`
            : `<img src="${entry.preview}" alt="">`}
        </div>
        <div class="queue-fields">
          <label class="field"><span>Title</span>
            <input data-field="title" value="${esc(entry.title)}" maxlength="80" placeholder="Project title">
          </label>
          <label class="field"><span>Category</span>
            <select data-field="category">${categoryOptions(entry.category)}</select>
          </label>
          <label class="field field-full"><span>Caption (optional)</span>
            <input data-field="caption" value="${esc(entry.caption)}" maxlength="160" placeholder="e.g. Wedding film · Lagos">
          </label>
        </div>
        <button type="button" class="queue-remove" data-action="remove-queue" aria-label="Remove file">&times;</button>
      </div>`).join('');

    el.uploadBtn.textContent = `Publish ${state.queue.length} item${state.queue.length > 1 ? 's' : ''}`;
  }

  el.queue.addEventListener('input', (event) => {
    const card = event.target.closest('.queue-item');
    const field = event.target.dataset.field;
    if (!card || !field) return;
    const entry = state.queue.find((row) => row.id === card.dataset.qid);
    if (entry) entry[field] = event.target.value;
  });
  el.queue.addEventListener('change', (event) => {
    const card = event.target.closest('.queue-item');
    const field = event.target.dataset.field;
    if (!card || !field) return;
    const entry = state.queue.find((row) => row.id === card.dataset.qid);
    if (entry) entry[field] = event.target.value;
  });
  el.queue.addEventListener('click', (event) => {
    const button = event.target.closest('[data-action="remove-queue"]');
    if (!button) return;
    const card = button.closest('.queue-item');
    const entry = state.queue.find((row) => row.id === card.dataset.qid);
    if (entry) URL.revokeObjectURL(entry.preview);
    state.queue = state.queue.filter((row) => row.id !== card.dataset.qid);
    renderQueue();
  });

  el.clearQueueBtn.addEventListener('click', () => {
    state.queue.forEach((entry) => URL.revokeObjectURL(entry.preview));
    state.queue = [];
    renderQueue();
    el.uploadProgress.textContent = '';
  });

  el.uploadBtn.addEventListener('click', uploadAll);

  function setBusy(busy) {
    state.busy = busy;
    el.uploadBtn.disabled = busy;
    el.clearQueueBtn.disabled = busy;
    el.refreshBtn.disabled = busy;
    el.deleteSelectedBtn.disabled = busy || state.selected.size === 0;
    el.selectAll.disabled = busy;
  }

  async function uploadAll() {
    if (state.busy || !state.queue.length) return;
    setBusy(true);

    const batch = state.queue.slice();
    let failed = 0;
    const nextOrder = state.items.length
      ? Math.max(...state.items.map((row) => row.sort_order || 0)) + 1
      : 0;

    for (let index = 0; index < batch.length; index += 1) {
      const entry = batch[index];
      el.uploadProgress.textContent = `Uploading ${index + 1} of ${batch.length} — ${entry.file.name}`;
      const ok = await uploadEntry(entry, nextOrder + index);
      if (!ok) {
        failed += 1;
        continue;
      }
      URL.revokeObjectURL(entry.preview);
      state.queue = state.queue.filter((row) => row.id !== entry.id);
      renderQueue();
    }

    el.uploadProgress.textContent = '';
    setBusy(false);
    await loadItems();

    if (!failed) toast('Published to the showcase.');
    else toast(`${batch.length - failed} uploaded, ${failed} failed.`, true);
  }

  async function uploadEntry(entry, sortOrder) {
    const extension = (entry.file.name.split('.').pop() || 'bin')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '') || 'bin';
    const month = new Date().toISOString().slice(0, 7);
    const path = `${month}/${crypto.randomUUID()}.${extension}`;

    const { error: uploadError } = await db.storage
      .from('portfolio')
      .upload(path, entry.file, {
        cacheControl: '31536000',
        contentType: entry.file.type || undefined,
        upsert: false
      });

    if (uploadError) {
      toast(`${entry.file.name}: ${uploadError.message}`, true);
      return false;
    }

    const { data: publicUrl } = db.storage.from('portfolio').getPublicUrl(path);

    const { error: insertError } = await db.from('portfolio_items').insert({
      title: (entry.title || '').trim() || titleFromName(entry.file.name),
      category: entry.category,
      media_type: entry.isVideo ? 'video' : 'image',
      media_url: publicUrl.publicUrl,
      storage_path: path,
      caption: (entry.caption || '').trim() || null,
      sort_order: sortOrder,
      is_published: true
    });

    if (insertError) {
      await db.storage.from('portfolio').remove([path]);
      toast(`${entry.file.name}: ${insertError.message}`, true);
      return false;
    }
    return true;
  }

  /* =================== PASSWORD + MISC =================== */
  el.refreshBtn.addEventListener('click', loadItems);

  el.codeForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    el.codeMsg.hidden = true;
    el.codeMsg.classList.remove('is-success');

    const next = el.newCode.value.trim();
    if (!codePattern.test(next)) {
      showError(el.codeMsg, `The code must be exactly ${codeLength} digits.`);
      return;
    }
    if (next !== el.confirmCode.value.trim()) {
      showError(el.codeMsg, 'The two codes do not match.');
      return;
    }

    const { error } = await db.auth.updateUser({ password: next });
    if (error) {
      showError(el.codeMsg, error.message);
      return;
    }
    el.codeForm.reset();
    el.codeMsg.textContent = 'Access code updated.';
    el.codeMsg.classList.add('is-success');
    el.codeMsg.hidden = false;
  });

  function showError(node, message) {
    node.textContent = message || '';
    node.hidden = !message;
    node.classList.remove('is-success');
  }

  function toast(message, isError) {
    window.clearTimeout(state.toastTimer);
    el.toast.textContent = message;
    el.toast.classList.toggle('is-error', Boolean(isError));
    el.toast.hidden = false;
    state.toastTimer = window.setTimeout(() => { el.toast.hidden = true; }, 4200);
  }
})();
