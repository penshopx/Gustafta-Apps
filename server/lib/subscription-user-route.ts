type UserSubscriptionRouteDeps = {
  authenticate: any;
  getAuthenticatedUserId: (req: any) => string;
  getDbRole: (req: any, userId: string) => Promise<string>;
  getActiveSubscription: (userId: string) => Promise<unknown>;
};

/**
 * Register the user-scoped subscription read endpoint.
 *
 * The requested user ID is never treated as proof of identity. Only the
 * authenticated session owner or an admin may read the matching record.
 */
export function registerSubscriptionUserRoute(app: any, deps: UserSubscriptionRouteDeps): void {
  app.get("/api/subscriptions/user/:userId", deps.authenticate, async (req: any, res: any) => {
    try {
      const sessionUserId = deps.getAuthenticatedUserId(req);
      if (!sessionUserId) {
        return res.status(401).json({ error: "Unauthorized" });
      }

      const targetUserId = String(req.params.userId || "");
      if (!targetUserId) {
        return res.status(400).json({ error: "Invalid user ID" });
      }

      if (sessionUserId !== targetUserId) {
        const role = await deps.getDbRole(req, sessionUserId);
        if (role !== "admin" && role !== "superadmin") {
          return res.status(403).json({ error: "Forbidden" });
        }
      }

      const subscription = await deps.getActiveSubscription(targetUserId);
      return res.json(subscription ?? null);
    } catch {
      return res.status(500).json({ error: "Failed to fetch subscription" });
    }
  });
}
