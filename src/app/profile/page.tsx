import Profile from "@/components/profile";

export const metadata = { title: "Profile" };

export default function Page() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:p-8">
      <Profile />
    </main>
  );
}
