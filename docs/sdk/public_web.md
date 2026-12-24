# Public Web SDK

## Owner

`apps/public_web/src/core/api/client.ts` owns Public Web transport. Vue components receive typed props and never call raw HTTP.

## Landing Read Contract

```text
GET /v1/public/landing?locale=en|es|zh-Hans|zh-Hant
-> publicLandingResponseSchema
```

The response includes identity, church timezone, hero, mission, service information, recurring schedule, public people profiles, upcoming events, next steps, App links, contact links, and footer actions.

Church facts come from the church profile settings, never from a landing
setting ([API](../api.md#11-current-api-scope)), and each has one field:
`service.facts` holds only the service times, the map link is
`service.actions`, the address is `contact.address`, and the phone and email
open `contact.links`, before the stored social links. Public Web renders these
as returned and does not build `tel:`, `mailto:` or map links itself.

`planLanding` (`apps/public_web/src/core/landing_sections.ts`) is the one place
that decides what the page shows, from the response alone:

- A section with nothing to show is left out: schedule, events, gallery and
  people without items, mission without pillars, next steps without a button.
- A page-section button (`kind: "anchor"`) whose section is left out is
  dropped, and each destination keeps one button, in page order (hero, next
  steps, App, footer).
- The first screen gets the service times, the address, the map link and the
  phone and email links; the footer keeps the other contact links and the
  address.
- The hero kicker is shown only when it differs from the title.

Repeated landing resources carry a shared non-negative `sort` field. The
backend returns larger values first and preserves authored order for ties.
Public Web renders the returned order and must not own a second sorting rule.
Event priority is projected from the canonical Life post `sort` value.

Rules:

- Schedule and people use locale-specific section copy and fall back to source-locale items when the requested item list is empty.
- Event dates are formatted in the backend-provided church timezone.
- Events are read-only projections of canonical published Life posts.
- Components do not infer visibility, publication state, date eligibility, or translation fallback.
- API failure produces an explicit page error; there is no client-owned content fallback.
- Landing 活动按 `sort` 高值优先，相同值按 `startsAt` 升序和稳定 ID 排序；Public Web 不在客户端重新排序。
