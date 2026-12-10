import { describe, expect, it, vi } from "vitest";
import { api, evidenceUrl } from "@/lib/api";

describe("API error handling", () => {
  it("surfaces the backend error message and request id", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: {
              code: "validation_error",
              message: "target_url host is not allowlisted",
              request_id: "req-123",
            },
          }),
          { status: 422, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    await expect(api.listProjects()).rejects.toMatchObject({
      status: 422,
      message: "target_url host is not allowlisted",
      requestId: "req-123",
    });
  });
});

describe("production URL contracts", () => {
  it("keeps relative evidence links on the same origin", () => {
    expect(evidenceUrl("runs/1/shot.png")).toBe("/evidence/runs/1/shot.png");
    expect(evidenceUrl("/evidence/runs/1/shot.png")).toBe("/evidence/runs/1/shot.png");
    expect(evidenceUrl("https://example.test/shot.png")).toBe("https://example.test/shot.png");
  });
});
