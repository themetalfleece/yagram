import { useMemo } from "react";
import { clsx } from "clsx";
import { answerAddress, partAddress, TOUR_ADDRESS } from "#config/addresses.ts";
import type { PagePart } from "#config/page-map.types.ts";
import { useComponents } from "#page/components.hooks.ts";
import type { AskedMap } from "#page/model/asked-map.ts";
import { hashOfStep } from "#page/model/flow-finder.ts";
import { placesIn } from "#page/model/map-search.ts";
import {
  CHANGES_HASH,
  CODEBASE_HASH,
  type MapState,
  tourStepAddress,
  VIEW_NAMES,
  type View,
  viewsOf,
} from "#page/model/map-state.ts";
import { ChangesView } from "../ChangesView/ChangesView.component.tsx";
import { CodebaseFinder } from "../FlowFinder/CodebaseFinder.component.tsx";
import { CodebaseResults } from "../FlowFinder/CodebaseResults.component.tsx";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import { Logo } from "./Logo.component.tsx";
import { MapHeader } from "./MapHeader.component.tsx";
import { useMapState } from "./MapPage.hooks.ts";
import type { MapViewsProps, PartTab, PartTabsProps } from "./MapPage.types.ts";
import { Parts } from "./Parts.component.tsx";
import { PartTabs } from "./PartTabs.component.tsx";
import { SystemView } from "./SystemView.component.tsx";
import styles from "./MapPage.module.css";

/** The address of a view, with the flow or the part it shows. */
function addressOf({ view, state }: { view: View; state: MapState }): string {
  if (view === "codebase") {
    return state.parts.codebase ?? CODEBASE_HASH;
  }
  if (view === "changes") {
    return CHANGES_HASH;
  }
  return state.parts.system === TOUR_ADDRESS
    ? tourStepAddress(state.tourIndex)
    : (state.parts.system ?? flowsAddress(state));
}

/** With the step, so that the way back to the flows leads to where the reader was. */
function flowsAddress({ shown, stepIndex }: MapState): string {
  return shown === undefined ? "#" : hashOfStep({ found: shown, stepIndex });
}

/** Where the reader is, down to the step, for a question about it. */
function placeAddress({
  view,
  state,
  shownPart,
}: {
  view: View;
  state: MapState;
  shownPart: string | undefined;
}): string {
  const { shown, stepIndex, parts } = state;
  if (view === "system" && parts.system === undefined && shown !== undefined) {
    return hashOfStep({ found: shown, stepIndex });
  }
  return shownPart ?? addressOf({ view, state });
}

/** The parts of a view, and the address of the one that shows. */
function tabsOf({
  map,
  view,
  state,
}: {
  map: AskedMap;
  view: View;
  state: MapState;
}): PartTabsProps {
  function tabOf(part: PagePart): PartTab {
    return { address: partAddress(part), title: part.title };
  }

  const pages = map.answers
    .filter(({ address, id }) => address === answerAddress(id))
    .map(({ address, question }) => ({ address, title: plainText(question) }));

  if (view === "system") {
    const flows = { address: flowsAddress(state), title: "Flows" };
    const tour = {
      address: tourStepAddress(state.tourIndex),
      title: "Guided tour",
    };
    const tabs = [
      tour,
      flows,
      ...(map.system?.parts ?? []).map(tabOf),
      ...pages,
    ];
    return { tabs, shown: addressOf({ view, state }) };
  }
  if (view === "codebase") {
    const own = map.system === undefined ? pages : [];
    const tabs = [...map.codebase.map(tabOf), ...own];
    return { tabs, shown: state.parts.codebase ?? tabs[0]?.address };
  }
  return { tabs: [], shown: undefined };
}

/** The views of the map, one at a time, as the address says. */
export function MapViews({ map }: MapViewsProps) {
  const { Button } = useComponents();
  const { state, open, goToStep, goToTourStep, search } = useMapState(map);
  const { system, codebase, changes } = map;
  const { shown } = state;
  const places = useMemo(
    () => placesIn({ system, codebase }),
    [system, codebase]
  );
  const views = viewsOf(map);
  const [firstView = "system"] = views;
  const view = views.includes(state.view) ? state.view : firstView;
  const { tabs, shown: shownPart } = tabsOf({ map, view, state });
  const isFitted =
    view === "system" && [undefined, TOUR_ADDRESS].includes(state.parts.system);

  return (
    <div
      className={clsx(styles.page, isFitted && styles.fitted)}
      data-yagram=""
    >
      <MapHeader
        map={map}
        hasIntro={
          isFitted ||
          // A map of the code alone opens on its first part.
          (system === undefined &&
            view === "codebase" &&
            shownPart === tabs[0]?.address)
        }
        address={placeAddress({ view, state, shownPart })}
        tabs={<PartTabs tabs={tabs} shown={shownPart} />}
      >
        {views.length > 1 && (
          <nav data-yagram-part className={styles.views} aria-label="Views">
            {views.map((each) => (
              <Button
                key={each}
                href={addressOf({ view: each, state })}
                appearance="secondary"
                aria-current={each === view ? "true" : undefined}
              >
                {VIEW_NAMES[each]}
              </Button>
            ))}
          </nav>
        )}
      </MapHeader>
      {system !== undefined && shown !== undefined && (
        <main
          data-yagram-part
          id="system-view"
          tabIndex={-1}
          hidden={view !== "system"}
        >
          <SystemView
            system={system}
            places={places}
            shown={shown}
            state={{ ...state, view }}
            onOpen={open}
            onStep={goToStep}
            onTourStep={goToTourStep}
            onQueryChange={search}
          />
        </main>
      )}
      {codebase.length > 0 && (
        <main
          data-yagram-part
          id="codebase-view"
          tabIndex={-1}
          hidden={view !== "codebase"}
        >
          <Parts
            parts={codebase}
            system={system}
            shown={view === "codebase" ? shownPart : undefined}
            item={state.item}
            aside={
              <CodebaseFinder query={state.query} onQueryChange={search} />
            }
            results={
              <CodebaseResults
                groups={system?.flows ?? []}
                places={places}
                query={state.query}
              />
            }
          />
        </main>
      )}
      {view === "changes" && changes !== undefined && (
        <main data-yagram-part id="changes-view" tabIndex={-1}>
          <ChangesView changes={changes} system={system} item={state.item} />
        </main>
      )}
      <footer data-yagram-part className={styles.footer}>
        <a
          href="https://github.com/themetalfleece/yagram"
          target="_blank"
          rel="noopener"
          aria-label="Built with yagram (opens in a new tab)"
        >
          <Logo />
          Built with yagram
        </a>
      </footer>
    </div>
  );
}
