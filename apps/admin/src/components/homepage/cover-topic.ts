// These are presentation hints, not editorial tags or claims about a post.
const topics = [
  {
    name: "Gaming",
    pattern: /\b(dota|gaming|games?|patch notes|trivia|esports?|steam)\b/i,
    art: "game",
    palette: 2,
  },
  {
    name: "Food",
    pattern: /\b(rice|cooking|recipes?|kitchen|food|baking|sushi)\b/i,
    art: "food",
    palette: 3,
  },
  {
    name: "Photography",
    pattern: /\b(photography|photos?|camera|portraits?|lens)\b/i,
    art: "camera",
    palette: 1,
  },
  {
    name: "Travel",
    pattern: /\b(travel|journey|hiking|adventure|tourism|destinations?)\b/i,
    art: "landscape",
    palette: 1,
  },
  {
    name: "Science",
    pattern:
      /\b(science|research|peptides?|laboratory|biology|physics|chemistry)\b/i,
    art: "science",
    palette: 0,
  },
  {
    name: "Technology",
    pattern:
      /\b(ai|agents?|code|coding|github|software|node\.?js|sqlite|engineering|technology|programming|developer|data)\b/i,
    art: "code",
    palette: 0,
  },
  {
    name: "Culture",
    pattern: /\b(culture|music|cinema|films?|art|theatre|movies?)\b/i,
    art: "culture",
    palette: 2,
  },
] as const;

export function coverTopic(title: string, description = "") {
  return (
    topics.find(({ pattern }) => pattern.test(title)) ??
    topics.find(({ pattern }) => pattern.test(description)) ?? {
      name: "Independent writing",
      art: "writing",
      palette: 2,
    }
  );
}
