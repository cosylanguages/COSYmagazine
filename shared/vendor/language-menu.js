/**
 * Shared "five main languages + nine more" picker.
 *
 * A page marks a <select> with data-language-menu. The component keeps the
 * select as the source of truth (value + change event), hides it, and renders
 * the five main languages as pills plus a "+ 9 languages" menu. Sibling COSY
 * sites vendor it, so it must stay dependency-free and degrade to the native
 * select when the script does not load.
 */
(function (root) {
    'use strict';

    var MAIN = ['en', 'fr', 'it', 'el', 'ru'];
    var MORE = ['de', 'es', 'pt', 'hy', 'ka', 'tt', 'ba', 'cv', 'br'];
    var BADGES = {
        en: 'EN', fr: 'FR', it: 'IT', ru: 'РУ', el: 'ΕΛ',
        de: 'DE', es: 'ES', pt: 'PT', hy: 'ՀՅ', ka: 'ქარ',
        tt: 'ТТ', ba: 'БА', cv: 'ЧӐ', br: 'BR'
    };
    var STYLE_ID = 'cosy-language-menu-style';
    var CSS = [
        '.clm{display:flex;flex-wrap:wrap;align-items:center;gap:.45rem;font:inherit}',
        '.clm-main{display:flex;flex-wrap:wrap;align-items:center;gap:.45rem}',
        '.clm-pill,.clm-more-btn{display:inline-flex;align-items:center;gap:.4rem;border:1px solid var(--clm-border,var(--cosy-color-border,#E2DED9));background:var(--clm-bg,var(--cosy-color-surface,#FFF));color:var(--clm-ink,var(--cosy-color-ink,#1C1917));border-radius:999px;padding:.42rem .78rem;font:inherit;font-size:.9rem;line-height:1.2;cursor:pointer;white-space:nowrap;text-decoration:none}',
        '.clm-pill:hover,.clm-more-btn:hover{border-color:var(--clm-accent,var(--cosy-signal-deep,#087A80))}',
        '.clm-pill[aria-pressed="true"],.clm-more-btn[aria-expanded="true"],.clm-more-btn.is-active{background:var(--clm-accent,var(--cosy-signal-deep,#087A80));border-color:var(--clm-accent,var(--cosy-signal-deep,#087A80));color:var(--clm-accent-ink,var(--cosy-on-signal,#FFF))}',
        '.clm-pill:focus-visible,.clm-more-btn:focus-visible,.clm-item:focus-visible{outline:3px solid var(--clm-accent,var(--cosy-signal-deep,#087A80));outline-offset:2px}',
        '.clm-badge{font-size:.72rem;font-weight:700;letter-spacing:.02em;opacity:.85;min-width:1.5em;text-align:center}',
        '.clm-more{position:relative}',
        '.clm-menu{position:absolute;z-index:80;top:calc(100% + .35rem);right:0;min-width:13rem;padding:.35rem;background:var(--clm-bg,var(--cosy-color-surface,#FFF));border:1px solid var(--clm-border,var(--cosy-color-border,#E2DED9));border-radius:12px;box-shadow:0 14px 32px rgba(20,30,25,.16);display:grid;gap:.15rem}',
        '.clm-menu[hidden]{display:none}',
        '.clm-item{display:flex;align-items:center;gap:.5rem;width:100%;border:0;background:transparent;color:var(--clm-ink,var(--cosy-color-ink,#1C1917));border-radius:8px;padding:.5rem .6rem;font:inherit;font-size:.9rem;text-align:left;cursor:pointer}',
        '.clm-item:hover,.clm-item:focus-visible{background:var(--clm-soft,var(--cosy-signal-soft,#DFFAF8))}',
        '.clm-item[aria-checked="true"]{font-weight:600}',
        '.clm-check{width:1em;color:var(--clm-accent,var(--cosy-signal-deep,#087A80))}',
        '.clm-native{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;white-space:nowrap!important;border:0!important}',
        'html[data-theme="dark"] .clm-pill,html[data-theme="dark"] .clm-more-btn,html[data-theme="dark"] .clm-menu{--clm-bg:var(--cosy-color-surface,#1C1917);--clm-ink:var(--cosy-color-ink,#FAF7F2);--clm-border:var(--cosy-color-border,#3A3632)}'
    ].join('');

    function injectStyle() {
        if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = CSS;
        (document.head || document.documentElement).appendChild(style);
    }

    function codeOf(option) {
        return String(option && option.value || '').toLowerCase().trim();
    }

    function labelOf(option) {
        return String(option && option.textContent || '').trim();
    }

    function badgeOf(code, option) {
        return (option && option.getAttribute && option.getAttribute('data-badge')) || BADGES[code] || code.toUpperCase();
    }

    // Flip the dropdown above the trigger when the viewport has no room below,
    // clamp it horizontally, and cap its height so it never opens off-screen.
    function placeMenu(button, menu) {
        menu.style.top = '';
        menu.style.bottom = '';
        menu.style.left = '';
        menu.style.right = '';
        menu.style.maxHeight = '';
        menu.style.overflow = '';
        var b = button.getBoundingClientRect();
        var m = menu.getBoundingClientRect();
        var gap = 6;
        var nav = document.getElementById('cosy-nav');
        var topBound = nav ? Math.max(0, nav.getBoundingClientRect().bottom) : 0;
        var below = window.innerHeight - b.bottom - gap;
        var above = b.top - topBound - gap;
        if (m.height > below && above > below) {
            menu.style.top = 'auto';
            menu.style.bottom = 'calc(100% + .35rem)';
        }
        if (m.height > Math.max(below, above)) {
            menu.style.maxHeight = Math.max(120, Math.max(below, above)) + 'px';
            menu.style.overflow = 'auto';
        }
        var r = menu.getBoundingClientRect();
        if (r.left < 8) {
            menu.style.left = '0';
            menu.style.right = 'auto';
        } else if (r.right > window.innerWidth - 8) {
            menu.style.right = '0';
            menu.style.left = 'auto';
        }
    }

    function setOpen(button, menu, open, focusFirst) {
        button.setAttribute('aria-expanded', String(open));
        menu.hidden = !open;
        if (open) {
            placeMenu(button, menu);
            if (focusFirst) {
                var first = menu.querySelector('.clm-item');
                if (first) first.focus();
            }
        }
    }

    function bindMore(more, button, menu) {
        var closeTimer = null;
        var openedByHover = false;
        function open(focusFirst) {
            clearTimeout(closeTimer);
            setOpen(button, menu, true, focusFirst);
        }
        function close() {
            openedByHover = false;
            setOpen(button, menu, false);
        }
        button.addEventListener('click', function (event) {
            event.stopPropagation();
            if (menu.hidden) {
                setOpen(button, menu, true, true);
            } else if (!openedByHover) {
                close();
            }
            openedByHover = false;
        });
        more.addEventListener('pointerenter', function () {
            if (menu.hidden) {
                open(false);
                openedByHover = true;
            }
        });
        more.addEventListener('pointerleave', function () {
            closeTimer = setTimeout(close, 140);
        });
        more.addEventListener('focusin', function () {
            clearTimeout(closeTimer);
        });
        more.addEventListener('focusout', function (event) {
            if (!more.contains(event.relatedTarget)) close();
        });
        more.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') {
                close();
                button.focus();
            }
        });
        document.addEventListener('click', function (event) {
            if (!more.contains(event.target)) close();
        });
    }

    function makePill(option, select, all) {
        var code = codeOf(option);
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'clm-pill';
        button.setAttribute('data-code', code);
        button.setAttribute('aria-pressed', String(select.value === option.value));
        if (select.dataset.languageAttr) button.setAttribute(select.dataset.languageAttr, code);
        if (select.dataset.languageDevOnly && select.dataset.languageDevOnly.split(',').indexOf(code) > -1) button.setAttribute('data-dev-only', 'true');
        if (all) {
            button.textContent = labelOf(option);
        } else {
            var badge = document.createElement('span');
            badge.className = 'clm-badge';
            badge.setAttribute('aria-hidden', 'true');
            badge.textContent = badgeOf(code, option);
            button.appendChild(badge);
            button.appendChild(document.createTextNode(labelOf(option)));
        }
        button.addEventListener('click', function () {
            choose(select, option.value);
        });
        return button;
    }

    function makeItem(option, select) {
        var code = codeOf(option);
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'clm-item';
        button.setAttribute('role', 'menuitemradio');
        button.setAttribute('data-code', code);
        button.setAttribute('aria-checked', String(select.value === option.value));
        if (select.dataset.languageAttr) button.setAttribute(select.dataset.languageAttr, code);
        if (select.dataset.languageDevOnly && select.dataset.languageDevOnly.split(',').indexOf(code) > -1) button.setAttribute('data-dev-only', 'true');
        var check = document.createElement('span');
        check.className = 'clm-check';
        check.setAttribute('aria-hidden', 'true');
        check.textContent = select.value === option.value ? '✓' : '';
        var badge = document.createElement('span');
        badge.className = 'clm-badge';
        badge.setAttribute('aria-hidden', 'true');
        badge.textContent = badgeOf(code, option);
        var label = document.createElement('span');
        label.textContent = labelOf(option);
        button.append(check, badge, label);
        button.addEventListener('click', function () {
            choose(select, option.value);
            var more = button.closest('.clm-more');
            if (more) {
                var trigger = more.querySelector('.clm-more-btn');
                var menu = more.querySelector('.clm-menu');
                if (trigger && menu) {
                    setOpen(trigger, menu, false);
                    trigger.focus();
                }
            }
        });
        return button;
    }

    function choose(select, value) {
        if (select.value !== value) {
            select.value = value;
            select.dispatchEvent(new Event('change', { bubbles: true }));
        }
        sync(select);
    }

    function sync(select) {
        var wrapper = select.closest('.clm');
        if (!wrapper) return;
        var selected = select.value;
        wrapper.querySelectorAll('.clm-pill').forEach(function (button) {
            button.setAttribute('aria-pressed', String(button.getAttribute('data-code') === selected));
        });
        wrapper.querySelectorAll('.clm-item').forEach(function (button) {
            var on = button.getAttribute('data-code') === selected;
            button.setAttribute('aria-checked', String(on));
            var check = button.querySelector('.clm-check');
            if (check) check.textContent = on ? '✓' : '';
        });
        var moreButton = wrapper.querySelector('.clm-more-btn');
        var more = wrapper.querySelector('.clm-more');
        if (moreButton && more) {
            var inMore = Boolean(more.querySelector('.clm-item[data-code="' + selected.replace(/"/g, '\\"') + '"]'));
            moreButton.classList.toggle('is-active', inMore);
        }
        // On a phone the main pills scroll horizontally; keep the selected one
        // visible instead of leaving the row parked on English.
        var active = wrapper.querySelector('.clm-pill[aria-pressed="true"]');
        var main = wrapper.querySelector('.clm-main');
        if (active && main && main.scrollWidth > main.clientWidth) {
            var ar = active.getBoundingClientRect();
            var mr = main.getBoundingClientRect();
            if (ar.left < mr.left || ar.right > mr.right) {
                main.scrollLeft += ar.left - mr.left - 8;
            }
        }
        wrapper.querySelectorAll('button').forEach(function (button) {
            button.disabled = select.disabled;
        });
    }

    function enhance(select) {
        if (!select || select.tagName !== 'SELECT' || select.dataset.clmReady) return select;
        injectStyle();
        var options = Array.prototype.slice.call(select.options).filter(function (option) {
            return option.value !== '';
        });
        if (!options.length) return select;

        var mainCodes = String(select.dataset.languageMain || MAIN.join(','))
            .split(',').map(function (code) { return code.trim().toLowerCase(); }).filter(Boolean);
        var all = null;
        var main = [];
        var more = [];
        options.forEach(function (option) {
            var code = codeOf(option);
            if (code === 'all') all = option;
            else if (mainCodes.indexOf(code) > -1) main.push(option);
            else more.push(option);
        });
        if (!main.length) {
            main = options.filter(function (option) { return option !== all; }).slice(0, 5);
            more = options.filter(function (option) { return option !== all && main.indexOf(option) === -1; });
        }
        main.sort(function (a, b) { return mainCodes.indexOf(codeOf(a)) - mainCodes.indexOf(codeOf(b)); });
        more.sort(function (a, b) {
            var ia = MORE.indexOf(codeOf(a));
            var ib = MORE.indexOf(codeOf(b));
            return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
        });

        var wrapper = document.createElement('div');
        wrapper.className = 'clm';
        var mainGroup = document.createElement('div');
        mainGroup.className = 'clm-main';
        mainGroup.setAttribute('role', 'group');
        if (select.dataset.languageMainGroupId) mainGroup.id = select.dataset.languageMainGroupId;
        if (all) mainGroup.appendChild(makePill(all, select, true));
        main.forEach(function (option) { mainGroup.appendChild(makePill(option, select)); });
        wrapper.appendChild(mainGroup);

        if (more.length) {
            var moreWrap = document.createElement('div');
            moreWrap.className = 'clm-more';
            var button = document.createElement('button');
            button.type = 'button';
            button.className = 'clm-more-btn';
            button.setAttribute('aria-haspopup', 'menu');
            button.setAttribute('aria-expanded', 'false');
            var moreLabel = (select.dataset.languageMoreLabel || '+ {n} languages').replace('{n}', more.length);
            button.innerHTML = '<span>' + moreLabel + '</span> <span aria-hidden="true">▾</span>';
            var menu = document.createElement('div');
            menu.className = 'clm-menu';
            menu.setAttribute('role', 'menu');
            menu.hidden = true;
            more.forEach(function (option) { menu.appendChild(makeItem(option, select)); });
            moreWrap.append(button, menu);
            wrapper.appendChild(moreWrap);
            bindMore(moreWrap, button, menu);
        }

        select.parentNode.insertBefore(wrapper, select);
        wrapper.appendChild(select);
        select.hidden = true;
        select.classList.add('clm-native');
        select.tabIndex = -1;
        select.setAttribute('aria-hidden', 'true');
        select.dataset.clmReady = 'true';
        select.addEventListener('change', function () { sync(select); });
        sync(select);
        return select;
    }

    function enhanceAll(scope) {
        (scope || document).querySelectorAll('select[data-language-menu]').forEach(enhance);
    }

    function refresh(select) {
        if (select) sync(select);
        else document.querySelectorAll('select[data-language-menu][data-clm-ready]').forEach(sync);
    }

    // A host that repopulates its <option> list needs the pills rebuilt, not just
    // resynced: enhance() is idempotent and would keep the stale buttons.
    function rebuild(select) {
        if (!select || select.tagName !== 'SELECT') return select;
        var wrapper = select.closest('.clm');
        if (wrapper) {
            wrapper.parentNode.insertBefore(select, wrapper);
            wrapper.remove();
            delete select.dataset.clmReady;
            select.hidden = false;
            select.classList.remove('clm-native');
            select.removeAttribute('aria-hidden');
            select.removeAttribute('tabindex');
        }
        return enhance(select);
    }

    root.COSYLanguageMenu = {
        MAIN: MAIN.slice(),
        enhance: enhance,
        enhanceAll: enhanceAll,
        refresh: refresh,
        rebuild: rebuild
    };

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', function () { enhanceAll(document); });
        } else {
            enhanceAll(document);
        }
        document.addEventListener('cosyI18nReady', function () { enhanceAll(document); });
    }
}(typeof window !== 'undefined' ? window : globalThis));
