# M6 advanced publishing and AI

M6 is complete on `dev` from approved baseline `a3192d909c53b9f7190b0a76771107f839ae9046`. [Reviewed implementation](https://github.com/abhishek-kr01/Blogsy/commit/a14bb2147384f0a35e1f9abad565c161b312c0aa)

## Implementation

- **Scheduled publishing.** Studio saves an immutable revision and an explicit timezone with its UTC execution time. The form rejects nonexistent local times and asks the owner to choose when daylight saving creates two occurrences. Rescheduling and cancellation invalidate older generations. Publish now queues the exact selected revision. The existing MongoDB job processor fences the lease and rechecks generation, revision and private media before it swaps the live pointer. Bounded retries and terminal failures appear in Studio. The prior live version remains available until a new version commits.
- **Revisions and lifecycle.** Studio lists retained revisions and opens private previews. Restoration preserves the outgoing draft and changes only the working copy. The newest 50 ordinary revisions are retained alongside protected revisions. Archive and Trash withdraw public visibility and clear schedules. Restoration returns a private draft. After 30 days the worker can purge Trash in batches. Early permanent deletion requires confirmation and fresh Studio password and MFA proof. Cleanup retires public slugs, removes article dependencies and releases media references through the existing private R2 orphan process.
- **Ideas.** The private workspace supports notes, status and optional priority. Idea-to-draft and accepted article-request conversion are transactional and idempotent. A converted reader request links back to the original private suggestion. Reader text stays in the suggestion when Blogsy creates an idea or draft.
- **Gemini.** The server uses the approved `@google/genai` SDK. The editor, Ideas and newsletter draft workflows preview validated plain-text results. They require explicit insertion or replacement. The editor checks the draft version and selection before applying an answer. The dispatch and publication flows remain separate from the assistant. Requests require Studio MFA, reserve one concurrent slot and a daily allowance in MongoDB, and time out. Prompts and generated text are absent from the usage records.

## Design references

The implementation uses the existing Studio shell, form controls, dialogs and private reader-style preview. Representative screen metadata was retrieved from Stitch for Schedule Form `node_5621434530236249199`, Populated Revision History `node_13665218353380303422`, Permanent Delete Confirmation `node_14607948945321402057`, Ideas Empty `node_11697274198798804852` and AI Task Picker `node_11583449228178927074`. These screens were used with the approved component and state guidance. [Batch G canonical design index](../design/BATCH_G_DESIGN_INDEX.md)

## Live Gemini verification still open

- Set a scoped `GEMINI_API_KEY` and supported `GEMINI_MODEL` in an isolated environment. The defaults reserve 25 requests per UTC day and allow 25 seconds per request. Exercise one restricted real request for structured output and plain text, then check provider quota errors, timeouts and billing before release. Use synthetic editorial input. [Google Gemini SDK guidance](https://ai.google.dev/gemini-api/docs/get-started?lang=node)
- Local provider fixtures verify the application workflow. Actual Gemini model output and latency, live private R2 behavior, manual assistive-technology checks and physical-device checks still require release verification.

## Local verification

- 57 unit tests and 60 MongoDB replica-set integration tests passed. The checks cover DST gaps and repeated hours, concurrent scheduling, stale cancellation, safe retry and lease exhaustion, immutable scheduled revisions, revision restore, Trash retention and guarded cleanup of shared media references, concurrent idea conversion, Studio MFA, and AI input, output and quota limits.
- All 34 Chromium regression tests passed. The extended Studio workflow covers 390 px scheduling and cancellation, light and dark automated accessibility scans, explicit AI insertion and keyboard focus return, private revision preview, idea conversion, and archive and restore. The browser uses a fixture for the AI response.
- The final serial typecheck, production build, ESLint, formatting and server test run passed. The serial run passed the existing startup test that timed out when other verification processes were running concurrently.

## Focused review

The review checked publication leases, schedule generations and retry limits, revision restoration while a version is live, Trash retention and shared-media cleanup, concurrent conversions, and Studio MFA and quotas for Gemini. The assistant uses editorial text supplied for the request. Reader suggestion data stays in the private feedback workflow, and generated text reaches a draft through an explicit editor action. The review reused the 151-test local evidence. Hosted Foundation CI passed all gates on the reviewed implementation and confirmed the same test counts. [Hosted Foundation CI](https://github.com/abhishek-kr01/Blogsy/actions/runs/47566924239)
