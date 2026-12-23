import { defineConfig } from "@playwright/test";

const nextBin = require.resolve("next/dist/bin/next");

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: true,
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `"${process.execPath}" "./tests/browser/mock-api.mjs"`,
      url: "http://127.0.0.1:3101/health/live",
      reuseExistingServer: false,
    },
    {
      command: `"${process.execPath}" "${nextBin}" dev --hostname 127.0.0.1 --port 3100`,
      url: "http://127.0.0.1:3100",
      reuseExistingServer: false,
      env: {
        API_URL: "http://127.0.0.1:3101/api/v1",
        NEXT_PUBLIC_WHATSAPP_NUMBER: "5500000000000",
      },
    },
  ],
});
