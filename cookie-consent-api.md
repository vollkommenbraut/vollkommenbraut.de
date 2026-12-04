# Cookie-Banner: öffentliche JavaScript-Schnittstelle

## Ressourcen

```text
https://www.vollkommenbraut.de/cookie-consent.js
https://www.vollkommenbraut.de/cookie-consent.css
```

Beide Ressourcen können auf `connect.shore.com` verwendet werden. Das Script lädt auf Shore weder `gtag.js` noch einen GTM-Container.

## Öffentliche API

Nach dem Laden steht `window.CookieConsent` zur Verfügung:

```js
CookieConsent.init(options)
CookieConsent.getConsent()
CookieConsent.hasConsent()
CookieConsent.updateConsentState(state)
CookieConsent.setConsentBridge(updateConsentState)
CookieConsent.acceptAll()
CookieConsent.acceptEssential()
CookieConsent.revoke()
CookieConsent.showBanner()
```

`getConsent()` liefert `all`, `essential` oder `null`. Ein historisches
`cookie_consent=all` ohne Consent-Version wird als veraltet behandelt und
erfordert eine erneute Zustimmung für die zusätzlichen Consent-Mode-v2-Zwecke.

## Consent-Initialisierung auf der Website

Auf `www.vollkommenbraut.de` setzt das Script vor dem Laden von Google:

```text
ad_storage: denied
ad_user_data: denied
ad_personalization: denied
analytics_storage: denied
```

Nach Zustimmung aktualisiert es diese Werte, lädt die bestehende Google-Ads-
Konfiguration und den Container `GTM-THM3G9KX`. Ohne Zustimmung werden keine
Google-Tracking-Skripte geladen.

## Consent-Initialisierung auf Shore

Shore lädt GTM selbst. Das GTM Custom Template setzt vor dem Laden dieses Scripts:

```js
window.__cookieConsentGtmManaged = true;
window.__cookieConsentLoadGtm = false;
window.__cookieConsentUpdateConsentState = updateConsentState;
```

`updateConsentState` ist die vom Template bereitgestellte Bridge. Sie wird nach
dem Laden des Banners registriert:

```js
function updateConsentState(state) {
    // Im Custom Template: setDefaultConsentState bzw. updateConsentState
    // mit den Werten aus state ausführen.
}

CookieConsent.setConsentBridge(updateConsentState);
```

Das Script ruft die Bridge mit einem neuen Objekt auf:

```js
{
    ad_storage: 'denied' | 'granted',
    ad_user_data: 'denied' | 'granted',
    ad_personalization: 'denied' | 'granted',
    analytics_storage: 'denied' | 'granted'
}
```

Fehlt die Bridge zunächst, wird `consent_granted` nicht ausgelöst. Der Zustand
wird als `window.__cookieConsentPendingState` vorgemerkt. Sobald das Template
`CookieConsent.setConsentBridge(updateConsentState)` aufruft, wird der
ausstehende Zustand angewendet und danach genau einmal `consent_granted`
ausgelöst. Das GTM Custom Template bleibt für `setDefaultConsentState`
verantwortlich.

## Consent-Cookies

- Website: `cookie_consent`
- Shore: `vollkommen_braut_cookie_consent`

Zusätzlich wird jeweils `<cookie-name>_version=2` gespeichert. Dadurch wird eine
alte Website-Einwilligung nicht automatisch als Zustimmung für die neuen
Verarbeitungszwecke interpretiert.

## Events und Widerruf

Nach neuer Zustimmung oder Wiederherstellung einer gültigen gespeicherten
Zustimmung wird pro Script-Initialisierung genau einmal ausgeführt:

```js
dataLayer.push({ event: 'consent_granted' });
```

Der Link **„Cookie-Einstellungen“** wird automatisch in den `body` injiziert und
funktioniert deshalb auch auf Shore ohne Änderung am Shore-HTML.

Beim Widerruf werden die Consent-Signale auf `denied` gesetzt, lokal erreichbare
Google-Cookies einschließlich dynamischer Namen wie `_ga_*` gelöscht und die
Seite neu geladen. Auf der eigenen Website werden zusätzlich Cookies mit der
Domain `.vollkommenbraut.de` entfernt. Auf Shore können Cookies der gemeinsam
genutzten übergeordneten Domain `.shore.com` nicht sicher gelöscht werden; dort
werden nur Cookies für `connect.shore.com` entfernt.
