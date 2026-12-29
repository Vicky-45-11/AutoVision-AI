# AutoVision AI 2.0: implementation plan

The 2.0 specification is a roadmap. Work goes in priority order, one complete and tested slice at a time. Nothing is pushed or deployed without the owner's approval.

## P0: foundation
- [x] Repository audit (AUDIT.md)
- [x] Genuine inference verified locally and live
- [x] Preprocessing and class mapping verified
- [x] Reported accuracy re-measured
- [x] Upload security reviewed
- [x] Persistent history on the live site: browser-side guest history (IndexedDB)
- [ ] Dashboard from browser history; hosted database later, with approval
- [x] Regression tests for every change

## P1: core product
- [x] Calibrated confidence and reliability bands (validation-fitted)
- [x] Smart Model Router with measured policies, in Studio and the API
- [ ] Router modes in Batch analysis
- [ ] Reliability diagram and router results on the Models page
- [ ] Explainability lab upgrades: Grad-CAM++ and alternative-class maps side by side
- [ ] Live camera workspace (`/live`) with measured latency and frame rate (the in-browser edition already has one to reuse)
- [ ] Robustness Lab 2.0: motion blur, grayscale, resolution reduction, downloadable experiment report

## P2: differentiation
- [ ] PartMatch: dedicated similarity search page on the existing embedding index, with filters and evaluation
- [ ] Dataset Observatory: class balance, split view, near-duplicates, embedding map, misclassification explorer
- [ ] Component Digital Passport: PDF and JSON export with QR code
- [ ] Human vs AI 2.0: difficulty levels, timed mode, personal records (local only, no fake leaderboard)
- [ ] Parts library (`/parts`) built from the existing component knowledge base
- [ ] Multilingual assistant: needs an LLM provider and verified sources (blocked until configured)

## P3: infrastructure
- [ ] PWA manifest and offline parts library
- [ ] Authentication and cloud sync (Supabase; needs approval and credentials)
- [ ] PDF reports

## P4: experimental (blocked until a licensed dataset and a trained, validated model exist)
- Multi-component detection
- Segmentation
- Visible damage assessment
