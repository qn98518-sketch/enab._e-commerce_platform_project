import type { Screen } from "./transport";
export default function Records({
  screen,
}: {
  screen: Screen;
  refresh: () => Promise<void>;
}) {
  return (
    <div className="page-head">
      <h1>{screen.title}</h1>
    </div>
  );
}
