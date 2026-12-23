---
name: api-design
description: Design RESTful APIs and write them as OpenAPI. Use when implementing a Story requires adding or changing an API.
user-invocable: false
---

# API design

First read `${CLAUDE_PLUGIN_ROOT}/docs/conventions.md`, as well as `scrum/tech/api/openapi.yaml` (the existing API), `scrum/product/nfr.md` (authentication, authorization, performance), the Story being implemented and its Gherkin, and the corresponding mockup (what data the pages need).

Design only what this Story needs, and keep the same style as the existing API.

## RESTful rules

### Resources and URLs
- A URL identifies a resource: nouns, plural, lowercase, hyphenated: `/exam-sessions`. Do not put verbs in URLs (neither `/getExams` nor `/exams/create` is acceptable).
- Nesting expresses ownership, at most two levels: `/exams/{examId}/questions`. For anything deeper, use query parameters or a top-level resource.
- Operations that are not CRUD: first see whether they can be treated as a state change of a resource or as a sub-resource ("submit the exam" → `POST /exam-sessions/{id}/submission`). Only when that really does not work, use `POST /resources/{id}/actions/<verb>` and state the reason in the design.
- Version the API: `/v1/...`. Do not make breaking changes within a version that has already been published.

### HTTP methods
| Method | Use | Idempotent | On success |
| --- | --- | --- | --- |
| GET | Retrieve; must have no side effects | Yes | 200 |
| POST | Create, or a non-idempotent operation | No | 201 + `Location` (create); 202 (accepted for asynchronous processing) |
| PUT | Replace the whole resource | Yes | 200 or 204 |
| PATCH | Partial update | No | 200 |
| DELETE | Delete | Yes | 204 |

- POSTs where a retry could cause duplicates (e.g. submitting answers, payments): support the `Idempotency-Key` header, or use a business-level unique key to prevent duplicates.

### Status codes
Use accurate status codes; do not return 200 or 500 for every error:

`400` malformed request / `401` not authenticated / `403` not authorized / `404` resource does not exist (also used when you do not want the caller to know the resource exists) / `409` conflicts with the current state (duplicate, optimistic lock failure, state does not allow it) / `422` well-formed but fails content validation / `429` rate limit exceeded / `500` server error / `503` temporarily unavailable

### Error format
One format for the whole project; RFC 9457 (Problem Details) is recommended:

```json
{
  "type": "https://example.com/problems/exam-already-submitted",
  "title": "Exam already submitted",
  "status": 409,
  "detail": "This exam was submitted at 10:30; answers can no longer be changed",
  "errors": [{ "field": "answers[2].choice", "message": "Not a valid choice" }]
}
```

- Error messages must tell the caller what to do; **do not leak internal information** (stack traces, SQL, internal host names).
- Use a machine-readable `type` or error code; the frontend must not decide by parsing text.

### Requests and responses
- JSON; one field naming convention for the whole project (camelCase or snake_case; follow what already exists).
- Times in ISO 8601 with a time zone (`2026-01-15T10:30:00Z`); no floating-point numbers for money; IDs as strings.
- Lists must be paginated (cursor pagination for data that grows; page-number pagination where jumping to a page is needed), with an upper limit on page size. Filter and sort with query parameters (`?status=active&sort=-createdAt`).
- Return only the fields the caller needs and is authorized to see. Do not expose database tables as they are; internal fields and other people's personal information must not appear in responses.
- Validate all input (type, length, range, format) and state it in the OpenAPI schema.

### Authentication and authorization
- For every endpoint, state: whether authentication is required, which roles may call it, and **whose data it can access** (e.g. an examinee can only see their own exams). Object-level authorization checks are the easiest thing to miss; make them explicit in the design.
- State rate limits where needed.

### Other
- Updates that need concurrency control: use `ETag` / `If-Match` or a version number, and return 409 or 412 on conflict.
- Long-running processing: return 202 and a resource whose progress can be queried; do not keep the request waiting.
- Consider caching (`Cache-Control`, `ETag`).

## Deliverable

Update `scrum/tech/api/openapi.yaml` (OpenAPI 3.1).

- Every operation has: `operationId`, `summary`, `tags` (grouped by resource), parameters, request body, **all possible responses** (including each kind of error), and `security`.
- Define schemas in `components/schemas` and reuse them; fields have a `description`, a type, constraints (`minLength`, `maximum`, `enum`, `format`), and `required`.
- Give both requests and responses an `example`, using realistic data.
- In `description`, write the corresponding Story ID and the authorization rules.
- After writing, confirm the YAML is valid OpenAPI (use the project's validation tool if it has one).

When creating the file for the first time, start by fixing the project-wide common rules at the top of the file: the authentication method, the error format, the pagination method, and the naming rules.

## Approval

Request approval (type `api-design`; the artifact is `openapi.yaml`; include `--story`). In the summary, list the added and changed endpoints; call out breaking changes specifically.

After approval, OpenAPI is the source of truth during implementation (where possible, use it to generate types or to do contract testing). If the design turns out to need adjusting during implementation, update OpenAPI first and then change the code, keeping them consistent (an item of the Definition of Done).
