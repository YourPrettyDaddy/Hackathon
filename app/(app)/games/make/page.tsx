import GameEditor from "@/components/games/GameEditor";

export const metadata = { title: "Тоглоом хийх" };

export default async function MakeGamePage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  const n = Number(id);
  return <GameEditor id={Number.isInteger(n) && n > 0 ? n : null} />;
}
