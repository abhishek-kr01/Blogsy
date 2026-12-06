import type { Metadata } from "next";
import { ReaderIdentity } from "@/components/experience/reader-identity";

export const metadata: Metadata = {
  title: "Reset your password",
  robots: { index: false, follow: false },
};

export default function IdentityPage() {
  return <ReaderIdentity mode="reset-password" />;
}
