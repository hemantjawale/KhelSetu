import type { Profile, RecordBook, Job } from "./domain";
export const people: Profile[] = [
  {
    id: "asha",
    name: "Asha Patil",
    role: "athlete",
    location: "Satara, Maharashtra",
    languages: "Marathi, Hindi",
    fee: 0,
  },
  {
    id: "arjun",
    name: "Arjun Deshmukh",
    role: "coach",
    location: "Pune",
    languages: "Marathi, Hindi, English",
    fee: 350,
  },
  {
    id: "neha",
    name: "Neha Rao",
    role: "coach",
    location: "Bengaluru",
    languages: "English, Kannada, Hindi",
    fee: 400,
  },
  {
    id: "kabir",
    name: "Kabir Singh",
    role: "coach",
    location: "Chandigarh",
    languages: "Punjabi, Hindi",
    fee: 300,
  },
];
export function seed(): RecordBook {
  const jobs: Job[] = [];
  const date = (day: number) =>
    new Date(Date.now() - day * 86400000).toISOString();
  const distances = [154, 158, 156, 165, 169, 168, 174, 181];
  const notes = [
    "Keep both feet in the frame so I can see the take-off.",
    "Your arm swing is clearer in this view. Use the same camera position next time.",
    "I can see your take-off clearly. For the next jump, record the landing from the same side.",
    "Good follow-through on your arm swing. Repeat with the same setup so we can compare.",
  ];
  for (let i = 0; i < 4; i++) {
    const attempts = distances.slice(i * 2, i * 2 + 2).map((distance, j) => ({
      id: "jump" + (2 * i + j),
      distance,
      sample: true,
      created: date(52 - 14 * i - 7 * j),
      review: {
        note: notes[(i + j) % 4],
        created: date(51 - 14 * i - 7 * j),
        time: 2400,
        retry: false,
      },
    }));
    jobs.unshift({
      id: "job" + i,
      athlete: "asha",
      name: people[0].name,
      coach: "arjun",
      attempts,
    });
  }
  return { jobs, credits: 3 };
}
