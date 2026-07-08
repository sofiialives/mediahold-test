(() => {
    'use strict';

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* =========================================================
       HERO VIDEO — basic setup, independent of everything below.
       ========================================================= */

    const heroVideo = document.getElementById('heroVideo');
    if (heroVideo) {
        const reveal = () => heroVideo.classList.add('has-src');
        if (heroVideo.readyState >= 1) {
            reveal();
        } else {
            heroVideo.addEventListener('loadedmetadata', reveal, { once: true });
        }
        heroVideo.addEventListener('error', () => {
            const code = heroVideo.error ? heroVideo.error.code : 'unknown';
            console.warn('[Cosmic] hero video failed to load (error code ' + code + ').');
            heroVideo.classList.remove('has-src');
        });
    }

    document.querySelectorAll('.guide-video').forEach((video) => {
        video.addEventListener('mouseenter', () => video.play().catch(() => {}));
        video.addEventListener('mouseleave', () => { video.pause(); video.currentTime = 0; });
    });

    /* ---------- GSAP / ScrollTrigger / Lenis wiring ---------- */

    const gsapCoreReady = typeof window.gsap !== 'undefined';
    const scrollTriggerReady = gsapCoreReady && typeof window.ScrollTrigger !== 'undefined';
    if (scrollTriggerReady) gsap.registerPlugin(ScrollTrigger);

    let lenis = null;
    if (!prefersReducedMotion && window.Lenis) {
        try {
            lenis = new Lenis({ duration: 1.1, smoothWheel: true, wheelMultiplier: 1 });
            if (scrollTriggerReady) lenis.on('scroll', ScrollTrigger.update);
            if (gsapCoreReady) {
                gsap.ticker.add((time) => lenis.raf(time * 1000));
                gsap.ticker.lagSmoothing(0);
            } else {
                const raf = (time) => { lenis.raf(time); requestAnimationFrame(raf); };
                requestAnimationFrame(raf);
            }
        } catch (err) {
            console.warn('[Cosmic] Lenis failed to initialize, using native scroll.', err);
            lenis = null;
        }
    }

    document.querySelectorAll('a[href^="#"]').forEach((a) => {
        const target = a.getAttribute('href');
        if (!target || target === '#') return;
        a.addEventListener('click', (e) => {
            const dest = document.querySelector(target);
            if (!dest) return;
            e.preventDefault();
            if (lenis) {
                lenis.scrollTo(dest, { offset: -96 });
            } else {
                dest.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
            }
        });
    });

    /* =========================================================
       SECTION REVEAL ANIMATIONS — everything below the Hero.
       Simple fade + rise as each block enters the viewport.
       ========================================================= */

    if (scrollTriggerReady && !prefersReducedMotion) {
        function revealGroup(selector, vars = {}) {
            const els = gsap.utils.toArray(selector);
            if (!els.length) return;
            gsap.set(els, { opacity: 0, y: 36, ...vars.from });
            ScrollTrigger.batch(els, {
                start: 'top 85%',
                onEnter: (batch) => gsap.to(batch, {
                    opacity: 1,
                    y: 0,
                    duration: 0.9,
                    ease: 'power3.out',
                    stagger: 0.12,
                    ...vars.to
                })
            });
        }

        revealGroup('.about h2, .about p, .about .cta-list');
        revealGroup('.features-list li');
        revealGroup('.team-tabs, .team-cards li');
        revealGroup('.packages-grid .package');
        revealGroup('.guide-list li');
        revealGroup('.booking-form-col > *, .booking-visual');
        revealGroup('.site-footer > *');

        // Steps: alternate the entrance direction to match the reversed layout.
        gsap.utils.toArray('.step').forEach((step) => {
            const fromLeft = !step.classList.contains('step-reverse');
            gsap.set(step, { opacity: 0, x: fromLeft ? -50 : 50 });
            ScrollTrigger.create({
                trigger: step,
                start: 'top 82%',
                onEnter: () => gsap.to(step, { opacity: 1, x: 0, duration: 0.9, ease: 'power3.out' })
            });
        });

        // Subtle parallax drift on package art as it scrolls through view.
        gsap.utils.toArray('.package').forEach((pkg) => {
            gsap.to(pkg, {
                backgroundPosition: '50% 30%',
                ease: 'none',
                scrollTrigger: {
                    trigger: pkg,
                    start: 'top bottom',
                    end: 'bottom top',
                    scrub: true
                }
            });
        });

        // Team card images: gentle scale-settle as they enter.
        gsap.utils.toArray('.team-cards img').forEach((img) => {
            gsap.fromTo(img, { scale: 1.15 }, {
                scale: 1,
                ease: 'none',
                scrollTrigger: {
                    trigger: img,
                    start: 'top bottom',
                    end: 'top 60%',
                    scrub: true
                }
            });
        });
    } else if (!scrollTriggerReady) {
        console.warn('[Cosmic] ScrollTrigger did not load from ./vendor — section reveal animations skipped, content stays visible/static.');
    }

    // Images (team photos, package backgrounds) can finish loading after
    // ScrollTrigger already measured section positions, silently throwing
    // off every trigger below the images. Recalculate once everything has
    // actually loaded.
    if (scrollTriggerReady) {
        window.addEventListener('load', () => ScrollTrigger.refresh());
    }

    /* =========================================================
       HERO — four scroll-gated chapters. Each scroll/swipe attempt
       triggers ONE chunk of video to auto-play on its own up to
       that chapter's checkpoint, while its text slides in from the
       side. A cooldown after each chapter absorbs the burst of wheel
       events a single physical scroll gesture generates, so one
       swipe can't blow through multiple chapters at once.
       ========================================================= */

    const heroTitle = document.querySelector('.hero h1');
    const heroProgressBar = document.getElementById('heroProgressBar');

    const heroChapters = [
        { el: document.querySelector('.hero-moment.pos-left'), fromX: -80 },
        { el: document.querySelector('.hero-moment.pos-right'), fromX: 80 },
        { el: document.querySelector('.hero-moment.pos-top'), fromX: -80 },
        { el: document.querySelector('.hero-moment.pos-bottom'), fromX: 80 }
    ].filter((c) => c.el);

    if (!heroTitle || !heroChapters.length) {
        // Hero markup not found — nothing to wire up.
    } else if (prefersReducedMotion) {
        gsap.set(heroChapters.map((c) => c.el), { display: 'none' });
    } else if (!gsapCoreReady) {
        console.warn('[Cosmic] gsap did not load from ./vendor — hero choreography skipped, page scrolls normally.');
    } else {
        gsap.set(heroChapters.map((c) => c.el), { opacity: 0 });
        heroChapters.forEach((c) => gsap.set(c.el, { x: c.fromX }));

        let heroLocked = false;
        let heroDone = false;
        let chapterActive = false;
        let cooldownActive = false;
        let currentChapter = 0;
        let scrollLockY = 0;
        let touchStartY = 0;

        const COOLDOWN_MS = 550;
        const TOTAL_CHAPTERS = heroChapters.length;
        const CHAPTER_DURATION_SECONDS = 3; // fixed length per chapter, not proportional to video length

        function setProgressBar(chapterIndex) {
            // Discrete fill (0/25/50/75/100%) tied to completed chapters —
            // not raw video currentTime — so it can never look "stuck" or
            // desync when a chapter pauses the video mid-clip.
            if (!heroProgressBar) return;
            const pct = (chapterIndex / TOTAL_CHAPTERS) * 100;
            heroProgressBar.style.width = `${pct}%`;
        }

        function lockScroll() {
            if (heroLocked) return;
            heroLocked = true;
            scrollLockY = window.scrollY;
            document.body.style.position = 'fixed';
            document.body.style.top = `-${scrollLockY}px`;
            document.body.style.left = '0';
            document.body.style.right = '0';
            document.body.style.width = '100%';
            document.body.style.touchAction = 'none';
            if (lenis) lenis.stop();
        }

        function unlockScroll() {
            heroLocked = false;
            document.body.style.position = '';
            document.body.style.top = '';
            document.body.style.left = '';
            document.body.style.right = '';
            document.body.style.width = '';
            document.body.style.touchAction = '';
            window.scrollTo(0, scrollLockY);
            if (lenis) lenis.start();
            // Toggling body to position:fixed and back (the scroll-lock trick)
            // can leave ScrollTrigger's cached start/end positions for every
            // OTHER section stale, since those triggers were measured back at
            // page load, before this layout shift ever happened. Without this,
            // the about/features/team/etc. reveal animations can silently
            // never fire, or fire at the wrong scroll position.
            if (scrollTriggerReady) {
                requestAnimationFrame(() => ScrollTrigger.refresh());
            }
        }

        function getCheckpointTime(index, duration) {
            const target = CHAPTER_DURATION_SECONDS * (index + 1);
            // Cap at the video's real length, in case it's shorter than
            // 4 x 3s = 12s total.
            return isFinite(duration) && duration > 0 ? Math.min(target, duration) : target;
        }

        function finishAllChapters() {
            heroDone = true;
            setProgressBar(TOTAL_CHAPTERS);
            unlockScroll();
            window.removeEventListener('wheel', onWheel);
            window.removeEventListener('touchstart', onTouchStart);
            window.removeEventListener('touchmove', onTouchMove);
            window.removeEventListener('keydown', onKeydown);
        }

        function startCooldown() {
            cooldownActive = true;
            setTimeout(() => {
                cooldownActive = false;
            }, COOLDOWN_MS);
        }

        function playChapter() {
            if (heroDone || chapterActive || cooldownActive || currentChapter >= TOTAL_CHAPTERS) return;
            chapterActive = true;
            lockScroll();

            const chapter = heroChapters[currentChapter];

            heroChapters.forEach((c) => {
                if (c !== chapter) gsap.set(c.el, { opacity: 0 });
            });

            const tl = gsap.timeline();
            if (currentChapter === 0) {
                tl.to(heroTitle, { opacity: 0, duration: 0.5 }, 0);
            }
            tl.to(chapter.el, { opacity: 1, x: 0, duration: 0.6, ease: 'power2.out' }, 0);

            let advanced = false;
            function advance() {
                // Guards against this exact chapter's advance() ever firing
                // twice (e.g. onTime AND a leftover timer both resolving).
                if (advanced) return;
                advanced = true;
                gsap.to(chapter.el, { opacity: 0, x: -chapter.fromX * 0.35, duration: 0.4, overwrite: true });
                currentChapter++;
                setProgressBar(currentChapter);
                chapterActive = false;
                if (currentChapter >= TOTAL_CHAPTERS) {
                    if (heroVideo) heroVideo.pause();
                    finishAllChapters();
                } else {
                    startCooldown();
                }
            }

            if (heroVideo) {
                const target = getCheckpointTime(currentChapter, heroVideo.duration);
                const startPlay = () => {
                    heroVideo.play().catch(() => advance());
                    const startedAt = heroVideo.currentTime;
                    let safetyTimer = null;
                    const onTime = () => {
                        // Small epsilon: currentTime granularity means it can
                        // land just under the exact target and never fire again.
                        if (heroVideo.currentTime >= target - 0.12) {
                            cleanup();
                            advance();
                        }
                    };
                    const onEnded = () => { cleanup(); advance(); };
                    function cleanup() {
                        heroVideo.pause();
                        heroVideo.removeEventListener('timeupdate', onTime);
                        heroVideo.removeEventListener('ended', onEnded);
                        // This was the actual bug: if a chapter finished via
                        // onTime/onEnded, this safety timer kept running in
                        // the background and fired late — during the NEXT
                        // chapter — incorrectly closing it out early using
                        // this (stale) chapter's own closure. Clearing it
                        // here is the fix.
                        if (safetyTimer) {
                            clearTimeout(safetyTimer);
                            safetyTimer = null;
                        }
                    }
                    heroVideo.addEventListener('timeupdate', onTime);
                    heroVideo.addEventListener('ended', onEnded, { once: true });
                    const remaining = Math.max(0.5, target - startedAt);
                    safetyTimer = setTimeout(() => {
                        cleanup();
                        if (chapterActive) advance();
                    }, (remaining + 2.5) * 1000);
                };
                if (heroVideo.readyState >= 1) {
                    startPlay();
                } else {
                    let fallbackTimer = setTimeout(() => { if (chapterActive) advance(); }, 2500);
                    heroVideo.addEventListener('loadedmetadata', () => {
                        clearTimeout(fallbackTimer);
                        startPlay();
                    }, { once: true });
                }
            } else {
                setTimeout(() => { if (chapterActive) advance(); }, 1500);
            }
        }

        function onWheel(e) {
            if (heroDone || window.scrollY > 4) return;
            if (e.deltaY > 0) {
                e.preventDefault();
                if (!chapterActive && !cooldownActive) playChapter();
            }
        }
        function onTouchStart(e) {
            touchStartY = e.touches[0].clientY;
        }
        function onTouchMove(e) {
            if (heroDone || window.scrollY > 4) return;
            const dy = touchStartY - e.touches[0].clientY;
            if (dy > 5) {
                e.preventDefault();
                if (!chapterActive && !cooldownActive) playChapter();
            }
        }
        function onKeydown(e) {
            if (heroDone || window.scrollY > 4) return;
            if (['ArrowDown', 'PageDown', ' '].includes(e.key)) {
                e.preventDefault();
                if (!chapterActive && !cooldownActive) playChapter();
            }
        }

        window.addEventListener('wheel', onWheel, { passive: false });
        window.addEventListener('touchstart', onTouchStart, { passive: true });
        window.addEventListener('touchmove', onTouchMove, { passive: false });
        window.addEventListener('keydown', onKeydown);
    }
})();