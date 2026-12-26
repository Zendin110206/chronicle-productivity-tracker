import { describe, expect, it } from "vitest";
import { toApiError } from "./api";

const violation = (name: string) => ({
  code: "23514",
  message: `new row for relation "sessions" violates check constraint "${name}"`,
});

describe("answers of the database", () => {
  it("only gives up on a change when the answer is about the change", () => {
    expect(toApiError(violation("sessions_order"), 400).kind).toBe("refused");
    expect(toApiError({ code: "23505", message: "duplicate" }, 409).kind).toBe("refused");
    for (const status of [0, 401, 404, 408, 429, 500, 503, 522]) {
      expect(toApiError({ code: "", message: "no" }, status).kind, String(status)).toBe("offline");
    }
    // The login page of a hotel, or a proxy in between.
    expect(toApiError({ message: "<html>Welcome</html>" }, 403).kind).toBe("offline");
  });

  it("keeps a change that would end up in another account", () => {
    const error = { code: "42501", message: "This session belongs to another account." };
    expect(toApiError(error, 403).kind).toBe("offline");
  });

  it("knows when the owner has to do something", () => {
    expect(toApiError({ message: "Project paused" }, 540)).toMatchObject({
      kind: "unavailable",
      message: expect.stringContaining("asleep"),
    });
    expect(toApiError({ message: "" }, 402).kind).toBe("unavailable");
    expect(toApiError({ code: "25006", message: "read-only" }, 405).kind).toBe("unavailable");
    expect(toApiError({ code: "PGRST202", message: "" }, 404).message).toContain("not set up");
  });

  it("never shows the names of database rules", () => {
    for (const name of ["sessions_length", "sessions_kind", "sessions_order"]) {
      const { message } = toApiError(violation(name), 400);
      expect(message).not.toMatch(/violates|constraint|sessions_/);
    }
    expect(toApiError(violation("sessions_length"), 400).message).toContain("31 days");
  });
});
