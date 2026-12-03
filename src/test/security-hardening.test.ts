import { afterEach, describe, expect, it } from "vitest";

import {
  assertAdminToken,
  checkAdminCredentials,
  issueAdminToken,
  timingSafeEqual,
} from "@/lib/admin.server";

const originalEnv = {
  ADMIN_PANEL_KEY: process.env.ADMIN_PANEL_KEY,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  ADMIN_PIN: process.env.ADMIN_PIN,
  ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
};

afterEach(() => {
  for (const [name, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe("admin security controls", () => {
  it("compares strings without accepting different lengths", () => {
    expect(timingSafeEqual("same", "same")).toBe(true);
    expect(timingSafeEqual("same", "different")).toBe(false);
    expect(timingSafeEqual("same", "sam")).toBe(false);
  });

  it("issues and validates a signed token", async () => {
    process.env.ADMIN_SESSION_SECRET = "test-session-secret";
    const token = await issueAdminToken();
    await expect(assertAdminToken(token)).resolves.toBeUndefined();
    await expect(assertAdminToken(`${token}x`)).rejects.toThrow("inválida");
  });

  it("blocks repeated invalid credential attempts for the same source", async () => {
    process.env.ADMIN_PANEL_KEY = "panel-key";
    process.env.ADMIN_PASSWORD = "admin-password";
    process.env.ADMIN_PIN = "123456";

    const invalid = { key: "wrong", password: "wrong", pin: "wrong" };
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(checkAdminCredentials(invalid, "test-source")).resolves.toBe(false);
    }
    await expect(
      checkAdminCredentials(
        { key: "panel-key", password: "admin-password", pin: "123456" },
        "test-source",
      ),
    ).resolves.toBe(false);

    await expect(
      checkAdminCredentials(
        { key: "panel-key", password: "admin-password", pin: "123456" },
        "other-source",
      ),
    ).resolves.toBe(true);
  });
});
