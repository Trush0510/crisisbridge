# CrisisBridge

Local student case management for university support teams. Requires Node.js 24+ with built-in SQLite. No package installation or external services are required.

## Run on this Mac

Double-click `Start-CrisisBridge.command` to run setup and start the server, or open Terminal in this directory. Run `npm run setup` once and save the eight generated account passwords. Running setup again preserves existing accounts. Run `npm start`, then open http://127.0.0.1:4174. Use Ctrl+C to stop. Run `npm test` to exercise the HTTP workflow against a separate in-memory database.

## Walk through a case

1. Sign in as aarav@campus.local and describe a situation in Support chat. For example, try “I need a flight home tomorrow and I will miss my exams.” Review the suggested priority and teams and submit.
2. Sign in as coordinator@campus.local and open the new case. Request a decision from Student finance and describe the support needed.
3. Sign in as finance@campus.local. Open the case, choose an outcome and record the reason.
4. Return to the student account to read the decision. The coordinator can close the case with a resolution after all pending decisions are recorded.

Each department can receive one request per case. Assigned departments see the original student description and their own request. Students and coordinators see the full case history. Reopen the case from the register to refresh after another user changes it.

## Implementation

The plain JavaScript browser client calls a same-origin Node HTTP API. SQLite stores users, expiring sessions, cases, department requests and history. Case changes and history entries commit in one transaction. Data persists in data/crisisbridge.sqlite. Use the same working directory across restarts. CRISISBRIDGE_DB overrides the database path and PORT overrides the listening port.

## Deployment scope

This release runs on loopback HTTP with generated local accounts. Use fictional data during evaluation. Institutional deployment still needs identity-provider integration, HTTPS, scoped campus administration, privacy and retention decisions, backup and restore testing, monitoring, accessibility review and a security assessment. Email delivery, document uploads and cross-campus tenancy are future capabilities.

## Automatic routing, approvals and return to study

Review the suggested category and any of the five support teams during intake. Each selected team immediately receives one task. A department reviewer can request authorisation for their task. Sign in as approver@campus.local to review the request and record the decision. Students and coordinators see the decision on the case. A coordinator can schedule dated return-to-study check-ins and mark each complete before closing the case.

## Chat and triage

Open http://127.0.0.1:4174. Type a message or choose a topic. Enter sends a message and Shift+Enter adds a line. Add context in chat, or use the pencil to rewrite the message. You can change the suggested priority, teams and category before submitting. Signing in as a student preserves your draft on that page. Submitting requires a separate confirmation. A refresh clears unsent chat.

The local POST /api/triage endpoint accepts a JSON object with a details string up to 3,000 characters. On supported Macs, the server compiles Triage.swift with the installed Swift compiler and uses Apple's on-device Foundation Models framework. It needs macOS 26 or newer, an available Apple Intelligence model and a compatible developer tools SDK. The first launch can take longer while Swift compiles. The server passes the text over standard input, validates the structured output and elevates explicit time-sensitive language. A preview creates no case. Only the confirmed details are saved to SQLite.

The assistant labels each suggestion with its source. Local rules take over when the model is unavailable, busy, times out or returns an invalid assessment. Set CRISISBRIDGE_RULES_ONLY=1 to use rules exclusively. In tests, a fixture simulates the model's structured response. A live model check requires seeing Apple Intelligence on the suggested plan.

Use the pause button in the header to stop decorative motion. The interface also honours the system reduced-motion setting.
