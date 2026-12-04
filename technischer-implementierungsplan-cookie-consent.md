# Vereinfachter Implementierungsplan: Google Consent Mode v2

## Rahmenbedingungen

- Die Website bleibt vollständig statisch auf GitHub Pages.
- Es gibt kein Backend, keine Serverless Functions und keine Consent-Handoff-Tokens.
- `www.vollkommenbraut.de` und `connect.shore.com` verwalten ihre Einwilligung zunächst unabhängig.
- Der bestehende Cookie-Banner mit seinem aktuellen Design wird auf beiden Domains wiederverwendet.
- Google Consent Mode v2 wird im Basic-Modus eingesetzt.
- Ohne Einwilligung werden keine Marketing- oder Analytics-Tags ausgeführt.
- Consent Mode `denied` allein reicht nicht aus; die Tags erhalten zusätzlich ausdrückliche Ausführungsbedingungen.

## Consent-Modell

Auf beiden Domains werden beim Initialisieren immer diese vier Signale gesetzt:

```text
ad_storage: denied
ad_user_data: denied
ad_personalization: denied
analytics_storage: denied
```

Die Einwilligung wird jeweils als eigenes Cookie auf der aktuellen Domain gespeichert. Es findet zunächst keine Übertragung der Einwilligung zwischen den Domains statt.

Bei „Alle akzeptieren“ werden die vier Signale auf `granted` aktualisiert. Bei „Nur essenzielle“ und beim Widerruf bleiben beziehungsweise wechseln alle vier Signale auf `denied`.

## Änderungen am Website-Code

### `cookie-consent.js`

Der bestehende Banner wird technisch so erweitert, dass er:

- auf jeder Domain mit demselben Script verwendet werden kann;
- die aktuelle Domain automatisch für das Consent-Cookie verwendet;
- den Consent-Mode-v2-Default vor jedem Google-Tracking setzt;
- bei Zustimmung ein Consent-Update ausführt;
- bei Widerruf erneut alle vier Signale auf `denied` setzt;
- ohne Zustimmung keine Google-Tags lädt;
- nur einmal pro Seite initialisiert wird;
- keine eigene GTM-Initialisierung auf Shore ausführt, wenn GTM dort bereits vorhanden ist.

Auf `www.vollkommenbraut.de` bleibt das bisherige Grundverhalten erhalten:

1. Banner anzeigen, wenn keine Entscheidung vorliegt.
2. GTM erst nach „Alle akzeptieren“ laden.
3. Bei „Nur essenzielle“ keinen GTM- oder Google-Tracking-Code laden.

Auf Shore wird das Script nicht direkt zusätzlich in jede Seite eingebaut. Es wird möglichst über den bestehenden GTM-Container initialisiert.

### Widerruf

Der Banner erhält eine dauerhaft erreichbare Möglichkeit wie **„Cookie-Einstellungen“**, beispielsweise in der Datenschutzerklärung oder im Footer. Das bestehende Banner-Design bleibt unverändert.

Beim Widerruf:

- werden alle vier Consent-Signale auf `denied` gesetzt;
- werden lokal löschbare Tracking-Cookies entfernt;
- werden zukünftige Marketing- und Analytics-Tags blockiert.

Da die Domains technisch getrennte Cookies besitzen, widerruft ein Nutzer die Einwilligung jeweils auf der Domain, auf der er die Cookie-Einstellungen öffnet.

### Bestehende Klick-Conversion

Die vorhandene Klick-Conversion auf den Buchungslinks bleibt zunächst unverändert bestehen. Sie wird erst entfernt oder umgestellt, wenn das neue Shore-Conversion-Event erfolgreich getestet wurde.

Die bestehende Klick-Conversion darf jedoch weiterhin nur bei erteilter Marketing-Einwilligung ausgeführt werden.

## Änderungen an der GTM-Konfiguration

### Gemeinsamer Container

Der Container `GTM-THM3G9KX` wird auf beiden Domains verwendet, aber unterschiedlich gestartet:

- Auf der Website lädt `cookie-consent.js` GTM erst nach Einwilligung.
- Auf Shore wird GTM bereits durch Shore geladen.
- Auf Shore darf `cookie-consent.js` keinen zweiten GTM-Container laden.
- Der Banner wird auf Shore über einen GTM-Tag mit dem Trigger **Consent Initialization** geladen.

Der GTM-Tag auf Shore lädt dabei nur das Banner-Script beziehungsweise initialisiert den Banner. Er ist kein Marketing- oder Analytics-Tag.

### Consent Initialization

Im GTM-Container wird ein Consent-Initialization-Tag eingerichtet, das vor allen anderen Tags den Default auf `denied` setzt beziehungsweise die Consent-Initialisierung des wiederverwendeten Banners ausführt.

