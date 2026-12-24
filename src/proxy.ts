import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

// Guest-only demo. The access layer always returns null for account identity.
export default process.env.NODE_ENV === "development" && process.env.LMS_GUEST_DEMO === "1"
  ? function proxy() { return NextResponse.next(); }
  : clerkMiddleware();

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"],
};
