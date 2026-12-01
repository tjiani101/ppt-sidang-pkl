/**
 * Slide deck controller with interruptible WAAPI directional transitions,
 * keyboard/swipe navigation, URL hash sync, speaker cue drawer, laser pointer,
 * and accessible 15-slide overview.
 */

const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const DUR_IN = 320;
const DUR_OUT = 220;

const slides = Array.from(document.querySelectorAll('.slide'));
const totalSlides = slides.length;

const progressFill = document.getElementById('progressFill');
const currentSlideNum = document.getElementById('currentSlideNum');
const totalSlideNum = document.getElementById('totalSlideNum');
const prevSlideBtn = document.getElementById('prevSlideBtn');
const nextSlideBtn = document.getElementById('nextSlideBtn');
const slideAnnouncer = document.getElementById('slideAnnouncer');
const overviewDialog = document.getElementById('overviewDialog');
const overviewGrid = document.getElementById('overviewGrid');
const startDeckBtn = document.getElementById('startDeckBtn');
const restartDeckBtn = document.getElementById('restartDeckBtn');
const speakerDrawer = document.getElementById('speakerDrawer');
const toggleNotesBtn = document.getElementById('toggleNotesBtn');
const toggleLaserBtn = document.getElementById('toggleLaserBtn');
const laserDot = document.getElementById('laserDot');

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const activeAnimations = new WeakMap();

let currentIndex = 0;
let laserEnabled = false;

/** Format two-digit slide number with leading zero. */
function padTwo(num) {
  return String(num).padStart(2, '0');
}

/** Cancel any in-flight WAAPI animations on an element. */
function cancelAnimations(el) {
  const prevAnim = activeAnimations.get(el);
  if (prevAnim) {
    prevAnim.cancel();
    activeAnimations.delete(el);
  }
}

/** Sync HUD theme, progress scale, counters, buttons, and overview active tile. */
function syncChrome(index) {
  const activeSlide = slides[index];
  const isDark = activeSlide.dataset.theme === 'dark';

  document.body.classList.toggle('is-dark-slide', isDark);

  if (progressFill) {
    progressFill.style.transform = `scaleX(${(index + 1) / totalSlides})`;
  }
  if (currentSlideNum) {
    currentSlideNum.textContent = padTwo(index + 1);
  }
  if (totalSlideNum) {
    totalSlideNum.textContent = padTwo(totalSlides);
  }
  if (prevSlideBtn) {
    prevSlideBtn.disabled = index === 0;
  }
  if (nextSlideBtn) {
    nextSlideBtn.disabled = index === totalSlides - 1;
  }

  const title = activeSlide.dataset.title || `Slide ${index + 1}`;
  if (slideAnnouncer) {
    slideAnnouncer.textContent = `Slide ${index + 1} dari ${totalSlides}: ${title}`;
  }

  if (overviewGrid) {
    overviewGrid.querySelectorAll('.overview-card').forEach((card, i) => {
      card.classList.toggle('is-current', i === index);
      card.setAttribute('aria-current', i === index ? 'page' : 'false');
    });
  }

  const targetHash = `#slide-${index + 1}`;
  if (window.location.hash !== targetHash) {
    history.replaceState(null, '', targetHash);
  }

  window.dispatchEvent(new CustomEvent('slidechange', { detail: { index, title } }));
}

