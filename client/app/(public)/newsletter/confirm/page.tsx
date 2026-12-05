import { NewsletterAction } from "@/components/experience/public-communication";
export const metadata = {
  title: "Confirm newsletter subscription",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <NewsletterAction unsubscribe={false} />;
}
