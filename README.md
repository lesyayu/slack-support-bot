# Slack Support Bot

KI-gestuetzter Slack-Bot fuer automatisierten Kundensupport. Kombiniert RAG-basierte Dokumentationssuche mit GitHub-Issue-Kontext und einem AI Agent fuer natuerliche Antworten.

## Architektur

```
Slack Nachricht
       |
  [Channel Whitelist]
       |
  Erlaubter Kanal?
       |
  [RAG Search]
       |
  +---------+---------+
  |         |         |
Meili-   Qdrant    Qdrant
search   Issues    Docs
(Keyword)(Vektor)  (Chunks)
  |         |         |
  +---------+---------+
       |
  [Format Results]  <-- merge + deduplicate
       |
  [AI Agent]        <-- System Prompt + Suchkontext
       |
  [Parse Response]  <-- URL-Validierung, Slack Block Kit
       |
  [Slack Reply]     <-- Thread-Antwort mit Docs + Issues
       |
  [Escalation?]     <-- Button "Contact Support"
       |
  [Staff Channel]   <-- Weiterleitung an internes Team
```

## Funktionen

- **Drei Suchquellen parallel:** Meilisearch (Keyword), Qdrant Issues (Vektoren), Qdrant Docs Chunks (Vektoren)
- **Intelligentes Merging:** Deduplizierung ueber URL, Score-basiertes Ranking, Chunk-Konsolidierung
- **AI Agent:** GPT-4o mit Suchkontext als Tool-Ergebnis, antwortet im Slack-Thread
- **URL-Validierung:** Nur verifizierte Links aus den Suchergebnissen werden durchgelassen
- **Geschaeftszeiten-Logik:** Unterschiedliches Verhalten in/ausserhalb CET-Buerozeiten
- **Eskalation:** Automatisch bei Nicht-Antwort oder manuell per Button an Staff-Kanal
- **Kanalsteuerung:** Whitelist fuer erlaubte Kanaele, separate Staff-Kanaele

## Dateien

| Datei | Beschreibung |
|---|---|
| `format-results.js` | n8n Code Node: Merge und Ranking der drei Suchquellen |
| `parse-response.js` | n8n Code Node: URL-Validierung, Slack Block Kit Formatierung, Eskalationslogik |
| `test-questions.py` | RAG-Qualitaetstest: 20 Fragen in 3 Kategorien mit Konfidenz-Scoring |
| `rag-test-dataset.json` | Beispiel-Testdatensatz fuer RAG-Evaluierung |

## Tech-Stack

| Komponente | Technologie |
|---|---|
| Workflow-Engine | n8n (Self-Hosted) |
| Suchindex (Keyword) | Meilisearch |
| Vektordatenbank | Qdrant (Issues + Docs Chunks) |
| AI Agent | OpenAI GPT-4o |
| Bot-Framework | Slack Block Kit API |
| Interaktionen | Slack Interactive Components (Buttons) |

## RAG-Qualitaetstests

Das Skript `test-questions.py` evaluiert die RAG-Pipeline mit 20 kuratierten Fragen:

- **Technical** (8 Fragen): Setup, Integration, Konfiguration
- **Bug Reports** (6 Fragen): Bekannte Probleme, Workarounds
- **Feature Requests** (6 Fragen): Machbarkeit, existierende Funktionen

Jede Antwort wird nach Konfidenz bewertet (HIGH/MEDIUM/LOW) basierend auf:
- Anzahl relevanter Dokumente
- Score-Schwellwert (>= 0.50 fuer Docs)
- Vorhandensein von Inhalt in den Top-Ergebnissen

## Setup

### Voraussetzungen

- n8n-Instanz mit Slack-, OpenAI-, Qdrant- und Meilisearch-Credentials
- Slack App mit Event Subscriptions und Interactive Components
- Qdrant mit zwei Collections: `issues` und `docs_chunks`
- Meilisearch-Index mit Dokumentation

### Umgebungsvariablen

```bash
export RAG_WEBHOOK_URL="https://your-n8n.example.com/webhook/rag-search"
```

### RAG-Test ausfuehren

```bash
python test-questions.py
```

## Produktiveinsatz

Dieser Bot wurde fuer einen SaaS-Kunden im Software-Testing-Umfeld entwickelt und laeuft produktiv:

- **3 Slack-Kanaele** ueberwacht (Support, Defects, Staff)
- **~500 Dokumentationsseiten** indexiert (Meilisearch + Qdrant Chunks)
- **~1.000 GitHub Issues** als Vektorindex fuer Kontextsuche
- Automatische Eskalation ausserhalb der Geschaeftszeiten

## Lizenz

MIT