/** Navigate to target slide index with directional spatial choreography. */
export function goToSlide(targetIndex, { immediate = false } = {}) {
  const clamped = Math.max(0, Math.min(totalSlides - 1, targetIndex));
  if (clamped === currentIndex && !immediate) return;

  const outgoing = slides[currentIndex];
  const incoming = slides[clamped];
  const direction = clamped > currentIndex ? 1 : -1;
  const reduceMotion = reducedMotionQuery.matches || immediate;

  slides.forEach((slide) => {
    cancelAnimations(slide);
    if (slide !== outgoing && slide !== incoming) {
      slide.classList.remove('is-active', 'is-transitioning');
      slide.style.opacity = '';
      slide.style.transform = '';
    }
  });

  currentIndex = clamped;
  incoming.scrollTop = 0;
  syncChrome(clamped);

  if (reduceMotion) {
    if (outgoing && outgoing !== incoming) {
      outgoing.classList.remove('is-active', 'is-transitioning');
      outgoing.style.opacity = '';
      outgoing.style.transform = '';
    }
    incoming.classList.add('is-active');
    incoming.style.opacity = '';
    incoming.style.transform = '';
    return;
  }

  if (outgoing && outgoing !== incoming) {
    outgoing.classList.remove('is-active');
    outgoing.classList.add('is-transitioning');

    const outAnim = outgoing.animate(
      [
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
        { opacity: 0, transform: `translate3d(${-28 * direction}px, 0, 0)` },
      ],
      { duration: DUR_OUT, easing: EASE_OUT, fill: 'forwards' }
    );

    activeAnimations.set(outgoing, outAnim);
    outAnim.onfinish = () => {
      outgoing.classList.remove('is-transitioning');
      outgoing.style.opacity = '';
      outgoing.style.transform = '';
      outAnim.cancel();
      activeAnimations.delete(outgoing);
    };
  }

  incoming.classList.add('is-active', 'is-transitioning');
  const inAnim = incoming.animate(
    [
      { opacity: 0, transform: `translate3d(${34 * direction}px, 0, 0)` },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ],
    { duration: DUR_IN, easing: EASE_OUT, fill: 'forwards' }
  );

  activeAnimations.set(incoming, inAnim);
  inAnim.onfinish = () => {
    incoming.classList.remove('is-transitioning');
    incoming.style.opacity = '';
    incoming.style.transform = '';
    inAnim.cancel();
    activeAnimations.delete(incoming);
  };
}

/** Toggle discreet speaker cue drawer visibility. */
function toggleSpeakerNotes(forceState) {
  if (!speakerDrawer) return;
  const shouldOpen = typeof forceState === 'boolean' ? forceState : speakerDrawer.hidden;
  speakerDrawer.hidden = !shouldOpen;
  if (toggleNotesBtn) {
    toggleNotesBtn.setAttribute('aria-pressed', String(shouldOpen));
  }
}

/** Toggle virtual laser pointer overlay for projector presentation. */
function toggleLaserPointer(forceState) {
  if (!laserDot) return;
  laserEnabled = typeof forceState === 'boolean' ? forceState : !laserEnabled;
  if (!laserEnabled) {
    laserDot.classList.remove('is-visible');
  }
  if (toggleLaserBtn) {
    toggleLaserBtn.setAttribute('aria-pressed', String(laserEnabled));
  }
}

/** Build Overview grid cards dynamically from slide sections. */
function initOverviewGrid() {
  if (!overviewGrid) return;
  overviewGrid.textContent = '';

  slides.forEach((slide, index) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'overview-card';

    const numSpan = document.createElement('span');
    numSpan.className = 'overview-num';
    numSpan.textContent = padTwo(index + 1);

    const titleSpan = document.createElement('span');
    titleSpan.className = 'overview-title';
    titleSpan.textContent = slide.dataset.title || `Slide ${index + 1}`;

    btn.append(numSpan, titleSpan);
    btn.addEventListener('click', () => {
      overviewDialog?.close();
      goToSlide(index);
    });
    overviewGrid.appendChild(btn);
  });
}

/** Wire modal open/close triggers cleanly. */
function initDialogs() {
  document.querySelectorAll('[data-open-overview]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      if (overviewDialog && !overviewDialog.open) {
        overviewDialog.showModal();
      }
    });
  });

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.closeDialog);
      target?.close();
    });
  });

  document.querySelectorAll('dialog.modal-dialog').forEach((dialog) => {
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        dialog.close();
      }
    });
  });
}

