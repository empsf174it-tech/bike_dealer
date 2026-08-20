/**
 * MotoPoint | Main JavaScript
 * Handles Navigation, Theme Toggle, Scroll Animations, and Form Validation
 */

document.addEventListener('DOMContentLoaded', () => {
    // ----------------------------------------------------------------------
    // 1. Theme Toggle Logic
    // ----------------------------------------------------------------------
    const htmlEl = document.documentElement;
    const themeToggleBtns = document.querySelectorAll('.theme-toggle');
    
    // Check localStorage or system preference
    const savedTheme = localStorage.getItem('theme');
    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    
    // Default to dark for this industrial/bold design, but respect saved setting
    if (savedTheme) {
        htmlEl.setAttribute('data-theme', savedTheme);
    } else if (systemPrefersDark) {
        htmlEl.setAttribute('data-theme', 'dark');
    } else {
        htmlEl.setAttribute('data-theme', 'dark'); // Force default dark if no pref
    }

    // Toggle function
    const toggleTheme = () => {
        const currentTheme = htmlEl.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        htmlEl.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
    };

    themeToggleBtns.forEach(btn => {
        btn.addEventListener('click', toggleTheme);
    });

    // ----------------------------------------------------------------------
    // 2. Mobile Drawer Navigation
    // ----------------------------------------------------------------------
    const menuToggleBtn = document.getElementById('menuToggleBtn');
    const closeDrawerBtn = document.getElementById('closeDrawerBtn');
    const mobileDrawer = document.getElementById('mobileDrawer');
    const drawerOverlay = document.getElementById('drawerOverlay');
    const drawerLinks = document.querySelectorAll('.drawer-links .nav-link, .drawer-footer .btn');

    const openDrawer = () => {
        mobileDrawer.classList.add('open');
        drawerOverlay.classList.add('open');
        document.body.style.overflow = 'hidden'; // Prevent background scrolling
    };

    const closeDrawer = () => {
        mobileDrawer.classList.remove('open');
        drawerOverlay.classList.remove('open');
        document.body.style.overflow = '';
    };

    if (menuToggleBtn) menuToggleBtn.addEventListener('click', openDrawer);
    if (closeDrawerBtn) closeDrawerBtn.addEventListener('click', closeDrawer);
    if (drawerOverlay) drawerOverlay.addEventListener('click', closeDrawer);
    
    // Close drawer when a link is clicked
    drawerLinks.forEach(link => {
        link.addEventListener('click', closeDrawer);
    });

    // ----------------------------------------------------------------------
    // 3. Scroll & Sticky Navbar Logic
    // ----------------------------------------------------------------------
    const navbar = document.getElementById('navbar');

    // Swap the navbar to its solid, condensed state once past the hero fold.
    const syncNavbar = () => {
        navbar.classList.toggle('scrolled', window.scrollY > 60);
    };

    syncNavbar();
    window.addEventListener('scroll', syncNavbar, { passive: true });

    // Intersection Observer for Active Nav Links
    const sections = document.querySelectorAll('section[id], header[id="home"]');
    const navLinks = document.querySelectorAll('.nav-links .nav-link, .drawer-links .nav-link');

    const navObserverOptions = {
        root: null,
        rootMargin: '-50% 0px -50% 0px', // Trigger when section is in middle of viewport
        threshold: 0
    };

    const navObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const id = entry.target.getAttribute('id');
                // Remove active from all
                navLinks.forEach(link => link.classList.remove('active'));
                // Add active to current links (both desktop and mobile drawer)
                const activeLinks = document.querySelectorAll(`.nav-link[href="#${id}"]`);
                activeLinks.forEach(link => link.classList.add('active'));
            }
        });
    }, navObserverOptions);

    sections.forEach(section => {
        navObserver.observe(section);
    });

    // ----------------------------------------------------------------------
    // 4. Scroll Reveal Animations
    // ----------------------------------------------------------------------
    const revealElements = document.querySelectorAll(
        '.section-header, .card, .step-card, .trust-item, .contact-info, ' +
        '.contact-form-wrapper, .about-visual, .about-copy, .gear-teaser, ' +
        '.comparison-table-wrapper, .gallery-item, .cta-content'
    );

    // Add base class to elements we want to animate
    revealElements.forEach(el => el.classList.add('reveal'));

    // Stagger siblings within a grid so rows cascade rather than pop as one block
    document.querySelectorAll('.cards-grid, .steps-grid, .trust-grid, .gallery-grid').forEach(grid => {
        Array.from(grid.children).forEach((child, i) => {
            if (child.classList.contains('reveal')) {
                child.style.transitionDelay = `${i * 90}ms`;
            }
        });
    });

    const revealObserverOptions = {
        root: null,
        rootMargin: '0px 0px -100px 0px',
        threshold: 0.1
    };

    const revealObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('active');
                observer.unobserve(entry.target); // Only animate once
            }
        });
    }, revealObserverOptions);

    revealElements.forEach(el => revealObserver.observe(el));

    // ----------------------------------------------------------------------
    // 5. Animated Stat Counters
    // ----------------------------------------------------------------------
    const statValues = document.querySelectorAll('.stat-value[data-count]');
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const renderStat = (el, value) => {
        const decimals = parseInt(el.dataset.decimals || '0', 10);
        const suffix = el.dataset.suffix || '';
        el.innerHTML = value.toFixed(decimals) +
            (suffix ? `<span class="suffix">${suffix}</span>` : '');
    };

    const countUp = (el) => {
        const target = parseFloat(el.dataset.count);

        if (prefersReducedMotion) {
            renderStat(el, target);
            return;
        }

        const duration = 1600;
        const start = performance.now();

        const tick = (now) => {
            const progress = Math.min((now - start) / duration, 1);
            // Ease-out cubic so the number settles rather than stopping dead
            const eased = 1 - Math.pow(1 - progress, 3);
            renderStat(el, target * eased);
            if (progress < 1) requestAnimationFrame(tick);
        };

        requestAnimationFrame(tick);
    };

    if (statValues.length) {
        const statObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    countUp(entry.target);
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.5 });

        statValues.forEach(el => statObserver.observe(el));
    }

    // ----------------------------------------------------------------------
    // 6. Form Validation (Client-Side)
    // ----------------------------------------------------------------------
    const contactForm = document.getElementById('contactForm');
    const formSuccess = document.getElementById('formSuccess');

    if (contactForm) {
        contactForm.addEventListener('submit', (e) => {
            e.preventDefault();
            let isValid = true;
            
            const name = document.getElementById('name');
            const phone = document.getElementById('phone');
            const model = document.getElementById('model');
            const date = document.getElementById('date');

            // Reset validation states
            const formGroups = contactForm.querySelectorAll('.form-group');
            formGroups.forEach(group => {
                group.classList.remove('invalid');
                group.classList.remove('valid');
            });

            // Name validation
            if (name.value.trim() === '') {
                setInvalid(name);
                isValid = false;
            } else {
                setValid(name);
            }

            // Phone validation (simple regex)
            const phoneRegex = /^[0-9\-\+\s\(\)]{10,}$/;
            if (!phoneRegex.test(phone.value.trim())) {
                setInvalid(phone);
                isValid = false;
            } else {
                setValid(phone);
            }

            // Model select validation
            if (model.value === '') {
                setInvalid(model);
                isValid = false;
            } else {
                setValid(model);
            }

            // Date validation
            if (date.value === '') {
                setInvalid(date);
                isValid = false;
            } else {
                setValid(date);
            }

            // If valid, show success and reset (in real app, send data here)
            if (isValid) {
                // Hide submit button to prevent double submit during mock
                contactForm.querySelector('button[type="submit"]').style.display = 'none';
                formSuccess.style.display = 'block';
                
                // Optional: reset form after a delay
                setTimeout(() => {
                    contactForm.reset();
                    formGroups.forEach(group => group.classList.remove('valid'));
                    contactForm.querySelector('button[type="submit"]').style.display = 'block';
                    formSuccess.style.display = 'none';
                }, 4000);
            }
        });
    }

    // Helper functions for validation UI
    function setInvalid(input) {
        input.closest('.form-group').classList.add('invalid');
        input.closest('.form-group').classList.remove('valid');
    }

    function setValid(input) {
        input.closest('.form-group').classList.remove('invalid');
        input.closest('.form-group').classList.add('valid');
    }
});
