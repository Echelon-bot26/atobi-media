/* ============================================
   ATOBI MEDIA — Live portfolio
   Pulls published items from Supabase and renders
   them into the showcase, plus the lightbox viewer.
   Falls back silently to the static placeholders
   already in index.html if anything goes wrong.
   ============================================ */

(() => {
  const cfg = window.ATOBI_SUPABASE;
  const grid = document.getElementById('portfolioGrid');

  document.addEventListener('DOMContentLoaded', init);

  function init() {
    if (!grid || !cfg || !window.supabase) return;

    const db = window.supabase.createClient(cfg.url, cfg.key);
    const labels = window.ATOBI_CATEGORIES || {};
    const dialog = document.getElementById('lightbox');

    let items = [];
    let current = 0;
    let filter = 'all';

    const esc = (value) =>
      String(value ?? '').replace(/[&<>"']/g, (ch) => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
      ));

    /* ---------- data ---------- */
    db.from('portfolio_items')
      .select('*')
      .eq('is_published', true)
      .order('sort_order', { ascending: false })
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error || !data || !data.length) return; // keep static fallback
        items = data;
        render();
        syncFilters();
        if (window.applyPortfolioFilter) window.applyPortfolioFilter(filter);
      });

    /* ---------- render ---------- */
    function render() {
      grid.innerHTML = items.map((item, index) => {
        const thumb = item.media_type === 'video'
          ? `<video class="portfolio-media" src="${esc(item.media_url)}"${item.poster_url ? ` poster="${esc(item.poster_url)}"` : ''} muted loop playsinline preload="metadata"></video>`
          : `<img class="portfolio-media" src="${esc(item.media_url)}" alt="${esc(item.title)}" loading="lazy">`;

        return `
          <div class="portfolio-item fade-up visible" role="button" tabindex="0"
               data-category="${esc(item.category)}" data-index="${index}" aria-label="View ${esc(item.title)}">
            ${thumb}
            ${item.media_type === 'video' ? '<span class="portfolio-play" aria-hidden="true"></span>' : ''}
            <div class="overlay">
              <h4>${esc(item.title)}</h4>
              <span>${esc(labels[item.category] || item.category)}</span>
            </div>
          </div>`;
      }).join('');

      // let videos preview on hover (desktop nicety)
      grid.querySelectorAll('.portfolio-media').forEach((media) => {
        if (media.tagName !== 'VIDEO') return;
        const card = media.closest('.portfolio-item');
        card.addEventListener('mouseenter', () => media.play().catch(() => {}));
        card.addEventListener('mouseleave', () => { media.pause(); media.currentTime = 0; });
      });
    }

    function syncFilters() {
      const present = new Set(items.map((item) => item.category));
      document.querySelectorAll('.filter-btn').forEach((btn) => {
        const value = btn.dataset.filter;
        btn.hidden = value !== 'all' && !present.has(value);
      });
    }

    /* ---------- lightbox ---------- */
    function open(index) {
      if (!dialog || !items[index]) return;
      current = index;
      show(current);
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      document.body.classList.add('lightbox-open');
    }

    function show(index) {
      const item = items[index];
      const image = document.getElementById('lightboxImage');
      const video = document.getElementById('lightboxVideo');

      video.pause();

      if (item.media_type === 'video') {
        image.hidden = true;
        image.removeAttribute('src');
        video.hidden = false;
        video.src = item.media_url;
      } else {
        video.hidden = true;
        video.removeAttribute('src');
        image.hidden = false;
        image.src = item.media_url;
        image.alt = item.title;
      }

      document.getElementById('lightboxTitle').textContent = item.title;
      document.getElementById('lightboxTag').textContent = labels[item.category] || item.category;
      document.getElementById('lightboxCounter').textContent = `${index + 1} / ${items.length}`;

      const caption = document.getElementById('lightboxCaption');
      caption.textContent = item.caption || '';
      caption.hidden = !item.caption;

      const cta = document.getElementById('lightboxCta');
      cta.dataset.index = String(index);
      cta.hidden = items.length === 0;
    }

    function step(direction) {
      if (items.length < 2) return;
      show((current + direction + items.length) % items.length);
    }

    function close() {
      const video = document.getElementById('lightboxVideo');
      if (video) { video.pause(); video.removeAttribute('src'); }
      if (dialog && typeof dialog.close === 'function') dialog.close();
      document.body.classList.remove('lightbox-open');
    }

    grid.addEventListener('click', (event) => {
      const card = event.target.closest('.portfolio-item');
      if (card) open(Number(card.dataset.index));
    });
    grid.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const card = event.target.closest('.portfolio-item');
      if (!card) return;
      event.preventDefault();
      open(Number(card.dataset.index));
    });

    if (dialog) {
      dialog.querySelector('.lightbox-close').addEventListener('click', close);
      dialog.querySelector('.lightbox-nav.is-prev').addEventListener('click', () => step(-1));
      dialog.querySelector('.lightbox-nav.is-next').addEventListener('click', () => step(1));
      dialog.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
        if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
      });
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) close();
      });
      dialog.addEventListener('close', () => {
        const video = document.getElementById('lightboxVideo');
        if (video) { video.pause(); video.removeAttribute('src'); }
        document.body.classList.remove('lightbox-open');
      });

      dialog.querySelector('#lightboxCta').addEventListener('click', (event) => {
        const item = items[Number(event.currentTarget.dataset.index)];
        close();
        if (item) prefillBooking(item);
      });
    }

    /* ---------- "book this style" hand-off ---------- */
    function prefillBooking(item) {
      const form = document.querySelector('.contact-form');
      if (!form) return;

      const serviceMap = {
        wedding: 'Wedding Coverage',
        corporate: 'Brand & Corporate',
        portrait: 'Photography',
        event: 'Videography'
      };

      const service = form.querySelector('[name="service"]');
      if (service) service.value = serviceMap[item.category] || 'Other';

      const message = form.querySelector('[name="message"]');
      if (message) {
        message.value = `I'd like something similar to "${item.title}" from your portfolio. Here's what I have in mind:\n\n`;
      }

      const target = document.getElementById('contact');
      if (target) {
        const top = target.getBoundingClientRect().top + window.scrollY - 70;
        window.scrollTo({ top, behavior: 'smooth' });
      }

      const name = form.querySelector('[name="name"]');
      if (name) window.setTimeout(() => name.focus({ preventScroll: true }), 600);
    }

    /* ---------- filter hook (buttons live in main.js) ---------- */
    const previousHook = window.applyPortfolioFilter;
    window.applyPortfolioFilter = (value) => {
      filter = value;
      if (typeof previousHook === 'function') previousHook(value);
    };
  }
})();
