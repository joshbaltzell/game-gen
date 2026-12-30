import { Headline } from "@/components/Headline";
import { Shelf } from "@/components/Shelf";
import { Cartridge } from "@/components/Cartridge";
import { SAMPLES } from "@/lib/games";
import Link from "next/link";

const featured = SAMPLES[0];

export default function Home() {
  return (
    <main className="min-h-dvh">
      <section className="px-6 pb-14 pt-10 sm:pt-14">
        <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1fr_21rem]">
          <div>
            <p className="font-display text-lg">GameGenerator</p>
            <Headline />
            <p className="mt-6 max-w-[34rem] text-lg">
              Type ten words. You get a story, a cast of characters, and a three-level platform game, all made out of
              what you typed.
            </p>
            <Link href="/create" className="button mt-7">
              Make a game
            </Link>
          </div>
          <Link
            href={`/play?game=${featured.id}`}
            className="hidden rotate-3 transition-transform duration-150 hover:rotate-0 lg:block"
          >
            <Cartridge themeId={featured.themeId} title={featured.story.title} cover={featured.cover} />
          </Link>
        </div>
      </section>
      <Shelf />
    </main>
  );
}
