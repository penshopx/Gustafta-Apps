/**
 * The isolated HTTP runner uses the production route registrar without loading
 * the normal application bootstrap. Its shell harness verifies a fresh local
 * PostgreSQL cluster and its disposable marker before starting this process.
 */
export function isIsolatedHttpTestRuntime(): boolean {
  return process.env.NODE_ENV === "test" &&
    process.env.ISOLATED_HTTP_TEST === "1";
}
