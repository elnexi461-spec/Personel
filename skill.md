# proxies.sx Partner Integration Feed

## Purpose

This repository contains structured lead intelligence data exported from the **proxies.sx CRM Dashboard**.  
Leads represent proxy-service pain points captured from public forums, social media, and support channels.

---

## Feed Schema (v1.0)

Every object in a `/leads/*.json` batch file conforms to the `PartnerLead` schema:

| Field | Type | Description |
|-------|------|-------------|
| `lead_id` | `string` | SHA-256 first 16 hex chars of `source_url\|handle` — stable, idempotent |
| `captured_at` | ISO 8601 | UTC timestamp of compilation |
| `source` | `string` | Platform name (e.g. `Reddit`, `Twitter / X`, `BlackHatWorld`) |
| `source_url` | `string (uri)` | Canonical URL of the originating post or thread |
| `signal_strength` | enum | `CRITICAL` / `HIGH` / `MEDIUM` / `LOW` |
| `need` | `string` | One-sentence technical summary of the reported problem |
| `evidence_quote` | `string` | Supporting evidence or direct technical notes from the source |
| `contact.handle` | `string` | Un-anonymized public forum handle |
| `contact.platform` | `string` | Platform of the contact |
| `partner_id` | `const` | Always `"elbadoo461@gmail.com"` |

---

## Compliance

- **No private PII** is collected — only publicly-visible forum handles.
- `lead_id` is a deterministic SHA-256 hash; it does not encode or store personal identifiers.
- All leads originate from **public posts** and open community forums.
- Compilation strips internal diagnostic flags before export.

---

## File Naming Convention

Batch files inside `/leads/` use strict ISO-8601 naming:

```
YYYY-MM-DDTHHMMSSZ.json
```

Example: `2026-06-13T235959Z.json`

---

## Manifest

`manifest.json` in the repository root is **auto-updated** on every compilation:

- `schema_version` — always `"1.0"`
- `partner_id` — always `"elbadoo461@gmail.com"`
- `generated_at` — ISO 8601 UTC of the last update
- `total_leads` — running total across all batches
- `batches[]` — array of batch metadata objects with `filename`, `lead_count`, and `sha256` checksum

---

## JSON Schema

See [`schema.json`](./schema.json) for the full Draft 2020-12 JSON Schema definition.

---

*proxies.sx CRM — Partner Integration Spec v1.0*