Für Google-Tags werden die Consent-Anforderungen gesetzt:

- `ad_storage`
- `ad_user_data`
- `ad_personalization`
- `analytics_storage`

### Vollständige Tag-Blockierung

Alle Marketing- und Analytics-Tags müssen zusätzlich zu den Consent-Signalen ausdrücklich blockiert werden:

- Google-Tags erhalten die passenden GTM-Consent-Checks.
- Nicht-Google-Marketing- und Analytics-Tags erhalten zusätzliche Trigger-Bedingungen, die nur bei aktivem Consent auslösen.
- Tags dürfen nicht allein deshalb feuern, weil GTM geladen wurde.
- Es dürfen keine Ausnahme- oder All-Pages-Trigger verwendet werden, die diese Consent-Bedingungen umgehen.
- Vor Zustimmung dürfen keine Tags durch `dataLayer`-Events nachträglich zur Ausführung gelangen.

Damit bleibt Shore trotz bereits geladenem GTM vollständig trackingfrei, bis der Nutzer dort zugestimmt hat.

### Google-Ads-Cross-Domain-Attribution

Die Cross-Domain-Attribution wird über die GTM-Konfiguration erhalten:

- Conversion Linker auf der Website und auf Shore aktivieren.
- `connect.shore.com` als zulässige Auto-Link-Domain konfigurieren.
- Buchungslinks beziehungsweise die Weiterleitung zur Shore-Seite mit dem Google-Linker dekorieren.
- Die Linker-Dekoration nur bei erteilter Marketing-Einwilligung ausführen.
- Auf Shore die übergebenen `_gl`-Informationen für Google Ads verwenden.

Ohne Einwilligung wird keine Attribution-ID übertragen. Die Attribution ist daher für Nutzer mit gültiger Marketing-Einwilligung gewährleistet, nicht für Nutzer ohne Einwilligung.

## Neue Google-Ads-Conversion

Die neue Conversion wird ausschließlich durch das Shore-Event `booking-success` ausgelöst:

1. In GTM einen eigenen Trigger für `booking-success` anlegen.
2. Diesen Trigger zusätzlich an gültigen Marketing-Consent binden.
3. Eine eigene Google-Ads-Conversion-Aktion für erfolgreiche Buchungen verwenden.
4. Die bisherige Klick-Conversion als getrennte, vorläufige Conversion-Aktion bestehen lassen.
5. Keine zusätzliche Conversion auf Seitenaufruf, Button-Klick oder GTM-Initialisierung für die neue Buchungs-Conversion einrichten.

Eine Event-Deduplizierung wird zunächst nicht ergänzt. Sie wird nur eingeführt, wenn Tests nachweisen, dass Shore dasselbe `booking-success`-Event mehrfach sendet.

## Umsetzungsreihenfolge

1. GTM-Container prüfen und alle bestehenden Marketing- und Analytics-Tags erfassen.
2. `cookie-consent.js` domainunabhängig und für den Widerruf erweiterbar machen.
3. Consent-Mode-v2-Default und Consent-Updates integrieren.
4. Website: GTM-Laden weiterhin strikt an „Alle akzeptieren“ binden.
5. Shore: Banner über GTM Consent Initialization laden.
6. Für alle Marketing- und Analytics-Tags Consent Checks und zusätzliche Trigger-Bedingungen konfigurieren.
7. Conversion Linker für Website und Shore konfigurieren.
8. `booking-success` als neue, eigenständige Google-Ads-Conversion testen.
9. Bestehende Klick-Conversion bis zum erfolgreichen Test weiterlaufen lassen.
10. Widerruf auf beiden Domains testen.

## Abnahmetests

- Website ohne Entscheidung: kein GTM und keine Marketing-/Analytics-Requests.
- Website mit „Nur essenzielle“: kein GTM und keine Marketing-/Analytics-Requests.
- Website mit „Alle akzeptieren“: GTM genau einmal laden.
- Shore ohne Entscheidung: GTM darf vorhanden sein, aber kein Marketing- oder Analytics-Tag darf feuern.
- Shore mit „Nur essenzielle“: keine Marketing- oder Analytics-Tags.
- Shore mit „Alle akzeptieren“: nur erlaubte Tags feuern.
- Buchungslink nach Zustimmung: Cross-Domain-Attribution bleibt erhalten.
- Buchungslink ohne Zustimmung: keine Attribution-ID und kein Tracking.
- Bestehende Klick-Conversion: bleibt bis zum Abschluss der Testphase funktionsfähig.
- `booking-success`: löst ausschließlich die neue Buchungs-Conversion aus.
- Widerruf: nachfolgende Marketing- und Analytics-Tags bleiben blockiert.
- Banner-Layout und bisheriges Nutzerverhalten bleiben unverändert.
