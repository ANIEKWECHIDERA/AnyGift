# Task 5.3 - screenshots and local observations

These 50 screenshots use fictional accounts and genuine local application/database results. Each normal state has mobile390px and desktop1440px versions in light/dark tokens; the short decorative wheel has mobile-light and desktop-dark captures. Automated checks also cover280/320/768/1024 widths. Theme attributes are controlled for photography, including inside the native dialog; business data is never replaced. Existing appearance persistence/system regressions are retained separately.

The **in-progress-real-commit-response-held** screenshots hold delivery of an actual successful upstream request. **lost-response-recovery** drops that delivery after the real database COMMIT, then recovers the same request. These are controlled delivery failures, not fabricated successful draws or a production debug endpoint. Version-conflict screenshots use an actual competing saved change. Recipient screenshots are explicitly authorised personal reveals only; no full mapping, private draw/assignment IDs, contacts, credentials or live OTPs are captured.

[Completion/security/test report](../../docs/TASK_5_3_REPORT.md) ? [Actual local timings](draw-timings.json)

| State | Light mobile | Light desktop | Dark mobile | Dark desktop |
|---|---|---|---|---|
| Readiness blockers | [View](readiness-blockers-light-390.png) | [View](readiness-blockers-light-1440.png) | [View](readiness-blockers-dark-390.png) | [View](readiness-blockers-dark-1440.png) |
| Ready to initiate | [View](ready-to-initiate-light-390.png) | [View](ready-to-initiate-light-1440.png) | [View](ready-to-initiate-dark-390.png) | [View](ready-to-initiate-dark-1440.png) |
| Native confirmation | [View](confirmation-light-390.png) | [View](confirmation-light-1440.png) | [View](confirmation-dark-390.png) | [View](confirmation-dark-1440.png) |
| In progress (real COMMIT, delivery held) | [View](in-progress-real-commit-response-held-light-390.png) | [View](in-progress-real-commit-response-held-light-1440.png) | [View](in-progress-real-commit-response-held-dark-390.png) | [View](in-progress-real-commit-response-held-dark-1440.png) |
| Draw completed | [View](draw-completed-light-390.png) | [View](draw-completed-light-1440.png) | [View](draw-completed-dark-390.png) | [View](draw-completed-dark-1440.png) |
| Actual version conflict | [View](version-conflict-light-390.png) | [View](version-conflict-light-1440.png) | [View](version-conflict-dark-390.png) | [View](version-conflict-dark-1440.png) |
| Lost-response recovery | [View](lost-response-recovery-light-390.png) | [View](lost-response-recovery-light-1440.png) | [View](lost-response-recovery-dark-390.png) | [View](lost-response-recovery-dark-1440.png) |
| Post-draw participant Home | [View](participant-home-light-390.png) | [View](participant-home-light-1440.png) | [View](participant-home-dark-390.png) | [View](participant-home-dark-1440.png) |
| Recipient ready, still confidential | [View](recipient-ready-light-390.png) | [View](recipient-ready-light-1440.png) | [View](recipient-ready-dark-390.png) | [View](recipient-ready-dark-1440.png) |
| Explicitly revealed recipient | [View](recipient-revealed-light-390.png) | [View](recipient-revealed-light-1440.png) | [View](recipient-revealed-dark-390.png) | [View](recipient-revealed-dark-1440.png) |
| Reduced-motion immediate result | [View](reduced-motion-result-light-390.png) | [View](reduced-motion-result-light-1440.png) | [View](reduced-motion-result-dark-390.png) | [View](reduced-motion-result-dark-1440.png) |
| Stable result after reload | [View](revealed-after-reload-light-390.png) | [View](revealed-after-reload-light-1440.png) | [View](revealed-after-reload-dark-390.png) | [View](revealed-after-reload-dark-1440.png) |

[Decorative wheel - mobile light](decorative-wheel-light-390.png) and [desktop dark](decorative-wheel-dark-1440.png). The wheel contains neutral gifts, no participant names; it does not select a recipient.

Timing JSON contains single real observations per size/organiser mode, including HTTP/PostgreSQL work. It does not separate lock acquisition, insertion and deferred-check time, and is not a production latency guarantee.
