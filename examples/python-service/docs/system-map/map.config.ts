import { defineMap } from "yagram";
import { PYTHON_TASKS } from "./python-tasks.js";

export default defineMap({
  title: "How the weather service works",
  // The example lives inside another repository. Yours is found by itself.
  root: "../..",
  system: {
    label:
      "A scheduler fetches readings from stations into a store, and draws charts",
    nodes: {
      stations: {
        title: "Stations",
        kind: "service",
        summary: ["all over the country"],
        details: ["Each answers with its last hour of readings."],
        proof: [{ file: "weather/tasks.py", from: '@task("fetch-readings")' }],
      },
      service: {
        title: "Service",
        kind: "worker",
        summary: ["weather/", "{count:tasks} tasks"],
        details: ["Runs its tasks one after another, on a schedule."],
        proof: [{ file: "weather/registry.py" }],
      },
      store: {
        title: "Store",
        kind: "database",
        summary: ["readings, charts"],
        details: ["Keeps a year of readings."],
        proof: [
          { file: "weather/tasks.py", from: "# Older readings are dropped" },
        ],
      },
    },
    connections: [
      {
        signal: "readings",
        from: "stations",
        to: "service",
        label: "readings",
      },
      {
        signal: "keep",
        from: "service",
        to: "store",
        label: "stores",
      },
      {
        signal: "load",
        from: "store",
        to: "service",
        label: "the day",
      },
    ],
    flows: [
      {
        title: "On a schedule",
        flows: [
          {
            id: "fetch",
            title: "New readings come in every hour",
            startedBy: "A schedule",
            tells: { tasks: ["fetch-readings"] },
            steps: [
              {
                text: "The service asks every station for its last hour of readings.",
                signals: ["readings"],
                proof: [
                  { file: "weather/tasks.py", from: '@task("fetch-readings")' },
                ],
              },
              { text: "It saves them in the store.", signals: ["keep"] },
            ],
            cases: [
              {
                id: "station-down",
                when: "A station is down",
                after: 0,
                steps: [
                  {
                    text: "The service goes on without it, and asks again an hour later. The chart has a gap for the hour that was missed.",
                    boxes: ["service"],
                    proof: [
                      {
                        file: "weather/tasks.py",
                        from: '@task("fetch-readings")',
                      },
                    ],
                  },
                ],
              },
            ],
          },
          {
            id: "draw",
            title: "The charts are drawn at night",
            startedBy: "A schedule",
            tells: { tasks: ["draw-charts"] },
            steps: [
              {
                text: "The service loads the readings of the day.",
                signals: ["load"],
                proof: [
                  { file: "weather/tasks.py", from: '@task("draw-charts")' },
                ],
              },
              {
                text: "It draws the charts and stores them.",
                signals: ["keep"],
              },
            ],
            cases: [],
          },
        ],
      },
    ],
    sections: [
      {
        kind: "catalog",
        id: "tasks",
        noun: "task",
        title: "Tasks",
        source: PYTHON_TASKS,
        isTold: true,
        show: { as: "table", columns: ["Task", "What it does"] },
      },
    ],
  },
});
