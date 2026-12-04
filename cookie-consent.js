/**
 * Domainunabhängiger Cookie-Banner für vollkommenbraut.de und connect.shore.com.
 *
 * Öffentliche API:
 *   window.CookieConsent.init(options)
 *   window.CookieConsent.getConsent()
 *   window.CookieConsent.hasConsent()
 *   window.CookieConsent.updateConsentState(state)
 *   window.CookieConsent.setConsentBridge(updateConsentState)
 *   window.CookieConsent.acceptAll()
 *   window.CookieConsent.acceptEssential()
 *   window.CookieConsent.revoke()
 *   window.CookieConsent.showBanner()
 *
 * Für Shore setzt das GTM Custom Template vor dem Laden dieses Scripts:
 *   window.__cookieConsentGtmManaged = true
 *   window.__cookieConsentLoadGtm = false
 *   window.__cookieConsentUpdateConsentState = updateConsentState
 *
 * Das Template ist für setDefaultConsentState und updateConsentState zuständig.
 * Dieses Script rendert den Banner und verarbeitet die lokale Auswahl.
 */

(function(window, document) {
    'use strict';

    if (window.CookieConsent && window.CookieConsent.__cookieConsentInstance) {
        return;
    }

    const COOKIE_NAME = getCookieName();
    const COOKIE_VERSION_NAME = COOKIE_NAME + '_version';
    const COOKIE_VERSION = '2';
    const COOKIE_DAYS = 365;
    const GOOGLE_ADS_ID = 'AW-867464507';
    const GOOGLE_TAG_MANAGER_ID = 'GTM-THM3G9KX';
    const CONSENT_GRANTED = 'all';
    const CONSENT_ESSENTIAL = 'essential';
    const TRACKING_COOKIE_NAMES = [
        '_ga',
        '_gid',
        '_gat',
        '_gcl_au',
        '_gcl_aw',
        '_gcl_dc'
    ];
    const CONSENT_DEFAULTS = {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied'
    };
    const CONSENT_GRANTED_STATE = {
        ad_storage: 'granted',
        ad_user_data: 'granted',
        ad_personalization: 'granted',
        analytics_storage: 'granted'
    };
    const STYLE_ID = 'cookie-consent-stylesheet';
    const STYLE_URL = 'https://www.vollkommenbraut.de/cookie-consent.css?v=20261204';
    const SETTINGS_ID = 'cookie-consent-settings';

    let options = {};
    let initialized = false;
    let grantedEventEmitted = false;
    let pendingGrantedConsent = false;

    function getCookieName() {
        const hostname = window.location && window.location.hostname;
        return hostname === 'connect.shore.com'
            ? 'vollkommen_braut_cookie_consent'
            : 'cookie_consent';
    }

    function currentScript() {
        return document.currentScript || document.querySelector('script[src*="cookie-consent.js"]');
    }

    function isHttps() {
        return window.location && window.location.protocol === 'https:';
    }

    function cookieAttributes(domain) {
        return ';path=/;SameSite=Lax' +
            (isHttps() ? ';Secure' : '') +
            (domain ? ';Domain=' + domain : '');
    }

    function setCookie(name, value, days) {
        const date = new Date();
        date.setTime(date.getTime() + (days * 24 * 60 * 60 * 1000));
        document.cookie = name + '=' + encodeURIComponent(value) +
            ';expires=' + date.toUTCString() + cookieAttributes();
    }

    function deleteCookie(name, domain) {
        document.cookie = name + '=;expires=Thu, 01 Jan 1970 00:00:00 GMT' +
            cookieAttributes(domain);
    }

    function getCookie(name) {
        const nameEQ = name + '=';
        const cookies = document.cookie ? document.cookie.split(';') : [];
        for (let i = 0; i < cookies.length; i++) {
            const cookie = cookies[i].trim();
            if (cookie.indexOf(nameEQ) === 0) {
                return decodeURIComponent(cookie.substring(nameEQ.length));
            }
        }
        return null;
    }

    function getConsent() {
        const value = getCookie(COOKIE_NAME);
        const version = getCookie(COOKIE_VERSION_NAME);

        // A legacy "all" decision did not explicitly cover Consent Mode v2 purposes.
        if (value === CONSENT_GRANTED && version !== COOKIE_VERSION) {
            return null;
        }
        return value;
    }

    function getStoredConsent() {
        return getCookie(COOKIE_NAME);
    }

    function hasConsent() {
        return getConsent() === CONSENT_GRANTED;
    }

    function ensureDataLayer() {
        window.dataLayer = window.dataLayer || [];
        return window.dataLayer;
    }

    function pushGtagCommand() {
        ensureDataLayer().push(arguments);
    }

    function installConsentAwareGtag() {
        if (window.__cookieConsentGtagInstalled) {
            return;
        }

        const existingGtag = typeof window.gtag === 'function' ? window.gtag : null;
        window.gtag = function() {
            const command = arguments[0];
            if (command === 'consent') {
                if (existingGtag) {
                    existingGtag.apply(window, arguments);
                } else {
                    pushGtagCommand.apply(null, arguments);
                }
                return;
            }

            if ((command === 'js' || command === 'config' || command === 'event') && hasConsent()) {
                if (existingGtag) {
                    existingGtag.apply(window, arguments);
                } else {
                    pushGtagCommand.apply(null, arguments);
                }
            }
        };
        window.__cookieConsentGtagInstalled = true;
    }

    function isManagedByGtm() {
        const script = currentScript();
        return options.managedByGtm ||
            window.__cookieConsentGtmManaged ||
            (script && script.dataset && script.dataset.managedByGtm === 'true');
    }

    function setConsentDefault() {
        if (isManagedByGtm()) {
            return;
        }

        installConsentAwareGtag();
        window.gtag('consent', 'default', Object.assign({}, CONSENT_DEFAULTS, {
            wait_for_update: 500
        }));
        window.__cookieConsentDefaultInitialized = true;
    }

    /**
     * Updates Consent Mode through the owning integration.
     *
     * On the website this writes the Consent Mode command directly.
     * On Shore the GTM Custom Template provides
     * window.__cookieConsentUpdateConsentState.
     */
    function updateConsentState(state) {
        if (isManagedByGtm()) {
            if (typeof window.__cookieConsentUpdateConsentState === 'function') {
                const result = window.__cookieConsentUpdateConsentState(Object.assign({}, state));
                return result !== false;
            }
            window.__cookieConsentPendingState = Object.assign({}, state);
            return false;
        }

        installConsentAwareGtag();
        window.gtag('consent', 'update', state);
        return true;
    }

    function completeGrantedConsent() {
        if (!hasConsent()) {
            return false;
        }
        if (!updateConsentState(CONSENT_GRANTED_STATE)) {
            pendingGrantedConsent = true;
            return false;
        }

        pendingGrantedConsent = false;
        delete window.__cookieConsentPendingState;
        loadGoogleTracking();
        emitConsentGrantedOnce();
        return true;
    }

    function setConsentBridge(updateConsentStateBridge) {
        if (typeof updateConsentStateBridge !== 'function') {
            throw new TypeError('Consent-Bridge muss eine Funktion sein.');
        }

        window.__cookieConsentUpdateConsentState = updateConsentStateBridge;
        if (pendingGrantedConsent) {
            completeGrantedConsent();
        } else if (window.__cookieConsentPendingState) {
            updateConsentState(window.__cookieConsentPendingState);
            delete window.__cookieConsentPendingState;
        }
    }

    function loadStylesheet() {
        if (document.getElementById(STYLE_ID) ||
            document.querySelector('link[href*="cookie-consent.css"]')) {
            return;
        }

        const stylesheet = document.createElement('link');
        stylesheet.id = STYLE_ID;
        stylesheet.rel = 'stylesheet';
        stylesheet.href = STYLE_URL;
        document.head.appendChild(stylesheet);
    }

    function shouldLoadGtm() {
        if (options.loadGtm !== undefined) {
            return options.loadGtm;
        }
        if (window.__cookieConsentLoadGtm !== undefined) {
            return window.__cookieConsentLoadGtm;
        }

        const script = currentScript();
        if (script && script.dataset && script.dataset.loadGtm !== undefined) {
            return script.dataset.loadGtm !== 'false';
        }

        const hostname = window.location && window.location.hostname;
        return hostname === 'vollkommenbraut.de' || hostname === 'www.vollkommenbraut.de';
    }

    function loadGoogleTracking() {
        if (window.__googleTrackingLoaded || !hasConsent() || !shouldLoadGtm()) {
            return;
        }
        window.__googleTrackingLoaded = true;

        ensureDataLayer();
        installConsentAwareGtag();
        window.gtag('js', new Date());
        window.gtag('config', GOOGLE_ADS_ID);

        const gtagScript = document.createElement('script');
        gtagScript.async = true;
        gtagScript.src = 'https://www.googletagmanager.com/gtag/js?id=' + GOOGLE_ADS_ID;
        document.head.appendChild(gtagScript);

        if (window.__googleTagManagerLoaded) {
            return;
        }
        window.__googleTagManagerLoaded = true;

        window.dataLayer.push({
            'gtm.start': new Date().getTime(),
            event: 'gtm.js'
        });
        const tagManagerScript = document.createElement('script');
        tagManagerScript.async = true;
        tagManagerScript.src = 'https://www.googletagmanager.com/gtm.js?id=' + GOOGLE_TAG_MANAGER_ID;
        document.head.appendChild(tagManagerScript);
    }

    function emitConsentGrantedOnce() {
        if (grantedEventEmitted) {
            return;
        }
        grantedEventEmitted = true;
        ensureDataLayer().push({
            event: 'consent_granted'
        });
    }

    function isTrackingCookie(name) {
        return TRACKING_COOKIE_NAMES.indexOf(name) !== -1 ||
            name.indexOf('_ga_') === 0 ||
            name.indexOf('_gat_') === 0 ||
            name.indexOf('_gcl_') === 0;
    }

    function getOwnParentDomain() {
        const hostname = window.location && window.location.hostname;
        return hostname === 'www.vollkommenbraut.de' || hostname === 'vollkommenbraut.de'
            ? '.vollkommenbraut.de'
            : null;
    }

    function removeTrackingCookies() {
        const names = document.cookie
            .split(';')
            .map(cookie => cookie.trim().split('=')[0])
            .filter(Boolean)
            .filter(isTrackingCookie);
        const domains = [null, getOwnParentDomain()].filter(Boolean);

        names.forEach(name => {
            deleteCookie(name);
            domains.forEach(domain => deleteCookie(name, domain));
        });
    }

    function hideBanner() {
        const banner = document.getElementById('cookie-consent-banner');
        if (!banner) {
            return;
        }

        banner.classList.add('cookie-consent-hidden');
        window.setTimeout(function() {
            if (banner.parentNode) {
                banner.parentNode.removeChild(banner);
            }
        }, 300);
    }

    function ensureSettingsLink() {
        if (document.getElementById(SETTINGS_ID) || !document.body) {
            return;
        }

        const link = document.createElement('button');
        link.id = SETTINGS_ID;
        link.type = 'button';
        link.className = 'cookie-consent-settings-link';
        link.textContent = 'Cookie-Einstellungen';
        link.addEventListener('click', showBanner);
        document.body.appendChild(link);
    }

    function scheduleDomReady(callback) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', callback);
        } else {
            callback();
        }
    }

    function showBanner() {
        ensureSettingsLink();
        if (document.getElementById('cookie-consent-banner')) {
            return;
        }

        const banner = document.createElement('div');
        banner.id = 'cookie-consent-banner';
        banner.innerHTML = `
            <div class="cookie-consent-content">
                <p>Wir verwenden Cookies, um unsere Website zu optimieren und Ihnen das bestmögliche Online-Erlebnis zu bieten.
                Mit dem Klick auf „Alle akzeptieren" erlauben Sie die Verwendung von Cookies für Analyse- und Marketingzwecke.
                Weitere Informationen finden Sie in unserer <a href="https://www.vollkommenbraut.de/datenschutz/">Datenschutzerklärung</a>.</p>
                <div class="cookie-consent-buttons">
                    <button id="cookie-accept-all" class="cookie-btn cookie-btn-accept">Alle akzeptieren</button>
                    <button id="cookie-accept-essential" class="cookie-btn cookie-btn-essential">Nur essenzielle</button>
                </div>
            </div>
        `;
        document.body.appendChild(banner);

        document.getElementById('cookie-accept-all').addEventListener('click', acceptAll);
        document.getElementById('cookie-accept-essential').addEventListener('click', acceptEssential);
    }

    function storeConsent(value) {
        setCookie(COOKIE_NAME, value, COOKIE_DAYS);
        setCookie(COOKIE_VERSION_NAME, COOKIE_VERSION, COOKIE_DAYS);
    }

    function acceptAll() {
        const alreadyGranted = hasConsent();
        storeConsent(CONSENT_GRANTED);
        window.__cookieConsentTrackingAllowed = true;
        if (alreadyGranted) {
            hideBanner();
            loadGoogleTracking();
            return;
        }
        hideBanner();
        completeGrantedConsent();
    }

    function acceptEssential() {
        if (getStoredConsent() === CONSENT_GRANTED) {
            revoke();
            return;
        }

        storeConsent(CONSENT_ESSENTIAL);
        window.__cookieConsentTrackingAllowed = false;
        updateConsentState(CONSENT_DEFAULTS);
        hideBanner();
    }

    function revoke() {
        storeConsent(CONSENT_ESSENTIAL);
        window.__cookieConsentTrackingAllowed = false;
        updateConsentState(CONSENT_DEFAULTS);
        removeTrackingCookies();

        if (typeof window.location.reload === 'function') {
            window.location.reload();
        }
    }

    function init(initOptions) {
        if (initialized) {
            return api;
        }
        options = Object.assign({}, initOptions || {});
        initialized = true;

        ensureDataLayer();
        installConsentAwareGtag();
        loadStylesheet();
        scheduleDomReady(ensureSettingsLink);
        setConsentDefault();

        if (hasConsent()) {
            window.__cookieConsentTrackingAllowed = true;
            completeGrantedConsent();
        } else if (getStoredConsent() === CONSENT_ESSENTIAL) {
            window.__cookieConsentTrackingAllowed = false;
        } else {
            scheduleDomReady(showBanner);
        }

        return api;
    }

    const api = {
        __cookieConsentInstance: true,
        init: init,
        getConsent: getConsent,
        hasConsent: hasConsent,
        updateConsentState: updateConsentState,
        setConsentBridge: setConsentBridge,
        acceptAll: acceptAll,
        acceptEssential: acceptEssential,
        revoke: revoke,
        showBanner: showBanner
    };

    window.CookieConsent = api;
    init();
})(window, document);
