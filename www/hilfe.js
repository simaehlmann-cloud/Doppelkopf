/* Kreuzdame – Anleitung und Spielregeln (Inhalt der Seite „Hilfe“). Reiner Text, kein Zugriff auf Daten. */
(function (root) {
  "use strict";

  const SKAT_TABELLE = `<div class="pad"><table class="htab"><thead><tr><th>Spiel</th><th>Grundwert</th><th>Beispiel</th></tr></thead><tbody>
    <tr><td><span class="red">♦</span> Karo</td><td class="v">9</td><td>mit 1, Spiel 2 = 18</td></tr>
    <tr><td><span class="red">♥</span> Herz</td><td class="v">10</td><td>ohne 2, Spiel 3 = 30</td></tr>
    <tr><td>♠ Pik</td><td class="v">11</td><td>mit 1, Spiel 2, Hand 3 = 33</td></tr>
    <tr><td>♣ Kreuz</td><td class="v">12</td><td>mit 2, Spiel 3 = 36</td></tr>
    <tr><td>Grand</td><td class="v">24</td><td>mit 1, Spiel 2 = 48</td></tr>
    <tr><td>Null</td><td class="v">23</td><td>fester Wert</td></tr>
    <tr><td>Null Hand</td><td class="v">35</td><td>fester Wert</td></tr>
    <tr><td>Null ouvert</td><td class="v">46</td><td>fester Wert</td></tr>
    <tr><td>Null ouvert Hand</td><td class="v">59</td><td>fester Wert</td></tr>
  </tbody></table></div>`;

  const REIZ = "18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50, 54, 55, 59, 60, 63, 66, 70, 72 …";

  function html(version) {
    return `<main class="wrap hilfe">
  <section><h2>Hilfe</h2><p class="muted">Anleitung zur App und die Spielregeln von Doppelkopf und Skat. Eure eigenen Hausregeln stellt ihr unter „Einstellungen“ ein.</p>
    <nav class="chips" aria-label="Inhalt"><a class="chip" href="#hilfe" data-jump="h-app">So geht’s</a><a class="chip" href="#hilfe" data-jump="h-doko">Doppelkopf</a><a class="chip" href="#hilfe" data-jump="h-skat">Skat</a><a class="chip" href="#hilfe" data-jump="h-rechnen">So rechnet die App</a><a class="chip" href="#hilfe" data-jump="h-fragen">Fragen</a></nav></section>

  <section id="h-app"><h2>So geht’s</h2>
    <ol class="steps">
      <li><b>Abend anlegen:</b> Auf der Startseite „Neuen Spielabend starten“, oben Doppelkopf oder Skat wählen, Spieler in Sitzreihenfolge antippen oder eintippen. „G“ markiert, wer zuerst gibt.</li>
      <li><b>Spiel eintragen:</b> Unten auf „+ Spiel eintragen“. Bei Doppelkopf die zwei Gewinner antippen (beim Solo: „Solo“, gewonnen oder verloren, dann den Solisten) und die Tacken eintragen. Bei Skat Alleinspieler, Spiel, Spitzen und Ergebnis antippen: Den Spielwert rechnet die App.</li>
      <li><b>Mitlesen:</b> Im Reiter „Stand“ seht ihr, wer vorne liegt, wer gibt, wer aussetzt und ob Bock ist. Der Reiter „Spiele“ ist der Spielblock wie auf Papier.</li>
      <li><b>Korrigieren:</b> Im Spielblock auf ein Spiel tippen, ändern oder löschen. Alles danach wird sofort neu gerechnet. Gelöschtes liegt 30 Tage im Papierkorb (Einstellungen).</li>
      <li><b>Jemand geht früher:</b> Bei mehr Spielern als nötig im Reiter „Regeln“ unter „Wer spielt noch mit?“ auf „Hört auf“ tippen. Ab dem nächsten Spiel geht es ohne diese Person weiter. Mit „Jetzt abrechnen“ ist sie gleich ausbezahlt, die App zieht das am Ende ab.</li>
      <li><b>Abrechnen:</b> „Abend beenden“ zeigt die Abrechnung mit „Wer zahlt wem?“. Mit „Ergebnis teilen“ geht sie z. B. per WhatsApp an die Runde.</li>
      <li><b>Schnelles Spiel:</b> Für jedes Spiel ohne Regelwerk. Auf der Startseite „Schnelles Spiel“, Namen eintragen, dann pro Spiel nur die Beträge je Spieler (Punkte oder Euro). Bock und Bockrunden gehen per Antippen. Am Ende „Spiel beenden“ für die Abrechnung.</li>
      <li><b>Sichern:</b> Die Daten liegen nur auf diesem Gerät. Speichert ab und zu eine Sicherungsdatei (Einstellungen → Sicherung), z. B. in eure Cloud oder per Nachricht an euch selbst. Damit zieht ihr auch auf ein neues Handy um.</li>
    </ol>
    <p class="small muted">Regeln für einen laufenden Abend ändert ihr in dessen Reiter „Regeln“. Die App rechnet dann alle Spiele dieses Abends neu. Die Standardregeln für neue Abende stehen unter „Einstellungen“, getrennt für Doppelkopf und Skat. Dort speichert ihr auch Regelvorlagen (z. B. „Stammtisch“, „Familie“) und wählt sie beim neuen Abend aus. „Unsere Hausregeln“ setzt alles auf den Anfang zurück.</p>
  </section>

  <section id="h-doko"><h2>Doppelkopf in Kürze</h2>
    <details open><summary>Karten, Parteien und Ziel</summary>
      <p>Vier spielen mit 40 Karten, ohne Neunen: Jede Karte von Bube, Dame, König, Zehn und As gibt es in jeder Farbe zweimal. Jeder bekommt 10 Karten. Wer eine Kreuz-Dame („die Alte“) hat, spielt <b>Re</b>, die anderen beiden spielen <b>Kontra</b>. Wer zu wem gehört, zeigt sich erst im Spiel. Hat einer beide Kreuz-Damen, kann er eine <b>Hochzeit</b> ansagen (der erste fremde Stich bestimmt den Partner) oder still ein Solo spielen.</p>
      <p>Im Spiel sind 240 Augen: As 11, Zehn 10, König 4, Dame 3, Bube 2. Re gewinnt mit mindestens 121 Augen, Kontra mit 120.</p></details>
    <details><summary>Trümpfe</summary>
      <p>Von hoch nach niedrig: Herz-Zehn („Dulle“), die vier Damen (Kreuz, Pik, Herz, Karo), die vier Buben (Kreuz, Pik, Herz, Karo), dann Karo-As, Karo-Zehn, Karo-König. Das sind 24 Trümpfe. Liegen zwei gleiche Karten in einem Stich, gewinnt die erste.</p></details>
    <details><summary>Ansagen</summary>
      <p>„Re“ bzw. „Kontra“ und danach „keine 90“, „keine 60“, „keine 30“, „schwarz“. Ansagen sind nur bis zu einem bestimmten Zeitpunkt erlaubt (meist bis zur zweiten Karte). Jede Ansage, die nicht erfüllt wird, kostet die ansagende Partei das Spiel.</p></details>
    <details><summary>Punkte (Tacken)</summary>
      <p>Gewonnen 1, je 30 Augen Vorsprung über 120 (keine 90, keine 60, keine 30, schwarz) jeweils 1, gegen die Alten 1 (wenn Kontra gewinnt), dazu Sonderpunkte: <b>Fuchs gefangen</b> (Karo-As der Gegner im eigenen Stich), <b>Doppelkopf</b> (ein Stich mit mindestens 40 Augen), <b>Karlchen</b> (Kreuz-Bube macht den letzten Stich). Die Verlierer zahlen den Gewinnern denselben Wert.</p></details>
    <details><summary>Soli</summary>
      <p>Ein Spieler spielt allein gegen drei: <b>Damensolo</b> und <b>Bubensolo</b> (nur Damen bzw. Buben sind Trumpf), <b>Farbsolo</b> (eine Farbe ist Trumpf statt Karo), <b>Fleischloser</b> (kein Trumpf). Der Solist bekommt bzw. zahlt den Spielwert von jedem Gegner, also dreifach.</p></details>
    <details><summary>Bockrunden</summary>
      <p>Nach besonderen Spielen (z. B. verlorenes Solo, Spiel mit 0 Punkten, Gegenansage oder eure eigenen Auslöser) folgt eine Bockrunde: so viele Spiele, wie Spieler am Tisch sitzen, und jedes zählt doppelt. Kommt während einer Bockrunde eine neue dazu, wird es Doppelbock (×4), wenn ihr das so eingestellt habt.</p></details>
    <details><summary>Andere Varianten</summary>
      <ul>
        <li><b>Mit Neunen:</b> 48 Karten, jeder bekommt 12. Die Neun zählt 0 Augen, die Karo-Neun ist der niedrigste Trumpf (26 Trümpfe). Augen und Wertung bleiben gleich, die Spiele dauern nur länger.</li>
        <li><b>Zweite Dulle sticht die erste:</b> Liegen beide Herz-Zehnen in einem Stich, gewinnt die zweite (oft außer im letzten Stich).</li>
        <li><b>Schweinchen:</b> Wer beide Karo-Asse hat, darf sie zu den höchsten Trümpfen machen. Als eigener Faktor in den Regeln einstellbar.</li>
        <li><b>Armut:</b> Wer höchstens drei Trümpfe hat, darf sie einem Partner geben, der dafür mitspielt.</li>
        <li><b>Re und Kontra zählen:</b> Ohne Pflichtansage verdoppelt schon jedes Re oder Kontra. In der App schaltet ihr dafür in den Regeln „Pflichtansage“ aus.</li>
      </ul></details>
  </section>

  <section id="h-skat"><h2>Skat in Kürze</h2>
    <details open><summary>Karten, Reizen und Ziel</summary>
      <p>Drei spielen mit 32 Karten (Sieben bis As in vier Farben), jeder bekommt 10, zwei liegen als <b>Skat</b> verdeckt. Durch <b>Reizen</b> wird ermittelt, wer gegen die beiden anderen allein spielt. Gereizt wird mit Spielwerten: ${REIZ}</p>
      <p>Der Alleinspieler darf den Skat aufnehmen und zwei Karten drücken oder <b>Hand</b> spielen (ohne Skat). Im Spiel sind 120 Augen: As 11, Zehn 10, König 4, Dame 3, Bube 2. Der Alleinspieler gewinnt mit mindestens 61 Augen.</p></details>
    <details><summary>Spielwert</summary>
      <p><b>Spielwert = Grundwert × Stufen.</b> Die Stufen sind: Spitzen + 1 für „Spiel“, dazu je 1 für Hand, Schneider, Schneider angesagt, Schwarz, Schwarz angesagt und ouvert.</p>
      <p><b>Spitzen</b> zählen die Buben von oben ohne Lücke: Mit dem Kreuz-Buben spielt man „mit 1“, mit Kreuz- und Pik-Buben „mit 2“ usw. Fehlt der Kreuz-Bube, spielt man „ohne“ so viele, wie oben fehlen. Bei Farbspielen zählen die Trümpfe der Farbe weiter (bis 11), beim Grand nur die Buben (bis 4).</p>
      ${SKAT_TABELLE}
      <p><b>Schneider:</b> Eine Partei hat höchstens 30 Augen. <b>Schwarz:</b> Eine Partei macht keinen Stich. Schneider und Schwarz ansagen sowie ouvert (offen) spielen geht nur aus der Hand. Ein offenes Farbspiel oder ein offener Grand gilt als Schwarz angesagt.</p></details>
    <details><summary>Verloren und überreizt</summary>
      <p>Ein verlorenes Spiel zählt doppelt minus. Ist das Spiel am Ende weniger wert als gereizt, ist es <b>überreizt</b>: Es ist verloren, und zwar mit dem nächsten Vielfachen des Grundwerts, das mindestens den Reizwert erreicht. Beispiel: Gereizt bis 23, gespielt Karo mit 1 (18) → verloren mit 27, doppelt also −54.</p></details>
    <details><summary>Kontra und Re</summary>
      <p>Ein Gegenspieler kann „Kontra“ sagen (Spielwert ×2), der Alleinspieler darauf „Re“ (×4). Viele Runden lösen damit auch eine Bockrunde aus.</p></details>
    <details><summary>Liste nach Seeger-Fabian</summary>
      <p>Die übliche Wertung bei Turnieren und vielen Runden: Gewonnen gibt Spielwert + 50, verloren −2 × Spielwert − 50. Verliert der Alleinspieler, bekommen bei drei Spielern die beiden Gegenspieler je 40, ab vier Spielern alle anderen je 30. So lohnt sich auch gutes Gegenspiel.</p></details>
    <details><summary>Ramsch und Eingepasst</summary>
      <p>Passen alle, wird je nach Runde neu gegeben („eingepasst“) oder <b>Ramsch</b> gespielt: Nur Buben sind Trumpf, jeder spielt für sich, wer die meisten Augen hat, verliert (und schreibt sie sich meist minus). <b>Jungfrau:</b> Wer keinen Stich macht, verdoppelt den Wert. <b>Schieben:</b> Wer den Skat nicht anschaut, schiebt ihn weiter, jedes Schieben verdoppelt. <b>Durchmarsch:</b> Einer macht alle Stiche und gewinnt.</p></details>
    <details><summary>Mehr als drei Spieler</summary>
      <p>Am Tisch spielen immer drei. Bei vier Spielern setzt der Geber aus, bei fünf und mehr spielen die drei links vom Geber, alle anderen setzen aus. Der Geber rückt nach jedem Spiel weiter. Bei Seeger-Fabian bekommen Aussetzer bei verlorenem Spiel ihre 30 mit, bei „kassiert von jedem“ zahlen sie auf Wunsch mit.</p></details>
  </section>

  <section id="h-rechnen"><h2>So rechnet Kreuzdame</h2>
    <details open><summary>Doppelkopf</summary>
      <p>Ihr tragt die <b>Tacken</b> ein, die das Spiel bringt. Pflichtansage: Ein einfaches Re oder Kontra zählt nicht. Jeder Druck auf „×2“ verdoppelt: Gegenansage ×2, Sub ×4, In ×8 (ohne Pflichtansage zählt schon Re oder Kontra ×2). Dazu kommen Zusatztacken, eigene Faktoren, Schwarz und Bock. Gewinner bekommen den Wert, Verlierer zahlen ihn. Der Solist bekommt bzw. zahlt das Dreifache, mit einem Solo-Faktor in den Regeln entsprechend mehr. Euro = Tacken × Cent pro Tacken, auf Wunsch mit Höchstbetrag pro Spiel oder Abend. Wurde verdoppelt und gibt es Bock nur bei Kontra-Sieg, muss Re oder Kontra angetippt sein. Wer die Tacken nicht selbst zählen will, öffnet „Tacken zählen lassen“: gewonnen 1, je 1 für keine 90, 60, 30 und je 1 für jede Absage.</p></details>
    <details><summary>Skat</summary>
      <p>Die App rechnet den Spielwert aus Spiel, Spitzen und Extras und zieht bei verlorenen Spielen doppelt ab. Je nach Einstellung schreibt sie wie auf der <b>Skatliste</b> (nur der Alleinspieler bekommt Punkte, wahlweise nach Seeger-Fabian) oder der Alleinspieler <b>kassiert von jedem Gegner</b>. Bei der Liste wird am Ende so abgerechnet, dass jeder jedem die Differenz der Punkte zahlt (oder gegen den Durchschnitt). Euro = Punkte × Cent pro Punkt, auf Wunsch mit Höchstbetrag pro Spiel (je Gegenspieler) oder pro Abend. Statt Bockrunden lassen sich Ramschrunden spielen.</p></details>
    <details><summary>Schnelles Spiel</summary>
      <p>Die App zählt die eingetragenen Beträge zusammen. Bei Bock zählt das Spiel mehrfach (Bock ×2, Doppelbock ×4). „Löst Bockrunde aus“ macht die nächsten Spiele, so viele wie Spieler, zu Bockspielen. Die Stufe eines Spiels könnt ihr auch von Hand setzen. Abgerechnet wird gegen den Durchschnitt: Ist die Summe aller Stände 0, zahlt jeder genau seinen Stand. Tragt ihr nur Gewinne ein, zahlt jeder die Differenz zum Durchschnitt.</p></details>
    <details><summary>Übertrag, Direkt und Limit</summary>
      <p>Ein Stand vom letzten Abend lässt sich als Übertrag eintragen. „Direkt“ trägt Beträge pro Spieler ohne Rechnung ein, etwa für Sonderfälle. Mit einem Höchstbetrag zahlt niemand mehr, und die Gewinner bekommen anteilig weniger.</p></details>
  </section>

  <section id="h-fragen"><h2>Häufige Fragen</h2>
    <details><summary>Wo sind meine Daten?</summary><p>Nur auf diesem Gerät. Es gibt kein Konto und keinen Server. Darum ist die Sicherungsdatei wichtig, wenn ihr das Handy wechselt oder die Browserdaten löscht.</p></details>
    <details><summary>Ich habe aus Versehen etwas gelöscht.</summary><p>Gelöschte Spiele und Abende liegen 30 Tage im Papierkorb (Einstellungen → Papierkorb). Außerdem legt die App automatisch Sicherungen der letzten Stände an.</p></details>
    <details><summary>Was kostet Kreuzdame?</summary><p>Im Browser ist alles kostenlos. In den Apps aus dem Play Store und App Store ist ein Abend gratis, danach gibt es die Vollversion als einmaligen Kauf für 3,99 € (kein Abo). Der Gratisabend beginnt mit dem ersten gespeicherten Spiel und läuft 12 Stunden oder bis ihr ihn beendet. Löschen oder Abbrechen gibt ihn nicht wieder frei. Eingetragene Abende bleiben immer sichtbar. Auf einem neuen Handy holt „Käufe wiederherstellen“ (Einstellungen → Vollversion) den Kauf zurück.</p></details>
    <details><summary>Wir spielen mit anderen Regeln.</summary><p>Fast alles lässt sich unter „Einstellungen“ anpassen oder abschalten, für Doppelkopf und Skat getrennt. Verschiedene Regelsätze speichert ihr als Vorlagen. Was die App nicht rechnen muss, passt in die Hausregeln-Notiz.</p></details>
  </section>

  <section><div class="row"><a class="btn small" href="#datenschutz">Datenschutz</a><a class="btn small" href="#impressum">Impressum</a></div><p class="small muted">Kreuzdame ${version}</p></section>
</main>`;
  }

  root.KD_HILFE = { html };
})(typeof globalThis !== "undefined" ? globalThis : this);
