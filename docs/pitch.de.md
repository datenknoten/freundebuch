# Der Freundebuch-Pitch

**Version:** 1.0
**Datum:** 05.06.2026
**Status:** Aktiv

Wie man Freundebuch Freunden, Familie und allen erklärt, die fragen "und was baust du da eigentlich?" - in einem Satz, in dreißig Sekunden oder in einem richtigen Gespräch.

Die englische Version liegt unter [pitch.md](./pitch.md). Dies ist eine idiomatische Übersetzung, keine wörtliche - nimm, was zum Gespräch passt.

---

## Der Eine-Satz-Pitch

> "Ein Freundebuch für Erwachsene - merk dir alles über die Menschen, die dir wichtig sind, und verlier nie den Kontakt."

---

## Der Aufzug-Pitch (30 Sekunden)

> "Kennst du noch das Freundebuch aus dem Kindergarten? Jeder hat eine Seite ausgefüllt - Lieblingsfarbe, Traumberuf, Hobbys. Als Erwachsene lernen wir viel mehr Menschen kennen, aber aufschreiben tun wir nichts mehr. Freundebuch holt das zurück: Jeder Mensch in deinem Leben bekommt eine Seite. Die Namen der Kinder, wie ihr euch kennengelernt habt, worüber ihr beim letzten Mal geredet habt, der Geburtstag. Es synchronisiert sich mit den Kontakten auf deinem Handy - es ist also nicht *noch ein* Adressbuch, sondern dein Adressbuch, nur mit Gedächtnis. Und es läuft auf meinem eigenen Server, also wertet niemand deine Freundschaften für Werbung aus."

---

## Der Geschichten-Pitch (für ein echtes Gespräch)

**Aufhänger:**

> "Wann hast du zuletzt einen Geburtstag vergessen? Oder mitten im Gespräch nicht mehr gewusst, wie der Partner von jemandem heißt?"

**Problem:**

> "Das Adressbuch auf deinem Handy speichert Telefonnummern. Mehr nicht. Alles, was an einem Menschen wirklich zählt - wie ihr euch kennengelernt habt, wie die Kinder heißen, dass sie den Job gewechselt hat, dass du ihm noch einen Kaffee schuldest - lebt in deinem Kopf. Und Köpfe sind undicht."

**Lösung:**

> "Bei Freundebuch bekommt jeder Mensch eine Seite, wie in den Büchern aus dem Kindergarten. Nach einem Treffen schreibst du zwei Zeilen auf. Beim nächsten Mal wirfst du einen Blick auf die Seite - und bist sofort der Mensch, der sich *erinnert*. Das merken Leute. Es fühlt sich nach Aufmerksamkeit an, weil es Aufmerksamkeit ist - nur mit Backup."

**Alleinstellungsmerkmal:**

> "Und es versteht Gruppen. Leg eine Familie an - sag, wer Elternteil ist und wer Kind - und es leitet alle Beziehungen zwischen den Mitgliedern automatisch ab. Füg jemanden einer Firma hinzu, und alle dort werden Kollegen. Das kann keine andere App."

**Privatsphäre als Abschluss:**

> "Es ist kein Startup, das deine Daten verkauft oder morgen dichtmacht. Open Source, läuft auf Hardware, die du kontrollierst, und deine Kontakte synchronisieren über denselben offenen Standard, den dein Handy sowieso schon spricht."

---

## Aufhänger je nach Publikum

Verschiedene Menschen interessieren sich für verschiedene Dinge. Fang mit dem an, was zieht.

| Publikum | Einstieg |
|---|---|
| Nicht-technische Freunde | Der Geburtstags-/Gedächtnis-Schmerz. "Sei der Mensch, der sich erinnert." Dann eine Freunde-Seite auf dem Handy zeigen |
| Datenschutzbewusste | "Google kennt deine Kontakte. Hier liegen sie auf einem Server, den wir kontrollieren" |
| Technikmenschen | Self-hosted, AGPL, SvelteKit/Hono/PostgreSQL + PostGIS, CardDAV mit vCard 4.0, MCP-Server für KI-Assistenten, wöchentliche Releases |
| Power-User | "Am Desktop brauchst du kaum die Maus - suchen, öffnen, bearbeiten geht alles per Tastatur." Dann vorführen: mit ein paar Tastendrücken von der Suche zur Seite eines Freundes |
| Monica-Nutzer | "Monicas CardDAV dupliziert Kontakte auf iOS, und der Fehler wurde für v4 als nicht geplant geschlossen. Freundebuch synchronisiert sauber mit Apple Kontakte und ist heute stabil, während Monica v6 noch in der Vorschau ist" - siehe [comparison-monica.md](./comparison-monica.md) |
| Familie / Partner | Geteiltes Wissen: "Wir wissen beide noch, welche Cousine die Nussallergie hat" |

---

## Einwände entkräften

**"Ist das nicht ein bisschen creepy, seine Freunde zu tracken?"**

> "Ist ein Adressbuch aus Papier creepy? Einen Geburtstag aufzuschreiben ist keine Überwachung - es ist das Gegenteil davon, Menschen als austauschbar zu behandeln. Creepy ist, wenn ein Konzern das *mit dir* macht. Hier bist du es selbst, privat, mit Absicht aufmerksam."

**"Ich benutz einfach meine Handy-Kontakte."**

> "Die behältst du - Freundebuch synchronisiert sich damit. Es ergänzt nur die Ebene, die dein Handy nicht kann: das Menschliche."

**"Noch eine App, die ich nach zwei Wochen vergesse?"**

> "Es funktioniert über die Kontakte-App, die du sowieso schon benutzt. Die Web-App ist für die Momente, in denen du die ausführliche Sicht willst."

**"Klingt nach einem Vertriebstool."**

> "Ganz bewusst nicht. Keine Pipelines, keine Leads. Das Vorbild ist ein Kinderfreundebuch, und das merkt man."

---

## Ehrliche Einschränkungen

Unaufgefordert dazusagen - Ehrlichkeit schafft mehr Vertrauen als Hochglanz:

- Junges Projekt in aktiver Entwicklung. Erinnerungen ("du hast seit drei Monaten nicht mit Anna geredet") stehen auf der Roadmap, sind aber noch nicht gebaut.
- Aktuell nur self-hosted - jemand muss einen Server dafür betreiben. (Dieser Jemand ist vermutlich die Person, die gerade pitcht.)

---

## Verwandte Dokumente

- [Brand Guide](./brand.md) - Terminologie und Tonfall, auf denen der Pitch aufbaut
- [Vergleich mit Monica](./comparison-monica.md) - für alle, die Alternativen abwägen
- [Konzeptdokument](./concept.md) - die vollständige Feature-Vision