/** Wire keyboard, button, pointer, and swipe navigation. */
function initInputNavigation() {
  prevSlideBtn?.addEventListener('click', () => goToSlide(currentIndex - 1));
  nextSlideBtn?.addEventListener('click', () => goToSlide(currentIndex + 1));
  startDeckBtn?.addEventListener('click', () => goToSlide(1));
  restartDeckBtn?.addEventListener('click', () => goToSlide(0));

  document.querySelectorAll('[data-jump-slide]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.jumpSlide);
      if (!Number.isNaN(idx)) goToSlide(idx);
    });
  });

  document.querySelectorAll('[data-toggle-notes]').forEach((btn) => {
    btn.addEventListener('click', () => toggleSpeakerNotes());
  });

  toggleLaserBtn?.addEventListener('click', () => toggleLaserPointer());

  window.addEventListener('pointermove', (e) => {
    if (!laserEnabled || !laserDot) return;
    laserDot.classList.add('is-visible');
    laserDot.style.transform = `translate3d(${e.clientX - 7}px, ${e.clientY - 7}px, 0)`;
  });

  document.addEventListener('pointerleave', () => {
    laserDot?.classList.remove('is-visible');
  });

  document.addEventListener('keydown', (e) => {
    const anyDialogOpen = Boolean(document.querySelector('dialog[open]'));
    const keyLower = e.key.toLowerCase();

    if (keyLower === 'g' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (overviewDialog?.open) {
        overviewDialog.close();
      } else if (!anyDialogOpen) {
        overviewDialog?.showModal();
      }
      return;
    }

    if (keyLower === 'n' && !e.metaKey && !e.ctrlKey && !e.altKey && !anyDialogOpen) {
      e.preventDefault();
      toggleSpeakerNotes();
      return;
    }

    if (keyLower === 'l' && !e.metaKey && !e.ctrlKey && !e.altKey && !anyDialogOpen) {
      e.preventDefault();
      toggleLaserPointer();
      return;
    }

    if (e.key === 'Escape' && !anyDialogOpen && speakerDrawer && !speakerDrawer.hidden) {
      toggleSpeakerNotes(false);
      return;
    }

    if (anyDialogOpen) return;

    const tag = e.target?.tagName;
    const isInteractive =
      tag === 'BUTTON' ||
      tag === 'A' ||
      tag === 'INPUT' ||
      e.target?.getAttribute?.('role') === 'tab' ||
      e.target?.getAttribute?.('role') === 'button';

    if (e.key === 'ArrowRight' || e.key === 'PageDown') {
      e.preventDefault();
      goToSlide(currentIndex + 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      e.preventDefault();
      goToSlide(currentIndex - 1);
    } else if (e.key === ' ' && !isInteractive) {
      e.preventDefault();
      goToSlide(currentIndex + 1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      goToSlide(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      goToSlide(totalSlides - 1);
    }
  });

  // Touch swipe support for mobile/tablet
  let touchStartX = 0;
  let touchStartY = 0;

  document.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1 || document.querySelector('dialog[open]')) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    },
    { passive: true }
  );

  document.addEventListener(
    'touchend',
    (e) => {
      if (e.changedTouches.length !== 1 || document.querySelector('dialog[open]')) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;

      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) goToSlide(currentIndex + 1);
        else goToSlide(currentIndex - 1);
      }
    },
    { passive: true }
  );
}

/** Attach loading & fallback handlers on all slide photos. */
function initImageStates() {
  document.querySelectorAll('.photo-frame img').forEach((img) => {
    const frame = img.closest('.photo-frame');
    if (!frame) return;

    if (img.complete) {
      if (img.naturalWidth === 0) frame.classList.add('is-error');
      return;
    }

    frame.classList.add('is-loading');
    img.addEventListener('load', () => {
      frame.classList.remove('is-loading', 'is-error');
    });
    img.addEventListener('error', () => {
      frame.classList.remove('is-loading');
      frame.classList.add('is-error');
    });
  });
}

/** Initialize slide state from URL hash (#slide-N). */
function initInitialSlide() {
  const match = window.location.hash.match(/^#slide-(\d+)$/);
  const initialIdx = match ? Math.max(0, Math.min(totalSlides - 1, Number(match[1]) - 1)) : 0;
  goToSlide(initialIdx, { immediate: true });
}

initOverviewGrid();
initDialogs();
initInputNavigation();
initImageStates();
initInitialSlide();
