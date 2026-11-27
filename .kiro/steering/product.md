---
inclusion: always
---

# Product: PaperLoop

- Brand tagline: **Git for the physical world.**
- Marketing tagline: **Work on paper. Sync without losing a thing.**

## What PaperLoop is

PaperLoop turns printed documents into offline, version-controlled interfaces for digital applications. It combines computer vision, versioning, conflict detection, domain-aware merging, and auditable synchronization.

Core innovation: physical paper workflows connected to digital application state using Git concepts (revisions, branches, diffs, merges, conflicts, provenance).

PaperLoop is NOT a generic OCR app, document scanner, UI design tool, or inventory management system. Inventory is only the first demonstration domain.

## Core workflow

Digital workspace → Versioned PDF → Print → Physical editing → Scan → Extract changes → Validate → Merge → New digital revision.

Every printed document is a "checkout" of a specific revision. Every scan is a candidate "commit" against that base revision.

## Reference scenario (MVP target)

1. Digital inventory holds 10 boxes at revision V1.
2. Two physical documents are generated from V1.
3. Worker A requests 7 boxes; Worker B requests 6 boxes.
4. Both documents are scanned.
5. PaperLoop detects that combined demand (13) exceeds stock (10).
6. A human resolves the conflict.
7. PaperLoop creates revision V2 that preserves the provenance of both documents.

## Target users

- Operators and field workers who work on paper (warehouses, workshops, clinics, schools, events) where devices are scarce, shared, or unreliable.
- Supervisors who must reconcile paper edits into a trustworthy digital record.
- Developers who want to add paper-based offline interfaces to their apps.

## MVP boundaries

In scope (across phases): one inventory workspace, versioned PDF + QR generation, scan and extraction of marked changes, conflict detection, human-driven resolution, audit history, offline-first PWA.

Out of scope for the MVP: authentication, multi-tenant cloud sync, cloud-hosted databases, paid APIs, external AI services, handwriting recognition beyond constrained form fields, domains other than inventory.

## Product rules

- Never lose a change silently. Every extracted change is merged, rejected, or flagged for a human.
- Humans resolve business conflicts; the system detects and explains them.
- Provenance is mandatory: every revision records which documents and scans produced it.
- Data stays on the user's device by default (privacy by design).
- Bilingual from the start: English (default) and Spanish with equivalent functionality, offline included. See `localization.md`.
- Prioritize the functional application over promotional work.
