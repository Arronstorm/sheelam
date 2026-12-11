import type { HabitCreateInput } from "@sheelam/validators";

export type Template = Omit<HabitCreateInput, "startDate">;

export const TEMPLATES: Template[] = [
  // Health
  { kind: "build", name: "Drink water", emoji: "💧", color: "sky", target: 8, unit: "glasses" },
  { kind: "build", name: "Gym", emoji: "🏋️", color: "orange", schedule: { type: "days", days: [1, 3, 5] } },
  { kind: "build", name: "Walk 10k steps", emoji: "🚶", color: "amber" },
  { kind: "build", name: "Run", emoji: "🏃", color: "rose", schedule: { type: "weekly", timesPerWeek: 3 } },
  { kind: "build", name: "Stretch", emoji: "🤸", color: "emerald", target: 10, unit: "min" },
  { kind: "build", name: "Yoga", emoji: "🧘‍♀️", color: "violet", schedule: { type: "weekly", timesPerWeek: 4 } },
  { kind: "build", name: "Eat fruit or veg", emoji: "🥗", color: "emerald", target: 5, unit: "servings" },
  { kind: "build", name: "Take vitamins", emoji: "💊", color: "amber" },
  { kind: "build", name: "Sleep by 11", emoji: "😴", color: "slate" },
  // Mind
  { kind: "build", name: "Meditate", emoji: "🧘", color: "emerald", target: 10, unit: "min" },
  { kind: "build", name: "Read", emoji: "📚", color: "violet", target: 20, unit: "pages" },
  { kind: "build", name: "Journal", emoji: "✍️", color: "sky" },
  { kind: "build", name: "Gratitude: 3 things", emoji: "🙏", color: "amber" },
  { kind: "build", name: "Deep work", emoji: "🎯", color: "orange", schedule: { type: "days", days: [1, 2, 3, 4, 5] } },
  { kind: "build", name: "Learn a language", emoji: "🗣️", color: "rose", target: 15, unit: "min" },
  { kind: "build", name: "Practise music", emoji: "🎸", color: "rose", schedule: { type: "weekly", timesPerWeek: 4 } },
  { kind: "build", name: "Pray", emoji: "🪔", color: "amber" },
  // Home and money
  { kind: "build", name: "Make the bed", emoji: "🛏️", color: "sky" },
  { kind: "build", name: "Tidy up for 10 min", emoji: "🧹", color: "slate" },
  { kind: "build", name: "Track spending", emoji: "📒", color: "emerald" },
  { kind: "build", name: "Call family", emoji: "📞", color: "rose", schedule: { type: "weekly", timesPerWeek: 2 } },
  // Quit
  { kind: "quit", name: "Smoking", emoji: "🚭", color: "slate", costPerDay: 200 },
  { kind: "quit", name: "Doomscrolling", emoji: "📵", color: "violet" },
  { kind: "quit", name: "Junk food", emoji: "🍔", color: "amber", costPerDay: 150 },
  { kind: "quit", name: "Sugar", emoji: "🍬", color: "rose" },
  { kind: "quit", name: "Alcohol", emoji: "🍺", color: "amber", costPerDay: 300 },
  { kind: "quit", name: "Nail biting", emoji: "💅", color: "sky" },
  { kind: "quit", name: "Late-night snacking", emoji: "🌙", color: "violet" },
  { kind: "quit", name: "Energy drinks", emoji: "🥤", color: "orange", costPerDay: 120 },
  { kind: "quit", name: "Online shopping", emoji: "🛍️", color: "rose" },
  { kind: "quit", name: "Gaming late", emoji: "🎮", color: "sky" },
  { kind: "quit", name: "Swearing", emoji: "🤐", color: "slate" },
  { kind: "quit", name: "Phone in bed", emoji: "📱", color: "violet" },
];


export const EMOJIS = ["🔥", "💧", "🏋️", "📚", "🧘", "🚶", "🏃", "😴", "🥗", "✍️", "🎸", "💊", "🧹", "🙏", "🎯", "🗣️", "🛏️", "📞", "🚭", "📵", "🍔", "🍬", "🍺", "☕", "🎮", "💸", "💅", "🌱"];
