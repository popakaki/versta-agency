(() => {
  'use strict';

  const doc = document;
  const body = doc.body;
  const header = doc.getElementById('siteHeader');
  const menuToggle = doc.querySelector('.menu-toggle');
  const mobileMenu = doc.getElementById('mobileMenu');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Header state ---------- */
  const updateHeader = () => {
    if (!header) return;
    header.classList.toggle('is-scrolled', window.scrollY > 8);
  };
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });

  /* ---------- Mobile menu ---------- */
  let lastFocusBeforeMenu = null;

  const getMenuFocusable = () => {
    if (!mobileMenu) return [];
    return Array.from(
      mobileMenu.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => el.offsetParent !== null);
  };

  const openMenu = () => {
    if (!mobileMenu || !menuToggle) return;
    lastFocusBeforeMenu = doc.activeElement;
    mobileMenu.hidden = false;
    body.classList.add('menu-open');
    menuToggle.setAttribute('aria-expanded', 'true');
    menuToggle.setAttribute('aria-label', 'Закрыть меню');
    const focusable = getMenuFocusable();
    if (focusable.length) focusable[0].focus({ preventScroll: true });
  };

  const closeMenu = (returnFocus = true) => {
    if (!mobileMenu || !menuToggle) return;
    mobileMenu.hidden = true;
    body.classList.remove('menu-open');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Открыть меню');
    if (returnFocus) {
      const target = lastFocusBeforeMenu && typeof lastFocusBeforeMenu.focus === 'function'
        ? lastFocusBeforeMenu
        : menuToggle;
      target.focus({ preventScroll: true });
    }
  };

  if (menuToggle && mobileMenu) {
    menuToggle.addEventListener('click', () => {
      if (mobileMenu.hidden) openMenu();
      else closeMenu();
    });

    mobileMenu.addEventListener('click', (event) => {
      if (event.target.closest('a')) closeMenu(false);
    });

    doc.addEventListener('keydown', (event) => {
      if (mobileMenu.hidden) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeMenu(true);
        return;
      }
      if (event.key !== 'Tab') return;
      const menuFocusable = getMenuFocusable();
      const focusables = [menuToggle, ...menuFocusable];
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && doc.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && doc.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 1040 && !mobileMenu.hidden) closeMenu(false);
    });
  }

  /* ---------- Portfolio filters ---------- */
  const filterButtons = Array.from(doc.querySelectorAll('.filter-btn'));
  const casesGrid = doc.getElementById('casesGrid');

  if (casesGrid && filterButtons.length) {
    const cards = Array.from(casesGrid.querySelectorAll('.case-card'));
    const filterStatus = doc.getElementById('filterStatus');

    const applyFilter = (filter) => {
      filterButtons.forEach((btn) => {
        btn.setAttribute('aria-pressed', btn.dataset.filter === filter ? 'true' : 'false');
      });

      cards.forEach((card) => {
        const matches = filter === 'all' || card.dataset.category === filter;
        card.hidden = !matches;
        card.classList.remove('is-last-visible');
      });

      const visible = cards.filter((card) => !card.hidden);
      const isFiltered = filter !== 'all';
      casesGrid.classList.toggle('is-filtered', isFiltered);
      casesGrid.classList.toggle('is-odd', isFiltered && visible.length % 2 === 1);
      casesGrid.classList.toggle('is-single', isFiltered && visible.length === 1);

      if (isFiltered && visible.length) {
        visible[visible.length - 1].classList.add('is-last-visible');
      }

      if (filterStatus) {
        filterStatus.textContent = `Показано проектов: ${visible.length}`;
      }
    };

    filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => applyFilter(btn.dataset.filter || 'all'));
    });
  }

  /* ---------- FAQ: keep one answer open ---------- */
  const faqItems = Array.from(doc.querySelectorAll('.faq-item'));
  faqItems.forEach((item) => {
    const summary = item.querySelector('summary');
    if (summary) {
      summary.addEventListener('click', () => {
        if (item.open) return;
        faqItems.forEach((other) => {
          if (other !== item && other.open) other.open = false;
        });
      });
    }
    item.addEventListener('toggle', () => {
      if (!item.open) return;
      faqItems.forEach((other) => {
        if (other !== item && other.open) other.open = false;
      });
    });
  });

  /* ---------- Copy email ---------- */
  const copyToClipboard = async (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (error) {
        /* fall back below */
      }
    }
    const helper = doc.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.top = '0';
    helper.style.left = '-9999px';
    doc.body.appendChild(helper);
    helper.select();
    let copied = false;
    try {
      copied = doc.execCommand('copy');
    } catch (error) {
      copied = false;
    }
    helper.remove();
    return copied;
  };

  doc.querySelectorAll('[data-copy]').forEach((button) => {
    const label = button.querySelector('span');
    const originalLabel = label ? label.textContent : '';
    let resetTimer = null;
    button.addEventListener('click', async () => {
      const copied = await copyToClipboard(button.dataset.copy || '');
      if (label) label.textContent = copied ? 'Скопировано' : 'Выделите адрес';
      button.classList.toggle('is-copied', copied);
      if (resetTimer) window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        if (label) label.textContent = originalLabel;
        button.classList.remove('is-copied');
      }, 2200);
    });
  });

  /* ---------- Preset service buttons ---------- */
  const planToService = {
    landing: 'Новый сайт',
    corporate: 'Новый сайт',
    shop: 'Интернет-магазин',
  };

  doc.querySelectorAll('[data-plan], [data-preset-service]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const serviceSelect = doc.getElementById('service');
      if (!serviceSelect) return;
      const value = trigger.dataset.presetService || planToService[trigger.dataset.plan] || '';
      if (!value) return;
      serviceSelect.value = value;
      serviceSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
  });

  /* ---------- Contact form: validation + Telegram notification ---------- */
  const form = doc.getElementById('project-form');
  if (form) {
    const status = doc.getElementById('formStatus');
    const submitBtn = form.querySelector('button[type="submit"]');
    const submitDefault = submitBtn ? submitBtn.innerHTML : '';
    let formStartedAt = Date.now();
    let sending = false;
    const fields = {
      name: {
        el: doc.getElementById('name'),
        error: doc.getElementById('name-error'),
        validate: (value) => (value.trim().length >= 2 ? '' : 'Напишите, как к вам обращаться.'),
      },
      contact: {
        el: doc.getElementById('contact-info'),
        error: doc.getElementById('contact-error'),
        validate: (value) => {
          const trimmed = value.trim();
          if (!trimmed) return 'Оставьте email или ник в Telegram.';
          if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) return '';
          if (/^@[A-Za-z0-9_]{4,}$/.test(trimmed)) return '';
          return 'Укажите email (name@mail.ru) или Telegram-ник, начинающийся с @.';
        },
      },
      service: {
        el: doc.getElementById('service'),
        error: doc.getElementById('service-error'),
        validate: (value) => (value ? '' : 'Выберите, что нужно сделать.'),
      },
      message: {
        el: doc.getElementById('message'),
        error: doc.getElementById('message-error'),
        validate: (value) => (value.trim().length >= 10 ? '' : 'Опишите задачу хотя бы в одном предложении.'),
      },
      consent: {
        el: doc.getElementById('consent'),
        error: doc.getElementById('consent-error'),
        validate: (_value, el) => (el.checked ? '' : 'Нужно согласие на обработку данных.'),
        isCheckbox: true,
      },
    };

    const fieldKeys = Object.keys(fields);

    const setFieldError = (key, message) => {
      const field = fields[key];
      if (!field || !field.el) return;
      if (field.error) field.error.textContent = message;
      if (message) field.el.setAttribute('aria-invalid', 'true');
      else field.el.removeAttribute('aria-invalid');
    };

    const validateField = (key) => {
      const field = fields[key];
      if (!field || !field.el) return true;
      const message = field.validate(field.el.value, field.el);
      setFieldError(key, message);
      return !message;
    };

    fieldKeys.forEach((key) => {
      const field = fields[key];
      if (!field || !field.el) return;
      const eventName = field.isCheckbox || field.el.tagName === 'SELECT' ? 'change' : 'input';
      field.el.addEventListener(eventName, () => {
        if (field.el.getAttribute('aria-invalid') === 'true') validateField(key);
      });
    });

    const setStatus = (isError, title, text, linkHref, linkLabel = 'Открыть письмо в почтовом клиенте') => {
      if (!status) return;
      status.replaceChildren();
      status.classList.toggle('is-error', Boolean(isError));
      const strong = doc.createElement('strong');
      strong.textContent = title;
      const body = doc.createTextNode(text);
      const fragment = [strong, body];
      if (linkHref) {
        const fallback = doc.createElement('a');
        fallback.href = linkHref;
        fallback.textContent = linkLabel;
        fragment.push(doc.createElement('br'), fallback);
      }
      status.append(...fragment);
      status.hidden = false;
    };

    const setSending = (busy) => {
      sending = busy;
      if (!submitBtn) return;
      submitBtn.disabled = busy;
      submitBtn.setAttribute('aria-busy', busy ? 'true' : 'false');
      submitBtn.innerHTML = busy ? 'Отправляем…' : submitDefault;
    };

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (sending) return;
      if (status) {
        status.hidden = true;
        status.textContent = '';
        status.classList.remove('is-error');
      }

      let firstInvalid = null;
      fieldKeys.forEach((key) => {
        const ok = validateField(key);
        if (!ok && !firstInvalid) firstInvalid = fields[key].el;
      });

      if (firstInvalid) {
        firstInvalid.focus({ preventScroll: false });
        return;
      }

      const name = fields.name.el.value.trim();
      const contact = fields.contact.el.value.trim();
      const service = fields.service.el.value;
      const budgetEl = doc.getElementById('budget');
      const budget = budgetEl ? budgetEl.value.trim() : '';
      const message = fields.message.el.value.trim();
      const subject = `Заявка с сайта: ${name} — ${service}`;
      const mailBody = [
        `Имя: ${name}`,
        `Контакт: ${contact}`,
        `Задача: ${service}`,
        `Бюджет: ${budget || 'не указан'}`,
        '',
        'Описание задачи:',
        message,
        '',
        'Согласие на обработку персональных данных: получено.',
      ].join('\n');
      const mailto = `mailto:hello@diboard.ru?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(mailBody)}`;
      const honeypot = form.querySelector('[name="website"]');
      const payload = {
        name,
        contact,
        service,
        budget,
        message,
        consent: fields.consent.el.checked,
        website: honeypot ? honeypot.value : '',
        startedAt: formStartedAt,
        page: window.location.href,
      };

      // На статическом зеркале GitHub Pages нет backend: сохраняем прежний сценарий с письмом.
      if (/\.github\.io$/i.test(window.location.hostname)) {
        setStatus(false, 'Заявка собрана.', 'Открываем почтовый клиент — отправьте письмо, чтобы заявка дошла до нас.', mailto, 'Открыть письмо ещё раз');
        window.location.href = mailto;
        return;
      }

      setSending(true);
      let response = null;
      let data = null;
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 18000);
      try {
        response = await fetch('/api/lead', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        try {
          data = await response.json();
        } catch (_error) {
          data = null;
        }
      } catch (_error) {
        response = null;
      } finally {
        window.clearTimeout(timeout);
        setSending(false);
      }

      if (response && response.ok && data && data.ok === true) {
        setStatus(false, 'Заявка отправлена.', 'Спасибо! Мы получили обращение и свяжемся с вами по указанному контакту.');
        form.reset();
        fieldKeys.forEach((key) => setFieldError(key, ''));
        formStartedAt = Date.now();
        if (status) {
          status.focus({ preventScroll: true });
          status.scrollIntoView({ block: 'nearest' });
        }
        return;
      }

      if (data && data.errors && typeof data.errors === 'object') {
        let serverFirstInvalid = null;
        Object.keys(data.errors).forEach((key) => {
          if (!fields[key]) return;
          setFieldError(key, String(data.errors[key] || ''));
          if (!serverFirstInvalid && fields[key].el) serverFirstInvalid = fields[key].el;
        });
        if (serverFirstInvalid) {
          serverFirstInvalid.focus();
          return;
        }
      }

      const detail = data && typeof data.message === 'string' && data.message.trim()
        ? data.message.trim()
        : 'Проверьте соединение и попробуйте ещё раз.';
      setStatus(true, 'Не удалось отправить заявку.', detail, mailto);
      if (status) {
        status.focus({ preventScroll: true });
        status.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  /* ---------- Digital Identity Brand: переводы по наведению и нажатию ---------- */
  const identityNodes = Array.from(doc.querySelectorAll('.identity-hub, .identity-node'));
  if (identityNodes.length) {
    const setIdentityActive = (target) => {
      identityNodes.forEach((node) => {
        const active = node === target;
        node.classList.toggle('is-active', active);
        node.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    };

    identityNodes.forEach((node) => {
      node.addEventListener('click', () => {
        const wasActive = node.classList.contains('is-active');
        setIdentityActive(wasActive ? null : node);
      });
    });

    doc.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      const active = identityNodes.find((node) => node.classList.contains('is-active'));
      if (!active) return;
      setIdentityActive(null);
      active.focus({ preventScroll: true });
    });
  }

  /* ---------- 3D viewer: lazy load near the section ---------- */
  const threeSection = doc.getElementById('three-d');
  if (threeSection) {
    let started = false;
    const startThree = () => {
      if (started) return;
      started = true;
      import('./three-viewer.min.js?v=20261224-1')
        .then((mod) => mod.initThreeExperience(threeSection))
        .catch((error) => {
          console.warn('3D-вьюер не загрузился, остаётся статичный рендер:', error);
          const card = threeSection.querySelector('#threeViewer');
          const note = threeSection.querySelector('#viewerNote');
          const loadingEl = threeSection.querySelector('#viewerLoading');
          if (card) {
            card.classList.remove('is-ready');
            card.classList.add('is-fallback');
            card.setAttribute('aria-busy', 'false');
          }
          if (loadingEl) loadingEl.hidden = true;
          if (note) {
            note.textContent = 'Интерактивная 3D-сцена временно недоступна — показан статичный рендер. Модель можно скачать в формате GLB.';
            note.hidden = false;
          }
          threeSection.querySelectorAll('.palette-btn, [data-action]').forEach((button) => {
            button.disabled = true;
          });
        });
    };

    if ('IntersectionObserver' in window) {
      const threeObserver = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            threeObserver.disconnect();
            startThree();
          }
        },
        { rootMargin: '700px 0px' },
      );
      threeObserver.observe(threeSection);
    } else {
      startThree();
    }
  }

  /* ---------- Reflect reduced-motion preference in ticker pause ---------- */
  const ticker = doc.querySelector('.ticker');
  if (ticker && reduceMotion.matches) {
    ticker.setAttribute('data-reduced-motion', 'true');
  }
})();
