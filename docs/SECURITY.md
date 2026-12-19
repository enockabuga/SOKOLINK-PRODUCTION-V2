# Security

- Role privileges are stored in `user_roles` and enforced through RLS/helper functions.
- Customers, vendors and riders do not receive privileges through frontend state.
- The Super Administrator role may only be provisioned through a controlled server-side process.
- Payment callbacks must verify provider signatures and amounts and be idempotent.
- Mock payment mode is isolated and must never write production payment records.
