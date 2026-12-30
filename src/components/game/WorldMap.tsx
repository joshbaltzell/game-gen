interface WorldMapProps {
  /** Chapter pictures and titles, in order. */
  stops: { title: string; scene?: string }[];
  current: number;
  stars: number[];
  hero: string | null;
  onPick: (chapter: number) => void;
}

/** The journey so far. Finished chapters, and the one after them, can be picked. */
export function WorldMap({ stops, current, stars, hero, onPick }: WorldMapProps) {
  return (
    <ol className="world-map">
      {stops.map((stop, i) => {
        const open = i === 0 || i <= current || stars[i - 1] > 0;
        return (
          <li key={i} className="world-stop" data-here={i === current} data-open={open}>
            {hero && i === current && <img src={hero} alt="" className="world-hero bob" />}
            <button
              type="button"
              disabled={!open}
              aria-current={i === current ? "step" : undefined}
              onClick={() => onPick(i)}
              style={stop.scene ? { backgroundImage: `url("${stop.scene}")` } : undefined}
            >
              <span className="sr-only">
                Chapter {i + 1}: {open ? stop.title : "locked"}, {stars[i]} of 3 stars
              </span>
            </button>
            <span aria-hidden="true">{open ? stop.title : "?"}</span>
            <span aria-hidden="true" className="text-[#b07a00]">
              {"★".repeat(stars[i])}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
