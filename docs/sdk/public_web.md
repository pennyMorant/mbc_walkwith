# Public Web SDK

## Owner

`apps/public_web/src/core/api/client.ts` owns Public Web transport. Vue components receive typed props and never call raw HTTP.

## Landing Read Contract

```text
GET /v1/public/landing?locale=en|es|zh-Hans|zh-Hant
-> publicLandingResponseSchema
```

The response includes identity, church timezone, hero, mission, service information, recurring schedule, public people profiles, upcoming events, visitor entrances, App links, contact links, and footer actions.

Church facts come from the church profile settings, never from a landing
setting ([API](../api.md#11-current-api-scope)): the address is the
last of `service.facts` (`id: "church-address"`) and `contact.address`; the map
link is `service.actions` and the first of `contact.links`; phone and email
links follow it in `contact.links`, before the stored social links. Public Web
renders these as returned and does not build `tel:`, `mailto:` or map links
itself.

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
