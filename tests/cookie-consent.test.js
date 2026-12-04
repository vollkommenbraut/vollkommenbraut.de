const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('cookie-consent.js', 'utf8');

function createEnvironment({
    hostname = 'www.vollkommenbraut.de',
    managedByGtm = false,
    storedCookies = {},
    updateConsentState
} = {}) {
    const cookies = new Map(Object.entries(storedCookies));
    const scripts = [];
    const links = [];
    const listeners = {};
    const elements = {};
    const cookieWrites = [];
    let reloads = 0;

    function createElement(tagName) {
        const element = {
            tagName: tagName.toUpperCase(),
            dataset: {},
            classList: { add() {} },
            addEventListener(type, handler) {
                listeners[element.id + ':' + type] = handler;
            },
            parentNode: {
                removeChild() {}
            }
        };
        return element;
    }

    const document = {
        readyState: 'complete',
        currentScript: {
            dataset: managedByGtm ? { managedByGtm: 'true', loadGtm: 'false' } : {},
            src: 'https://www.vollkommenbraut.de/cookie-consent.js'
        },
        head: {
            appendChild(element) {
                if (element.tagName === 'SCRIPT') scripts.push(element);
                if (element.tagName === 'LINK') links.push(element);
            }
        },
        body: {
            appendChild(element) {
                elements[element.id] = element;
            }
        },
        createElement,
        addEventListener(type, handler) {
            listeners[type] = handler;
        },
        getElementById(id) {
            if (elements[id]) return elements[id];
            if (id === 'cookie-accept-all' || id === 'cookie-accept-essential') {
                const button = createElement('button');
                button.id = id;
                elements[id] = button;
                return button;
            }
            return null;
        },
        querySelector(selector) {
            if (selector.includes('cookie-consent.css')) return links[0] || null;
            if (selector.includes('cookie-consent.js')) return document.currentScript;
            return null;
        }
    };

    Object.defineProperty(document, 'cookie', {
        get() {
            return Array.from(cookies.entries())
                .map(([name, value]) => name + '=' + value)
                .join('; ');
        },
        set(value) {
            cookieWrites.push(value);
            const parts = value.split(';').map(part => part.trim());
            const [name, rawValue] = parts[0].split('=');
            const expired = parts.some(part =>
                part.toLowerCase().startsWith('expires=thu, 01 jan 1970')
            );
            if (expired) cookies.delete(name);
            else cookies.set(name, rawValue);
        }
    });

    const window = {
        location: {
            protocol: 'https:',
            hostname,
            reload() {
                reloads += 1;
            }
        },
        dataLayer: [],
        setTimeout(callback) {
            callback();
        }
    };

    if (updateConsentState) {
        window.__cookieConsentUpdateConsentState = updateConsentState;
    }
    if (managedByGtm) {
        window.__cookieConsentGtmManaged = true;
        window.__cookieConsentLoadGtm = false;
    }

    const context = vm.createContext({ window, document, setTimeout: window.setTimeout });
    vm.runInContext(source, context);

    return {
        window,
        document,
        scripts,
        links,
        listeners,
        cookies,
        cookieWrites,
        get reloads() {
            return reloads;
        },
        runScriptAgain() {
            vm.runInContext(source, context);
        }
    };
}

function consentCommands(dataLayer) {
    return dataLayer.filter(entry => entry && entry[0] === 'consent');
}

function plain(value) {
    return JSON.parse(JSON.stringify(value));
}

{
    const environment = createEnvironment();
    assert.deepEqual(plain(consentCommands(environment.window.dataLayer)[0][2]), {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied',
        wait_for_update: 500
    });
    assert.equal(environment.scripts.length, 0);
    assert.equal(environment.document.getElementById('cookie-consent-settings') !== null, true);
}

{
    const environment = createEnvironment();
    environment.window.CookieConsent.acceptEssential();
    assert.equal(environment.window.CookieConsent.getConsent(), 'essential');
    assert.equal(environment.scripts.length, 0);
    assert.equal(environment.window.dataLayer
        .filter(entry => entry.event === 'consent_granted').length, 0);
    assert.deepEqual(plain(consentCommands(environment.window.dataLayer)
        .filter(entry => entry[1] === 'update').at(-1)[2]), {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied'
    });
}

{
    const environment = createEnvironment();
    environment.window.CookieConsent.acceptAll();
    environment.window.CookieConsent.acceptAll();
    assert.equal(environment.window.CookieConsent.getConsent(), 'all');
    assert.equal(environment.scripts.length, 2);
    assert.equal(environment.window.dataLayer.filter(entry => entry.event === 'consent_granted').length, 1);
    assert.equal(consentCommands(environment.window.dataLayer)
        .filter(entry => entry[1] === 'update').length, 1);
    assert.equal(environment.window.dataLayer.findIndex(entry => entry[1] === 'update') <
        environment.window.dataLayer.findIndex(entry => entry.event === 'consent_granted'), true);
}

