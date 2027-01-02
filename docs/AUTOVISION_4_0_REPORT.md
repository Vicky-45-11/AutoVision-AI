# AutoVision AI 4.0: implementation report

This report lists what is built, what is honestly unavailable, and what is not built.
No prediction, metric or citation was invented. Where data, a model or a key is missing, the page says so.

## Shipped in earlier merges

| Area | Status | Where |
| --- | --- | --- |
| Calibrated confidence and reliability bands | Built (PR 6) | `ml/evaluation/calibrate.py`, Studio |
| Smart model router | Built (PR 6) | `backend/app/services/router.py` |
| Browser-side history (IndexedDB) | Built (PR 6) | `frontend/lib/localHistory.ts` |
| Unknown-component gate | Built (PR 7) | `backend/app/services/unknown.py`, `ml/evaluation/ood.py` |
| Multi-view consensus | Built (PR 8) | `backend/app/services/consensus.py`, `/consensus` |
| Light theme and Precision Intelligence palette | Built | `frontend/app/globals.css`, header toggle |
| Scan Director capture guidance | Built | `frontend/lib/scanDirector.ts`, camera dialog |

## Built in this round (committed locally, see git history)

| Area | Status | Notes |
| --- | --- | --- |
| Digital twin | Built, no 3D model | `/digital-twin` summarises saved analyses. No 3D vehicle model exists in the project, so none is drawn. |
| Component DNA and fingerprint | Built, as a view | Expanding a component on the twin page shows its confidence strip and dated analyses. |
| Simulation lab | Built | `/simulation` re-measures adjusted sample pixels. No model runs there. |
| Cinematic home | Partly built | Scroll reveals via GSAP tweens and IntersectionObserver. The existing 3D hero is unchanged. ScrollTrigger was tried and dropped because it left content hidden. |
| Explainability notes | Built | Studio results list the top-two gap, calibration, reliability band and heatmap presence. Each note says what it does not show. |
| Copilot | Unavailable | `/copilot` states that no language model or key is configured. It answers nothing. Enabling it needs an API key, which may be paid, so it needs approval. |
| Accessibility structure | Checked | Tests check one h1, the skip link, and labelled sliders on the new pages. A full axe scan is not run, because axe-core is not a declared dependency. |

## Already present, not rebuilt

- Part passports: `components/studio/PartPassport.tsx`, `lib/passportCard.ts`.
- Routing and Arena-style comparison: the router (PR 6) and "Run on all models" in Studio.
- Command palette with Ctrl/Cmd+K and skip link: `components/layout/CommandPalette.tsx`, `app/layout.tsx`.

## Not built

- Counterfactual lab, neural network introspection, and a separate explainability suite beyond the notes above.
- Workshop, research lab 4.0, active learning, WebXR, performance modes, guided research demo.
- Privacy controls beyond the existing browser-only history.
- Any retraining on uploaded images. The spec forbids it without explicit consent, and none is given.

## Blocked on approval or data

- Copilot with retrieval: needs an LLM key (possibly paid).
- Active learning: needs consented user data and a review process.
- Condition screening and mechanical diagnosis: need validated datasets and models. They are not offered.

## Tests

- Frontend unit tests: 19 passing (vitest).
- Browser tests for the new pages: digital twin, simulation lab, copilot, home reveal and accessibility structure pass against a local build.
- Backend: unchanged in this round.
