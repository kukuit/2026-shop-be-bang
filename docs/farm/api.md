# Farm MVP API contract (v3)

All responses are private/no-store. Existing session cookie authentication and same-origin mutation checks apply. Admins can access all farms; owners can access only their farms. Initial creation requires admin, `FARM_OWNER_IDS`, or ownership of an existing farm. JSON validation is strict; ownerId/farmId cannot be supplied in writes.

A separate four-digit viewing code grants read-only access to all gardens, records, summaries and attached images. It never creates an account or an editable session. An active viewing cookie takes precedence over account authentication: every data mutation returns 403 READ_ONLY even if the same browser also has an admin session. The viewer must exit this mode before using account permissions. GETs never bootstrap gardens.

| Method | Access path | Behavior |
| --- | --- | --- |
| GET | /api/farm/access | `{access: null \| {mode: 'edit' \| 'view', userId, displayName}}`; resolve account permissions or viewer session before showing the gate; no writes |
| POST | /api/farm/access | Strict JSON `{code: 'dddd'}`; valid code issues an opaque HttpOnly, SameSite=Lax cookie scoped to `/api/farm`, Secure in production, 12-hour expiry; returns view access. Wrong code 401 INVALID_VIEW_CODE, malformed code 400, disabled/unconfigured 503 VIEW_ACCESS_DISABLED, limit 429 VIEW_RATE_LIMITED with Retry-After |
| DELETE | /api/farm/access | Revoke viewing session and clear its cookie; does not log out the main account |
| PATCH | /api/farm/access | Strict JSON `{code: 'dddd'}`; an editable account permitted to create gardens can replace the shared viewing code. Rotates the version to revoke every previous viewing session. Viewer sessions return 403 READ_ONLY; unassigned accounts return 403; unauthenticated requests return 401 |

The code is bcrypt-hashed in `shopbebangcom/farm/settings/viewerAccess`, never returned to clients. Viewer tokens are random 256-bit values; only their SHA-256 hashes are stored in `viewerSessions`. Changing the code version or disabling access revokes all previous viewing sessions. Code attempts are atomically limited to five per IP per 15 minutes in `viewerRateLimits`, including concurrent attempts; success clears that IP's counter. Access POST/DELETE require same-origin mutation checks. Session/limit data have expiry timestamps for cleanup.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | /api/farm | Permitted farms with material total and incomplete care count |
| POST | /api/farm | Create farm: id, name, slug, description, isActive, imageIds |
| POST | /api/farm/drafts | Reserve a farm ID for cover uploads before creation |
| POST | /api/farm/bootstrap | Idempotently create missing default EMPTY gardens |
| GET | /api/farm/{id} | Farm detail |
| PATCH | /api/farm/{id} | Full editable farm fields and version; archive using isActive=false |
| GET | /api/farm/{id}/materials | Items + filtered summary; status/from/to filters |
| POST | /api/farm/{id}/materials | id, purchaseDate, content, amount, paymentStatus, paidAmount, supplier, note, imageIds |
| PATCH | /api/farm/{id}/materials/{recordId} | Full editable fields with matching id and version |
| DELETE | /api/farm/{id}/materials/{recordId} | JSON {version}; atomic removal and image cleanup queue |
| GET | /api/farm/{id}/care | Items ordered by scheduledDate descending regardless of status; status (including OVERDUE) filter; summary.totalCost sums care costs in the current filter |
| POST | /api/farm/{id}/care | id, scheduledDate, content, optional cost (integer VNĐ, 0–1,000,000,000,000; omitted = 0), status, completedDate, note, imageIds |
| PATCH | /api/farm/{id}/care/{recordId} | Full editable fields with matching id and version; omitted cost preserves existing cost, explicit 0 clears it |
| PATCH | /api/farm/{id}/care/{recordId}/status | version, status, optional completedDate, confirmReopen |
| DELETE | /api/farm/{id}/care/{recordId} | JSON {version} |
| POST | /api/farm/{id}/images | Multipart file, kind (cover/materials/care), recordId; one image at a time |
| GET | /api/farm/{id}/images/{imageId} | Authorized image proxy; optional size=thumb |
| DELETE | /api/farm/{id}/images/{imageId} | Only unattached uploads; attached images removed through record save |

Creation uses stable IDs to prevent duplicate retries. PATCH/DELETE require current version; stale edits return 409. Material PAID/UNPAID/UNKNOWN normalize paidAmount to amount/0/null. PARTIAL requires 0 < paidAmount < amount. UNKNOWN never contributes to confirmed debt. Completing care fills today's date in Asia/Ho_Chi_Minh; reopening requires confirmReopen=true and clears completion date. No inventory side effects.

Errors: {code,message,details?}; 400 validation, 401 expired/missing session, 403 permission, 404 absent/inaccessible farm or record, 409 duplicate slug/stale version/reopen confirmation/image attached, 413 upload size, 415 invalid image, 502 image provider failure, 503 missing configuration. Unsupported routes return 404.
