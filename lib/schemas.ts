import { z } from "zod";

export const YouTubePrivacySchema = z.enum(["public", "unlisted", "private"]);

export const CreateJobSchema = z
  .object({
    caption: z.string().max(2200, "Caption must be 2,200 characters or fewer"),
    title: z.string().max(100, "YouTube title must be 100 characters or fewer").optional().default(""),
    privacy: YouTubePrivacySchema.default("private"),
    storagePath: z.string().min(1, "Missing storagePath"),
    fileSizeBytes: z.number().int().positive(),
    mimeType: z.string().regex(/^video\//, "File must be a video"),
    platforms: z.object({
      youtube: z.boolean(),
      instagram: z.boolean(),
      facebook: z.boolean(),
    }),
  })
  .refine(
    (data) => data.platforms.youtube || data.platforms.instagram || data.platforms.facebook,
    { message: "Select at least one platform to publish to", path: ["platforms"] }
  );

export const RetryPlatformSchema = z.object({
  platform: z.enum(["youtube", "instagram", "facebook"]),
});

export type CreateJobInput = z.infer<typeof CreateJobSchema>;
