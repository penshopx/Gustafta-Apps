import { manageTestDatabase } from "./integration-test-database";

async function main() {
  const action = process.argv[2];
  const url = process.env.TEST_DATABASE_URL;
  if ((action !== "setup" && action !== "teardown") || !url) {
    throw new Error("Isolated test DB requires setup|teardown and TEST_DATABASE_URL");
  }
  await manageTestDatabase(action, url);
  console.log(`Isolated runtime database ${action} complete.`);
}

main().catch(() => {
  console.error("Isolated runtime database lifecycle failed; no connection details were logged.");
  process.exitCode = 1;
});
