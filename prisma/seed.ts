import { PrismaClient, Category } from "../src/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const EDITORIAL_PICKS: Record<Category, { title: string; url: string }> = {
  MOVIE_TV: {
    title: "Editor's pick: a notable premiere today",
    url: "https://example.com/editorial/movie-tv",
  },
  PODCAST: {
    title: "Editor's pick: a standout episode today",
    url: "https://example.com/editorial/podcast",
  },
  MUSIC: {
    title: "Editor's pick: a release worth your attention",
    url: "https://example.com/editorial/music",
  },
};

async function main() {
  for (const category of Object.keys(EDITORIAL_PICKS) as Category[]) {
    const source = await prisma.source.upsert({
      where: { category_externalId: { category, externalId: "editorial" } },
      create: { category, externalId: "editorial", name: "Rasa Editorial", isEditorial: true },
      update: { isEditorial: true },
    });

    const pick = EDITORIAL_PICKS[category];
    const dedupeKey = `${category}:editorial:${new Date().toISOString().slice(0, 10)}`;

    await prisma.contentItem.upsert({
      where: { dedupeKey },
      create: {
        sourceId: source.id,
        category,
        title: pick.title,
        url: pick.url,
        publishedAt: new Date(),
        dedupeKey,
      },
      update: { publishedAt: new Date() },
    });
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
