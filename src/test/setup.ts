// Ignore the developer’s application database, including for unit tests.
if (process.env.LMS_TEST_DB && process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
} else {
  delete process.env.TEST_DATABASE_URL;
  process.env.DATABASE_URL = "postgresql://localhost:1/unreachable";
}
