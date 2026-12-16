import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "../lib/crypto";
import { CreateJobSchema } from "../lib/schemas";
import type { PlatformJobState } from "../lib/types";
import { buildYouTubeTitle } from "../lib/youtube-title";
import { computeOverallStage } from "../worker/job-state";

function makeState(enabled: boolean, status: PlatformJobState["status"]): PlatformJobState {
  return {
    enabled,
    status,
    percent: null,
    message: "",
    error: null,
    canRetry: false,
    postUrl: null,
    attempts: 1,
  };
}

describe("CreateJobSchema", () => {
  it("accepts valid multi-platform video job", () => {
    const res = CreateJobSchema.safeParse({
      caption: "Hello world",
      title: "My video",
      privacy: "unlisted",
      storagePath: "uploads/uid123/video.mp4",
      fileSizeBytes: 1024,
      mimeType: "video/mp4",
      platforms: { youtube: true, instagram: true, facebook: false },
    });
    expect(res.success).toBe(true);
  });

  it("rejects when no platform is selected", () => {
    const res = CreateJobSchema.safeParse({
      caption: "Hello",
      storagePath: "uploads/uid123/video.mp4",
      fileSizeBytes: 1024,
      mimeType: "video/mp4",
      platforms: { youtube: false, instagram: false, facebook: false },
    });
    expect(res.success).toBe(false);
  });

  it("rejects non-video mime types", () => {
    const res = CreateJobSchema.safeParse({
      caption: "Hello",
      storagePath: "uploads/uid123/pic.png",
      fileSizeBytes: 1024,
      mimeType: "image/png",
      platforms: { youtube: true, instagram: false, facebook: false },
    });
    expect(res.success).toBe(false);
  });
});

describe("crypto helpers", () => {
  it("encrypts and decrypts secrets symmetrically", () => {
    process.env.TOKEN_ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const plaintext = "ya29.a0AfH6SMBx_secret_token_value";
    const encrypted = encryptSecret(plaintext);
    expect(encrypted).not.toBe(plaintext);
    expect(decryptSecret(encrypted)).toBe(plaintext);
  });
});

describe("computeOverallStage", () => {
  it("returns done when all enabled platforms are published", () => {
    expect(
      computeOverallStage({
        youtube: makeState(true, "published"),
        instagram: makeState(true, "published"),
        facebook: makeState(false, "pending"),
      })
    ).toBe("done");
  });

  it("returns partial when some succeed and some fail", () => {
    expect(
      computeOverallStage({
        youtube: makeState(true, "published"),
        instagram: makeState(true, "failed"),
        facebook: makeState(true, "published"),
      })
    ).toBe("partial");
  });

  it("returns failed when all enabled platforms fail", () => {
    expect(
      computeOverallStage({
        youtube: makeState(true, "failed"),
        instagram: makeState(false, "pending"),
        facebook: makeState(true, "failed"),
      })
    ).toBe("failed");
  });

  it("returns publishing while any enabled platform is active", () => {
    expect(
      computeOverallStage({
        youtube: makeState(true, "published"),
        instagram: makeState(true, "processing"),
        facebook: makeState(true, "pending"),
      })
    ).toBe("publishing");
  });
});

describe("buildYouTubeTitle", () => {
  it("crops long caption to <= 100 chars while keeping complete hashtags", () => {
    const caption =
      "Today we visited the most amazing waterfall in the mountains with the whole crew and had a blast #travel #waterfall #nature";
    const title = buildYouTubeTitle(caption);
    expect(title.length).toBeLessThanOrEqual(100);
    expect(title).toContain("#travel");
    expect(title).toContain("#waterfall");
    expect(title).toContain("#nature");
  });

  it("never cuts a hashtag in half when cropping", () => {
    const caption =
      "Amazing quick morning workout routine for beginners at home every single day #fitness #workout #motivation #health #gym";
    const title = buildYouTubeTitle(caption);
    expect(title.length).toBeLessThanOrEqual(100);
    const tags = title.split(" ").filter((t) => t.startsWith("#"));
    for (const t of tags) {
      expect(["#fitness", "#workout", "#motivation", "#health", "#gym"]).toContain(t);
    }
  });
});
