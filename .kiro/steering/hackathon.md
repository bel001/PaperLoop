---
inclusion: always
---

# Kiroween 2026 Compliance

Category: **Frankenstein** (stitching together unrelated technologies: paper, computer vision, Git-style version control, offline web apps).

## Repository requirements

- Public GitHub repository with all source code and instructions to run it.
- OSI-approved open-source license file at the root, visible in the GitHub About section.
- The root `.kiro/` directory (steering, specs, hooks) is committed. Never add `.kiro` or any of its subdirectories to `.gitignore`.
- No secrets, API keys, credentials, or personal data in any commit.
- Third-party assets and their licenses are listed in `THIRD_PARTY_NOTICES.md` (fonts, icons, libraries with notable licenses).

## Delivery requirements

- The functional application (`apps/web`) has a publicly accessible URL by submission time.
- README explains what PaperLoop is, how to install, run, build, and test it, and how Kiro was used. `README.es.md` mirrors it in Spanish.
- The Devpost submission, demo narration, and hackathon presentation are in English. Spanish versions of public materials may exist but must make identical claims.
- `docs/kiro-usage.md` records genuine examples of Kiro contributions: specs, steering, hooks, and notable agent sessions. Record them as they happen; do not reconstruct or invent them.

## Integrity rules

- Git history reflects actual work: incremental commits, no backdating, no squashing everything into one commit at the end.
- Do not fabricate tests, benchmarks, usage statistics, testimonials, or history.
- Demo videos and screenshots must show the real application.

## Before submission (Phase 09) checklist

- [ ] Repo public, license detected by GitHub
- [ ] `.kiro/` present in the default branch
- [ ] Live app URL works offline after first load
- [ ] README setup commands verified on a clean clone
- [ ] Demo video recorded from the real app
- [ ] `docs/kiro-usage.md` complete
