# Frontend API calls

- Call backend APIs from React pages and components through `useCallApi().execute(...)`, not by awaiting a service directly. Keep HTTP details in `src/service/` and `src/libs/api.ts`; a paginated or batched loader may run inside one `execute` call.
- For requests started in an effect, pass the same `AbortSignal` to `execute` and the service, and abort on cleanup. Treat a resolved `{ failed: true }` as an error, not as API data.
