export type PlatformName = "youtube" | "instagram" | "facebook";

export type PlatformStatus =
  | "pending"
  | "uploading"
  | "processing"
  | "published"
  | "failed";

export type JobStage =
  | "uploading"
  | "queued"
  | "publishing"
  | "done"
  | "partial"
  | "failed";

export type YouTubePrivacy = "public" | "unlisted" | "private";

export interface PlatformJobState {
  enabled: boolean;
  status: PlatformStatus;
  percent: number | null;
  message: string;
  error: string | null;
  canRetry: boolean;
  postUrl: string | null;
  attempts: number;
}

export interface JobDocument {
  id: string;
  ownerUid: string;
  createdAt: number;
  updatedAt: number;
  caption: string;
  title: string;
  privacy: YouTubePrivacy;
  storagePath: string;
  publicUrl: string | null;
  fileSizeBytes: number;
  mimeType: string;
  stage: JobStage;
  storage: {
    status: "uploading" | "uploaded" | "deleted";
    percent: number;
  };
  deleteAfterAt: number | null;
  youtube: PlatformJobState;
  instagram: PlatformJobState;
  facebook: PlatformJobState;
}

export interface JobMessage {
  id: string;
  createdAt: number;
  platform: "system" | PlatformName;
  level: "info" | "success" | "warning" | "error";
  text: string;
  postUrl?: string;
}
