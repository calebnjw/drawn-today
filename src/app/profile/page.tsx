import { profilePage } from "@/journal";
import Sketchbook from "@/components/sketchbook";
import Profile from "@/components/profile";

export const metadata = { title: "Profile" };

export default async function Page({ searchParams }: PageProps<"/profile">) {
  const { page } = await searchParams;
  return (
    <Sketchbook view={{ page: profilePage(page) }}>
      <main className="page gap-6">
        <Profile />
      </main>
    </Sketchbook>
  );
}
