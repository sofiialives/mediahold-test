(() => {
    'use strict';

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* =========================================================
       HERO VIDEO — reveal as soon as it has a frame to show,
       independent of GSAP. If a src is dropped onto #heroVideo
       later, it displays immediately and, once GSAP is confirmed
       below, starts scrubbing with scroll instead of playing free.
       ========================================================= */

    const heroVideo = document.getElementById('heroVideo');
    if (heroVideo) {
        const reveal = () => heroVideo.classList.add('has-src');
        if (heroVideo.readyState >= 1) {
            reveal();
        } else {
            heroVideo.addEventListener('loadedmetadata', reveal, { once: true });
        }
        heroVideo.addEventListener('loadedmetadata', () => {
            console.log('[Cosmic] hero video metadata loaded — duration:', heroVideo.duration, 'readyState:', heroVideo.readyState);
            if (!isFinite(heroVideo.duration)) {
                console.warn('[Cosmic] hero video duration is not finite (Infinity/NaN). This almost always means the MP4 was exported without "faststart" (its moov atom is at the end of the file), which breaks scroll-scrubbing. Fix: ffmpeg -i banner.mp4 -movflags +faststart -c copy banner-fixed.mp4');
            }
            if (window.ScrollTrigger) ScrollTrigger.refresh();
        }, { once: true });
        heroVideo.addEventListener('error', () => {
            const code = heroVideo.error ? heroVideo.error.code : 'unknown';
            console.warn('[Cosmic] hero video failed to load (error code ' + code + '). Check that ./video/banner.mp4 exists relative to index.html, and that you are serving the site over http:// — some browsers restrict local video loading when opened directly as a file:// path.');
            heroVideo.classList.remove('has-src');
        });
    }

    document.querySelectorAll('.guide-video').forEach((video) => {
        if (!video.getAttribute('src')) return;
        video.addEventListener('loadeddata', () => { video.currentTime = 0.1; }, { once: true });
    });

    /* =========================================================
       Everything below needs GSAP + ScrollTrigger. If the CDN
       scripts didn't load, fall back to plain anchor scrolling
       instead of throwing — nothing in the CSS hides content by
       default, so the page stays fully usable either way.
       ========================================================= */

    function setupPlainNav() {
        document.querySelectorAll('a[href^="#"]').forEach((a) => {
            const target = a.getAttribute('href');
            if (!target || target === '#') return;
            a.addEventListener('click', (e) => {
                const dest = document.querySelector(target);
                if (!dest) return;
                e.preventDefault();
                dest.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
            });
        });
    }

    const gsapReady = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';

    if (!gsapReady) {
        console.warn('Cosmic: GSAP/ScrollTrigger did not load — using plain anchor scrolling only.');
        setupPlainNav();
        return;
    }

    gsap.registerPlugin(ScrollTrigger);

    let lenis = null;
    if (!prefersReducedMotion && window.Lenis) {
        try {
            lenis = new Lenis({ duration: 1.1, smoothWheel: true, wheelMultiplier: 1 });
            lenis.on('scroll', ScrollTrigger.update);
            gsap.ticker.add((time) => lenis.raf(time * 1000));
            gsap.ticker.lagSmoothing(0);
        } catch (err) {
            console.warn('Cosmic: Lenis failed to initialize, using native scroll.', err);
            lenis = null;
        }
    }

    /* ---------- nav: smooth scroll on every in-page anchor ---------- */

    document.querySelectorAll('a[href^="#"]').forEach((a) => {
        const target = a.getAttribute('href');
        if (!target || target === '#') return;
        a.addEventListener('click', (e) => {
            const dest = document.querySelector(target);
            if (!dest) return;
            e.preventDefault();
            if (lenis) {
                lenis.scrollTo(dest, { offset: -8 });
            } else {
                dest.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
            }
        });
    });

    /* =========================================================
       HERO — pinned, scroll-scrubbed video + text sequence
       ========================================================= */

    const heroTitle = document.querySelector('.hero h1');
    const heroMoments = {
        left: document.querySelector('.hero-moment.pos-left'),
        right: document.querySelector('.hero-moment.pos-right'),
        top: document.querySelector('.hero-moment.pos-top'),
        bottom: document.querySelector('.hero-moment.pos-bottom')
    };
    const heroProgressBar = document.getElementById('heroProgressBar');

    function syncVideoToProgress(progress) {
        if (!heroVideo) return;
        // isFinite() guard matters: an MP4 exported without "faststart"
        // often reports duration as Infinity/NaN until fully buffered,
        // which would otherwise send currentTime to Infinity and the
        // browser just silently ignores the seek — looks like nothing
        // is happening at all when you scroll.
        if (heroVideo.readyState >= 1 && isFinite(heroVideo.duration) && heroVideo.duration > 0) {
            heroVideo.classList.add('has-src');
            heroVideo.currentTime = progress * heroVideo.duration;
        }
    }

    if (prefersReducedMotion) {
        // Respect reduced motion: no pin, no choreography — just the
        // title, statically, exactly as it already appears in the HTML.
        gsap.set(Object.values(heroMoments), { display: 'none' });
    } else {
        gsap.set(heroTitle, { opacity: 0 });
        gsap.set(heroMoments.left, { opacity: 0, x: -60 });
        gsap.set(heroMoments.right, { opacity: 0, x: 60 });
        gsap.set(heroMoments.top, { opacity: 0, y: -40, scale: 0.85 });
        gsap.set(heroMoments.bottom, { opacity: 0, y: 30 });

        const heroTl = gsap.timeline({
            scrollTrigger: {
                trigger: '.hero',
                start: 'top top',
                // Was +=380% (~4 full screens of scrolling while pinned) —
                // that's what made it feel like it would never end/was
                // stuck. 220% (~2.2 screens) still reads as a deliberate
                // cinematic hold without feeling broken.
                end: '+=220%',
                scrub: 1,
                pin: true,
                anticipatePin: 1,
                onUpdate: (self) => {
                    syncVideoToProgress(self.progress);
                    if (heroProgressBar) heroProgressBar.style.width = `${self.progress * 100}%`;
                }
            }
        });

        heroTl
            .to(heroTitle, { opacity: 1, duration: 0.6 }, 0.1)
            .to(heroTitle, { opacity: 0, duration: 0.4 }, 1.0)
            .to(heroMoments.left, { opacity: 1, x: 0, duration: 0.6 }, 1.3)
            .to(heroMoments.left, { opacity: 0, x: -30, duration: 0.4 }, 2.0)
            .to(heroMoments.right, { opacity: 1, x: 0, duration: 0.6 }, 2.3)
            .to(heroMoments.right, { opacity: 0, x: 30, duration: 0.4 }, 3.0)
            .to(heroMoments.top, { opacity: 1, y: 0, scale: 1, duration: 0.6 }, 3.3)
            .to(heroMoments.top, { opacity: 0, y: -20, duration: 0.4 }, 4.0)
            .to(heroMoments.bottom, { opacity: 1, y: 0, duration: 0.7 }, 4.3)
            .to(heroMoments.bottom, { opacity: 0, duration: 0.4 }, 5.1);
    }

    // Late-loading media (video metadata, package/team images) can change
    // section heights after ScrollTrigger did its first measurement pass.
    // A refresh once everything has settled keeps the pin math accurate.
    window.addEventListener('load', () => ScrollTrigger.refresh());

    /* =========================================================
       SECTION ANIMATIONS — targeting your existing classes,
       nothing new added to the markup for these.
       ========================================================= */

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

    // Guide videos: cinematic center-out mask reveal on the new wrapper div.
    gsap.utils.toArray('.guide-video-wrap').forEach((wrap) => {
        gsap.set(wrap, { clipPath: 'inset(0 50% 0 50%)' });
        ScrollTrigger.create({
            trigger: wrap,
            start: 'top 85%',
            onEnter: () => gsap.to(wrap, {
                clipPath: 'inset(0 0% 0 0%)',
                duration: 1.1,
                ease: 'power4.inOut'
            })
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

    // Team card images: gentle floating scale-in as they enter.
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
})();