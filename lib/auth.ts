import { NextRequest } from "next/server";
import { getAdminAuth } from "./firebase-admin";

export interface VerifiedOwner {
  uid: string;
  email: string;
}

export async function verifyOwnerRequest(req: NextRequest): Promise<VerifiedOwner> {
  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (!token) {
    throw new Error("UNAUTHORIZED: Missing Bearer token");
  }

  const decoded = await getAdminAuth().verifyIdToken(token);
  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const userEmail = decoded.email?.trim().toLowerCase();

  if (!ownerEmail) {
    throw new Error("SERVER_CONFIG: OWNER_EMAIL is not configured");
  }

  if (!userEmail || !decoded.email_verified || userEmail !== ownerEmail) {
    throw new Error("FORBIDDEN: Account is not the configured owner");
  }

  return {
    uid: decoded.uid,
    email: userEmail,
  };
}