{
    const environment = createEnvironment({
        storedCookies: {
            cookie_consent: 'all',
            cookie_consent_version: '2'
        }
    });
    assert.equal(environment.window.CookieConsent.getConsent(), 'all');
    assert.equal(environment.scripts.length, 2);
    assert.equal(environment.window.dataLayer.filter(entry => entry.event === 'consent_granted').length, 1);
    environment.window.CookieConsent.init({ loadGtm: false });
    environment.runScriptAgain();
    assert.equal(environment.window.dataLayer.filter(entry => entry.event === 'consent_granted').length, 1);
    assert.equal(environment.scripts.length, 2);
    const restoredEventIndex = environment.window.dataLayer.findIndex(entry => entry.event === 'consent_granted');
    const restoredConfigIndex = environment.window.dataLayer.findIndex(entry => entry[1] === 'config');
    assert.equal(restoredConfigIndex < restoredEventIndex, true);
}

{
    const updates = [];
    const environment = createEnvironment({
        hostname: 'connect.shore.com',
        managedByGtm: true,
        storedCookies: {
            vollkommen_braut_cookie_consent: 'all',
            vollkommen_braut_cookie_consent_version: '2'
        },
        updateConsentState(state) {
            updates.push(state);
        }
    });
    assert.deepEqual(plain(updates), [{
        ad_storage: 'granted',
        ad_user_data: 'granted',
        ad_personalization: 'granted',
        analytics_storage: 'granted'
    }]);
    assert.equal(environment.scripts.length, 0);
    assert.equal(environment.window.dataLayer.filter(entry => entry.event === 'consent_granted').length, 1);
}

{
    const environment = createEnvironment({
        hostname: 'connect.shore.com',
        managedByGtm: true,
        storedCookies: {
            vollkommen_braut_cookie_consent: 'all',
            vollkommen_braut_cookie_consent_version: '2'
        }
    });
    assert.equal(environment.window.dataLayer.filter(entry => entry.event === 'consent_granted').length, 0);
    assert.deepEqual(plain(environment.window.__cookieConsentPendingState), {
        ad_storage: 'granted',
        ad_user_data: 'granted',
        ad_personalization: 'granted',
        analytics_storage: 'granted'
    });

    environment.window.CookieConsent.setConsentBridge(() => {});
    assert.equal(environment.window.dataLayer.filter(entry => entry.event === 'consent_granted').length, 1);
    assert.equal(environment.window.__cookieConsentPendingState, undefined);
}

{
    const environment = createEnvironment({
        storedCookies: {
            cookie_consent: 'all',
            cookie_consent_version: '2',
            _ga: 'value',
            _ga_ABC123: 'value',
            _gcl_au: 'value'
        }
    });
    environment.window.CookieConsent.revoke();
    assert.deepEqual(plain(consentCommands(environment.window.dataLayer)
        .filter(entry => entry[1] === 'update').at(-1)[2]), {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'denied'
    });
    assert.equal(environment.cookies.has('_ga'), false);
    assert.equal(environment.cookies.has('_ga_ABC123'), false);
    assert.equal(environment.cookies.has('_gcl_au'), false);
    assert.equal(environment.cookieWrites.some(value => value.includes('Domain=.vollkommenbraut.de')), true);
    assert.equal(environment.reloads, 1);
}

{
    const environment = createEnvironment();
    environment.window.gtag('event', 'conversion', {
        send_to: 'AW-867464507/fnGdCK3GxpIDELvq0Z0D'
    });
    assert.equal(environment.window.dataLayer.some(entry => entry[0] === 'event'), false);

    environment.window.CookieConsent.acceptAll();
    environment.window.gtag('event', 'conversion', {
        send_to: 'AW-867464507/fnGdCK3GxpIDELvq0Z0D'
    });
    assert.equal(environment.window.dataLayer.some(entry =>
        entry[0] === 'event' && entry[1] === 'conversion'), true);
}

{
    const environment = createEnvironment({
        storedCookies: {
            cookie_consent: 'all'
        }
    });
    assert.equal(environment.window.CookieConsent.hasConsent(), false);
    assert.equal(environment.scripts.length, 0);
    assert.equal(environment.document.getElementById('cookie-consent-banner') !== null, true);
}

{
    const environment = createEnvironment({
        hostname: 'connect.shore.com',
        managedByGtm: true
    });
    environment.window.CookieConsent.acceptAll();
    assert.equal(environment.cookies.get('vollkommen_braut_cookie_consent'), 'all');
    assert.equal(environment.cookies.has('cookie_consent'), false);
    assert.equal(environment.scripts.length, 0);
}

console.log('cookie-consent tests passed');
