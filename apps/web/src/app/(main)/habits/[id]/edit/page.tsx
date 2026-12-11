"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { HabitForm } from "@/components/habit-form";
import { updateHabit, useHabit } from "@/lib/api";

export default function EditHabitPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: habit, isLoading } = useHabit(id);

  if (isLoading) return <div className="card h-96 animate-pulse" />;
  if (!habit) return <p className="card">Habit not found. <Link className="text-orange-500" href="/today">Go back</Link></p>;

  return (
    <div className="mx-auto max-w-xl">
      <Link href={`/habits/${id}`} className="text-sm text-neutral-500 hover:underline">← Back</Link>
      <h1 className="mb-5 mt-2 text-2xl font-bold">Edit habit</h1>
      <div className="card p-5">
        <HabitForm
          initial={{
            name: habit.name, kind: habit.kind, emoji: habit.emoji, color: habit.color as never, why: habit.why ?? "",
            schedule: habit.schedule, target: habit.target, unit: habit.unit ?? "",
            costPerDay: habit.costPerDay != null ? String(habit.costPerDay) : "", reminderTime: habit.reminderTime ?? "",
            startDate: habit.startDate,
          }}
          submitLabel="Save changes"
          onSubmit={async (input) => {
            await updateHabit(id, input);
            router.push(`/habits/${id}`);
          }}
        />
      </div>
    </div>
  );
}
