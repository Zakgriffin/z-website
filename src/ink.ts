import { hovers, isHovered, onHover } from "./hover.ts";

// Coloring things in as a spreading circle, and the curve all hover colors spread on.

// How a hover's color spreads over time (a stem's, a step button's, the send button's): an
// ease out (quadratic), as a CSS easing (sampled) for the band, and inverted (when it
// reaches a distance) for the letters to keep up (and how fast it's going, per its whole
// run, at a time: the bar picks up from that).
export const spreadCurve = {
  at: (t: number) => 1 - (1 - t) ** 2,
  when: (reached: number) => 1 - Math.sqrt(1 - reached),
  rate: (t: number) => 2 * (1 - t),
};
const sampled = (f: (t: number) => number) =>
  `linear(${Array.from({ length: 21 }, (_, k) => f(k / 20)).join(", ")})`;
export const spreadEasing = sampled(spreadCurve.at);
// the same played backward: for a spread drawing back in, quick at the end as the color's at the start
export const spreadEasingIn = sampled((t) => 1 - spreadCurve.at(1 - t));

// A line drawing (`svg`, its shapes) on a button that takes a color as a circle spreads from
// the pointer: its lines in three layers, white (its own color), and twice in color (CSS:
// .ink-lines, --under-color, --over-color). The color spreads as a stem's does (over
// `spreadTime`, on spreadCurve), from the pointer (or, untouched, its middle), as a circle
// grown out to its farthest corner (a): inside it the colored lines show and the white ones
// don't (so none shows at the colored lines' soft edges); out of the color, the circle
// shrinks back. A new color comes in the same way over the old (under), inside a second
// circle (b). It's colored while hovered, or when its color is see-through (`update` with
// 'transparent'), whatever the pointer does. Its units are the drawing's (its viewBox's, or
// pixels without one); `name` keeps its clip and mask ids its own.
export function circleInk(
  button: HTMLElement,
  svg: SVGSVGElement,
  name: string,
  spreadTime: number,
  // more elements whose hover colors it too (from its side facing the pointer, halfway up)
  alsoHovered: HTMLElement[] = [],
  // (and in those, things whose hover doesn't count: their own controls)
  except?: string,
) {
  const make = <K extends keyof SVGElementTagNameMap>(
    tag: K,
    attrs: Record<string, string> = {},
  ) => {
    const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    return e;
  };
  const viewBox = svg.getAttribute("viewBox") ? svg.viewBox.baseVal : undefined;
  const size = () => viewBox ?? svg.getBoundingClientRect();
  const shapes = Array.from(svg.children);
  const lines = (className: string) => {
    const g = make("g", { class: `ink-lines ${className}`.trim() });
    g.append(...shapes.map((e) => e.cloneNode(true)));
    return g;
  };
  // a circle twice over: clipping to its inside, and masking its inside out
  const pad = { x: "-50%", y: "-50%", width: "200%", height: "200%" };
  const circle = (id: string) => {
    const inside = make("circle", { r: "0" });
    const clip = make("clipPath", { id: `${name}-${id}-in` });
    clip.append(inside);
    const outside = make("circle", { r: "0", fill: "black" });
    const mask = make("mask", {
      id: `${name}-${id}-out`,
      maskUnits: "userSpaceOnUse",
      ...pad,
    });
    mask.append(make("rect", { ...pad, fill: "white" }), outside);
    svg.append(clip, mask);
    return {
      circles: [inside, outside],
      in: `url(#${name}-${id}-in)`,
      out: `url(#${name}-${id}-out)`,
      running: [] as Animation[],
    };
  };
  type Circle = ReturnType<typeof circle>;
  const a = circle("a");
  const b = circle("b");
  const white = lines("");
  white.setAttribute("mask", a.out);
  const under = lines("under");
  under.setAttribute("mask", b.out);
  const over = lines("over");
  over.setAttribute("clip-path", b.in);
  const insideA = (g: SVGElement) => {
    const holder = make("g", { "clip-path": a.in });
    holder.append(g);
    return holder;
  };
  for (const e of shapes) e.remove();
  svg.append(white, insideA(under), insideA(over));

  type Point = { x: number; y: number };
  // where the pointer is (in the drawing's units), while it's over the button
  let pointer: Point | undefined;
  const units = () =>
    viewBox
      ? viewBox.width / Math.max(1, svg.getBoundingClientRect().width)
      : 1;
  const at = (e: PointerEvent): Point => {
    const box = svg.getBoundingClientRect();
    return {
      x: (e.clientX - box.left) * units(),
      y: (e.clientY - box.top) * units(),
    };
  };
  const middle = (): Point => ({ x: size().width / 2, y: size().height / 2 });
  // (out to its corners' outer edges, the lines being stroked about its edges, and a pixel
  // past them for their soft edge)
  const reach = (from: Point) => {
    const out =
      (parseFloat(getComputedStyle(white.firstElementChild!).strokeWidth) / 2 +
        1) *
      units();
    const { width, height } = size();
    const corners = [-out, width + out].flatMap((x) =>
      [-out, height + out].map((y) => ({ x, y })),
    );
    return Math.max(
      ...corners.map((c) => Math.hypot(c.x - from.x, c.y - from.y)),
    );
  };
  const radius = (c: Circle) =>
    parseFloat(getComputedStyle(c.circles[0]).r) || 0;
  const target = (c: Circle) => Number(c.circles[0].getAttribute("r"));
  const centre = (c: Circle): Point => ({
    x: Number(c.circles[0].getAttribute("cx")),
    y: Number(c.circles[0].getAttribute("cy")),
  });
  const place = (c: Circle, from: Point) => {
    for (const e of c.circles) {
      e.setAttribute("cx", String(from.x));
      e.setAttribute("cy", String(from.y));
    }
  };
  // grow or shrink a circle to `to` (at once, or at the color's pace across `full`)
  const run = (c: Circle, to: number, full: number, instant = false) => {
    const now = radius(c);
    for (const r of c.running) r.cancel();
    const duration =
      instant || full <= 0 ? 0 : (Math.abs(to - now) / full) * spreadTime;
    c.running = c.circles.map((e) => {
      e.setAttribute("r", String(to));
      return e.animate([{ r: `${now}px` }, { r: `${to}px` }], {
        duration,
        easing: spreadEasing,
      });
    });
  };

  let color = ""; // its color (or see-through)
  let shown = ""; // the color its colored layers show on top (what's showing, if any)
  let hovered = false;
  const wanted = () => hovered || color === "transparent";
  // its colored layers all in `c`, at once
  const paint = (c: string) => {
    button.style.setProperty("--under-color", c);
    button.style.setProperty("--over-color", c);
    place(b, middle());
    run(b, reach(middle()), 1, true);
    shown = c;
  };
  // `c` spreading over what's there, from `from`
  const spreadOver = (c: string, from: Point) => {
    button.style.setProperty("--under-color", shown);
    button.style.setProperty("--over-color", c);
    place(b, from);
    run(b, 0, 1, true);
    run(b, reach(from), reach(from));
    shown = c;
  };
  // Into its color or out of it, as it should be now. Coming into it fresh, it starts at
  // the pointer (or its middle), in its color; already part way (or all the way) in, a new
  // color spreads over the old there. Going out of it, the colors stay as they are as
  // they draw back (so a color it's not taking never shows).
  const colored = () => {
    if (wanted()) {
      if (radius(a) === 0) {
        paint(color);
        place(a, pointer ?? middle());
      } else if (shown !== color) spreadOver(color, pointer ?? middle());
      const full = reach(centre(a));
      if (target(a) !== full) run(a, full, full);
    } else if (target(a) > 0) run(a, 0, reach(centre(a)));
  };
  const update = (next: string, instant: boolean) => {
    if (next === color) return;
    color = next;
    // (a disabled button may not hear the pointer leave: ask)
    hovered = isHovered(button) || alsoHovered.some((e) => isHovered(e, except));
    if (!isHovered(button)) pointer = undefined;
    if (!instant) return colored();
    paint(color);
    place(a, middle());
    run(a, wanted() ? reach(middle()) : 0, 1, true);
  };
  button.addEventListener("pointerenter", (e) => {
    if (!hovers(e)) return;
    pointer = at(e);
    hovered = true;
    colored();
  });
  button.addEventListener("pointermove", (e) => hovers(e) && (pointer = at(e)));
  button.addEventListener("pointerleave", () => {
    pointer = undefined;
    hovered = false;
    colored();
  });
  for (const other of alsoHovered)
    onHover(
      other,
      (e) => {
        const p = at(e);
        pointer = { x: Math.min(Math.max(p.x, 0), size().width), y: size().height / 2 };
        hovered = true;
        colored();
      },
      () => {
        hovered = false;
        colored();
      },
      except,
    );
  return { update };
}
