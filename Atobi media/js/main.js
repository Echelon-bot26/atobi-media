/* ============================================
   ATOBI MEDIA — Website JavaScript
   Navbar, scroll animations, portfolio filter,
   form handling, counters
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {

  // === NAVBAR SCROLL ===
  const navbar = document.querySelector('.navbar');
  window.addEventListener('scroll', () => {
    if (window.scrollY > 60) {
      navbar.classList.add('scrolled');
    } else {
      navbar.classList.remove('scrolled');
    }
  });

  // === MOBILE MENU ===
  const navToggle = document.querySelector('.nav-toggle');
  const navLinks = document.querySelector('.nav-links');
  if (navToggle) {
    navToggle.addEventListener('click', () => {
      navLinks.classList.toggle('open');
    });
  }

  // === SCROLL ANIMATIONS (Intersection Observer) ===
  const observerOptions = {
    threshold: 0.15,
    rootMargin: '0px 0px -50px 0px'
  };
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, observerOptions);
  document.querySelectorAll('.fade-up').forEach(el => observer.observe(el));

  // === COUNTER ANIMATION ===
  const counters = document.querySelectorAll('[data-count]');
  const counterObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const el = entry.target;
        const target = parseInt(el.dataset.count);
        const suffix = el.dataset.suffix || '';
        let current = 0;
        const step = Math.max(1, Math.ceil(target / 40));
        const update = () => {
          current += step;
          if (current >= target) {
            el.textContent = target + suffix;
          } else {
            el.textContent = current + suffix;
            requestAnimationFrame(update);
          }
        };
        update();
        counterObserver.unobserve(el);
      }
    });
  }, { threshold: 0.5 });
  counters.forEach(c => counterObserver.observe(c));

  // === PORTFOLIO FILTER ===
  // Items can be injected later by js/portfolio.js, so query the DOM on
  // every click instead of caching a NodeList at load time.
  const filterBtns = document.querySelectorAll('.filter-btn');
  window.applyPortfolioFilter = (filter) => {
    filterBtns.forEach(b => b.classList.toggle('active', b.dataset.filter === filter));
    document.querySelectorAll('.portfolio-item').forEach(item => {
      if (filter === 'all' || item.dataset.category === filter) {
        item.style.display = '';
        requestAnimationFrame(() => {
          item.style.opacity = '1';
          item.style.transform = '';
        });
      } else {
        item.style.opacity = '0';
        item.style.transform = 'scale(0.96)';
        setTimeout(() => {
          if (item.style.opacity === '0') item.style.display = 'none';
        }, 300);
      }
    });
  };
  filterBtns.forEach(btn => {
    btn.addEventListener('click', () => window.applyPortfolioFilter(btn.dataset.filter));
  });
  window.applyPortfolioFilter('all');

  // === CONTACT FORM → WHATSAPP ===
  const contactForm = document.querySelector('.contact-form');
  if (contactForm) {
    contactForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const btn = contactForm.querySelector('button[type="submit"]');

      const name    = contactForm.querySelector('[name="name"]').value.trim();
      const phone   = contactForm.querySelector('[name="phone"]').value.trim();
      const email   = contactForm.querySelector('[name="email"]').value.trim();
      const service = contactForm.querySelector('[name="service"]').value.trim();
      const date    = contactForm.querySelector('[name="date"]').value.trim();
      const message = contactForm.querySelector('[name="message"]').value.trim();

      const text =
        `*New Booking Enquiry — ATOBI MEDIA*\n\n` +
        `*Name:* ${name}\n` +
        `*Phone:* ${phone}\n` +
        `*Email:* ${email}\n` +
        `*Service Needed:* ${service}\n` +
        (date ? `*Event Date:* ${date}\n` : '') +
        `\n*Message:*\n${message}`;

      const waURL = `https://wa.me/2349039568230?text=${encodeURIComponent(text)}`;

      // Create a real anchor and click it — bypasses popup blockers
      const a = document.createElement('a');
      a.href = waURL;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      btn.textContent = 'Message Sent via WhatsApp ✓';
      btn.disabled = true;
      contactForm.reset();

      setTimeout(() => {
        btn.textContent = 'Send Message';
        btn.disabled = false;
      }, 4000);
    });
  }

  // === SMOOTH SCROLL OFFSET ===
  document.querySelectorAll('a[href^="#"]').forEach(anchor => {
    anchor.addEventListener('click', (e) => {
      const target = document.querySelector(anchor.getAttribute('href'));
      if (target) {
        e.preventDefault();
        const offset = 70;
        const pos = target.getBoundingClientRect().top + window.scrollY - offset;
        window.scrollTo({ top: pos, behavior: 'smooth' });
        if (navLinks.classList.contains('open')) {
          navLinks.classList.remove('open');
        }
      }
    });
  });

  // === MOVING PARTICLE BACKGROUND (white/tint sections) ===
  function initParticleCanvas(section) {
    const canvas = document.createElement('canvas');
    canvas.className = 'section-bg-canvas';
    section.insertBefore(canvas, section.firstChild);

    const ctx = canvas.getContext('2d');
    let w, h, particles, animId;

    function resize() {
      w = canvas.width  = section.offsetWidth;
      h = canvas.height = section.offsetHeight;
    }

    function mkParticle() {
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 2.5 + 1,
        vx: (Math.random() - 0.5) * 0.8,
        vy: (Math.random() - 0.5) * 0.8,
        alpha: Math.random() * 0.4 + 0.15
      };
    }

    function init() {
      resize();
      const count = Math.floor((w * h) / 12000);
      particles = Array.from({ length: count }, mkParticle);
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);

      // connecting lines between close particles
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 120) {
            ctx.beginPath();
            ctx.strokeStyle = `rgba(7, 180, 10, ${0.18 * (1 - dist / 120)})`;
            ctx.lineWidth = 0.8;
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }
      }

      // dots
      particles.forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(7, 180, 10, ${p.alpha})`;
        ctx.fill();
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        if (p.y < -10) p.y = h + 10;
        if (p.y > h + 10) p.y = -10;
      });

      animId = requestAnimationFrame(draw);
    }

    // only animate when visible
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (e.isIntersecting) { if (!animId) { init(); draw(); } }
        else { cancelAnimationFrame(animId); animId = null; }
      });
    }, { threshold: 0.05 });
    io.observe(section);

    window.addEventListener('resize', () => { resize(); if (particles) init(); });
  }

  document.querySelectorAll('.section-light, .section-tint').forEach(initParticleCanvas);

});
