import { NewsletterAction } from "@/components/experience/public-communication";
export const metadata = {
  title: "Unsubscribe from the newsletter",
  robots: { index: false, follow: false },
};
export default function Page() {
  return <NewsletterAction unsubscribe />;
}
