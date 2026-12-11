"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { emptyForm, HabitForm } from "@/components/habit-form";
import { createHabit } from "@/lib/api";

export default function NewHabitPage() {
  const router = useRouter();
  return (
    <div className="mx-auto max-w-xl">
      <Link href="/today" className="text-sm text-neutral-500 hover:underline">← Back</Link>
      <h1 className="mb-5 mt-2 text-2xl font-bold">New habit</h1>
      <div className="card p-5">
        <HabitForm
          initial={emptyForm()}
          showTemplates
          submitLabel="Create habit 🔥"
          onSubmit={async (input) => {
            const h = await createHabit(input);
            router.push(`/habits/${h.id}`);
          }}
        />
      </div>
    </div>
  );
}
