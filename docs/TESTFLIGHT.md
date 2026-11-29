# Kreuzdame nach TestFlight hochladen (ohne Mac)

Der Workflow **„iOS-Projekt prüfen und hochladen“** (`.github/workflows/ios.yml`) baut die App auf einem Mac-Läufer von GitHub, signiert sie und lädt sie nach App Store Connect. Du brauchst dafür nur einen Browser. Das Vorgehen ist dasselbe wie bei Zirkelwerk.

## Einmalig in Apple Developer und App Store Connect

1. **App-ID** `de.simaehlmann.kreuzdame` unter [Identifiers](https://developer.apple.com/account/resources/identifiers/list) (Typ App, Explicit). In-App-Kauf ist bei jeder App-ID automatisch dabei.
2. **App** in [App Store Connect](https://appstoreconnect.apple.com/apps) mit dieser Bundle-ID anlegen (Name „Kreuzdame: Doppelkopf & Skat“, SKU `kreuzdame`).
3. **Profil** unter [Profiles](https://developer.apple.com/account/resources/profiles/list): *Distribution → App Store Connect*, App-ID Kreuzdame, dein Apple-Distribution-Zertifikat. Herunterladen (`.mobileprovision`). Das Profil läuft nach einem Jahr ab, dann neu erstellen und das Secret ersetzen.

## Secrets im Repository

GitHub → Repository **Doppelkopf** → *Settings → Secrets and variables → Actions → New repository secret*. Secrets gelten nur für ein Repository, deshalb müssen sie hier neu eingetragen werden, auch wenn sie bei Zirkelwerk schon stehen.

| Secret | Inhalt |
|---|---|
| `IOS_CERTIFICATE_P12_BASE64` | die `.p12` (Apple Distribution samt privatem Schlüssel) als Base64 |
| `IOS_CERTIFICATE_PASSWORD` | das Passwort der `.p12` |
| `IOS_PROVISIONING_PROFILE` | die `.mobileprovision` von Kreuzdame als Base64 |
| `ASC_KEY_ID` | Schlüssel-ID des API-Schlüssels (App Store Connect → Benutzer und Zugriff → Integrationen) |
| `ASC_ISSUER_ID` | Issuer-ID (steht über der Schlüsselliste) |
| `ASC_KEY_P8` | Inhalt der `.p8` als Klartext, vollständig mit `-----BEGIN PRIVATE KEY-----` und `-----END PRIVATE KEY-----` |

Die Team-ID liest der Workflow aus dem Profil, und es wird immer mit „Apple Distribution“ signiert. `IOS_TEAM_ID` und `IOS_SIGNING_IDENTITY` (von Zirkelwerk bekannt) schaden nicht, werden hier aber nicht gebraucht.

**Base64 unter Windows** (PowerShell, im Ordner der Datei):

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\Zertifikat.p12")) | Set-Clipboard
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\Kreuzdame_App_Store.mobileprovision")) | Set-Clipboard
```

Danach steht der Text in der Zwischenablage und kann direkt ins Secret eingefügt werden.

## Hochladen

1. GitHub → *Actions* → **iOS-Projekt prüfen und hochladen** → **Run workflow**, Branch `main`, Haken „hochladen“ an.
2. Nach etwa 10 Minuten ist der Lauf grün. Oben in der Zusammenfassung stehen Version und Build-Nummer. Die IPA liegt zusätzlich als Download im Lauf.
3. Nach 5 bis 30 Minuten erscheint der Build in App Store Connect unter **TestFlight**. Beim ersten Build ggf. die Exportfrage beantworten (sollte durch `ITSAppUsesNonExemptEncryption = NO` entfallen).
4. *TestFlight → Interne Tests → +* eine Gruppe anlegen, dich selbst hinzufügen. Auf dem iPhone die App **TestFlight** öffnen und Kreuzdame installieren.

## Gut zu wissen

- **Build-Nummer** kommt aus der Version in `package.json`: 3.3.0 wird Build 30300. Apple nimmt jede Nummer nur einmal an. Für einen weiteren Upload muss die Version steigen (z. B. 3.3.1).
- Ohne Haken „hochladen“ wird nur signiert und die IPA abgelegt. Fehlen Secrets, wird der jeweilige Teil mit einer Warnung übersprungen.
- Bei normalen Pushes läuft wie bisher nur der Bau ohne Signatur, nichts wird hochgeladen.
- **Kauf testen:** In TestFlight wird nichts abgebucht. Den In-App-Kauf vorher in App Store Connect anlegen, siehe [VOLLVERSION.md](VOLLVERSION.md).

## Wenn der Lauf rot wird

| Meldung | Lösung |
|---|---|
| „Zertifikat ließ sich nicht importieren“ | Passwort im Secret prüfen; `.p12` neu als Base64 kopieren. |
| „kein Apple-Distribution-Zertifikat“ | Die `.p12` enthält ein Entwicklungszertifikat. Das Distribution-Zertifikat aus der Schlüsselbundverwaltung exportieren. |
| „Profil gehört zu …“ | Falsches Profil im Secret (z. B. das von Zirkelwerk). |
| „Profil enthält Geräte“ | Entwicklungs- oder Ad-hoc-Profil. Neu als *Distribution → App Store Connect* erstellen. |
| altool: „bundle version … already been used“ | Version in `package.json` erhöhen. |
| altool: „API key not found“ / 401 | `ASC_KEY_ID`, `ASC_ISSUER_ID` und `ASC_KEY_P8` prüfen. Der Schlüssel braucht mindestens die Rolle *App Manager*. |
