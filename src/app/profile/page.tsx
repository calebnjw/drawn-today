import { profilePage } from "@/journal";
import Sketchbook from "@/components/sketchbook";
import Profile from "@/components/profile";

export const metadata = { title: "Profile" };

export default async function Page({ searchParams }: PageProps<"/profile">) {
  const { page } = await searchParams;
  return (
    <Sketchbook view={{ page: profilePage(page) }}>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:p-8">
        <Profile />
      </main>
    </Sketchbook>
  );
}
