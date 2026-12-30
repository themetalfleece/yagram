import { describe, expect, it } from "vitest";
import type { SystemMap } from "../config/map.types.ts";
import { exampleRepository } from "../testing/example.ts";
import { checkOutsideServices, servicesIn } from "./outside-services.ts";

function namesIn(files: Record<string, string>): string[] {
  return [...servicesIn({ repository: exampleRepository(files) }).keys()];
}

function systemWith({
  technical = [],
  outside,
}: Pick<SystemMap, "outside"> & { technical?: string[] }): SystemMap {
  return {
    label: "One box",
    nodes: {
      pay: {
        title: "Payments",
        summary: [],
        details: ["Takes money."],
        technical,
      },
    },
    connections: [],
    flows: [],
    outside,
  };
}

describe("servicesIn", () => {
  it.each([
    ["app/package.json", '{"dependencies":{"@stripe/stripe-js":"1"}}'],
    ["composer.json", '{"require":{"stripe/stripe-php":"^1"}}'],
    ["Cargo.toml", '[dependencies]\npay = { package = "async-stripe" }'],
    ["Cargo.toml", '[workspace.dependencies]\nasync-stripe = "1"'],
    ["pyproject.toml", '[project]\ndependencies = ["Stripe[async]>=8"]'],
    ["pyproject.toml", '[tool.poetry.dependencies]\nstripe = "^8"'],
    ["package.json", '{"dependencies":{"pay":"npm:stripe@^17"}}'],
    [
      "pyproject.toml",
      '[project.optional-dependencies]\npay = ["stripe"]\ndev = ["twilio"]',
    ],
    ["Pipfile", '[packages]\nstripe = "*"\n[dev-packages]\ntwilio = "*"'],
    ["setup.py", 'setup(install_requires=["celery[redis]", "stripe>=8"])'],
    ["requirements/production.txt", "stripe==8"],
    ["pay.gemspec", 'spec.add_dependency "stripe", "~> 1"'],
    ["Pay.csproj", '<PackageReference Include="Stripe.net" Version="1" />'],
    ["Gemfile", 'group :production do\n  gem "stripe"\nend\n'],
    ["requirements.txt", "# pay\nstripe==8.0 # them\n"],
    ["Gemfile", 'gem "stripe", "~> 1"\n'],
    ["go.mod", "require (\n\tgithub.com/stripe/stripe-go/v82 v82.0.0\n)\n"],
  ])("finds a service by the packages of %s", (file, text) => {
    expect(namesIn({ [file]: text })).toEqual(["Stripe"]);
  });

  it.each([
    ["package.json", '{"devDependencies":{"stripe":"1"}}'],
    ["package.json", '{"dependencies":{"@shopify/flash-list":"1"}}'],
    ["package.json", '{"dependencies":{"stripe":"npm:@acme/fake@1"}}'],
    ["Gemfile", 'group :test do\n  gem "stripe"\nend\ngem "rails"\n'],
    ["Gemfile", 'gem "stripe", group: :test\ngem "twilio", :group => :test'],
    [
      "Gemfile",
      'source "https://a.b" do\n  group :test do\n    gem "stripe"\n  end\nend\n',
    ],
    [
      "go.mod",
      "exclude (\n\tgithub.com/stripe/stripe-go v1.0.0\n)\nreplace (\n\tgithub.com/stripe/stripe-go v1.0.0 => ../a\n)\n",
    ],
    ["package.json", "{"],
    ["examples/pay/package.json", '{"dependencies":{"stripe":"1"}}'],
    ["Cargo.toml", '[dev-dependencies]\nasync-stripe = "1"'],
    ["go.mod", "require github.com/stripe/stripe-go v1.0.0 // indirect\n"],
  ])("takes no part in %s that says %s", (file, text) => {
    expect(namesIn({ [file]: text })).toEqual([]);
  });

  it("finds one by the address of its API, and not by a link to its site", () => {
    const addresses = [
      { file: "src/mail.ts", text: "https://api.sendgrid.com" },
      { file: "src/pay.ts", text: "https://api.stripe.com.example.org" },
      { file: "src/chat.test.ts", text: "https://hooks.slack.com" },
      { file: "src/a.ts", text: "https://dashboard.stripe.com" },
      { file: "src/a.ts", text: "https://api.slack.com" },
    ];
    const found = servicesIn({
      repository: exampleRepository({
        "src/mail.ts": "",
        "src/pay.ts": "",
        "src/chat.test.ts": "",
        "src/a.ts": "",
      }),
      addresses: [
        ...addresses,
        // Not a file of this map, such as one of a submodule.
        { file: "other/a.ts", text: "https://api.twilio.com" },
      ],
    });
    expect([...found]).toEqual([["SendGrid", "src/mail.ts"]]);
  });
});

describe("checkOutsideServices", () => {
  const services = new Map([["Stripe", "package.json"]]);

  it("asks for a service that nothing on the drawing names", () => {
    expect(checkOutsideServices({ system: systemWith({}), services })).toEqual([
      expect.stringContaining("uses Stripe, by package.json"),
    ]);
  });

  it("is content with its name, or with why it is left out", () => {
    const named = systemWith({ technical: ["Calls `stripe`."] });
    expect(checkOutsideServices({ system: named, services })).toEqual([]);
    const outside = [{ name: "Stripe", reason: "For a trial that ended." }];
    const excused = systemWith({ outside });
    expect(checkOutsideServices({ system: excused, services })).toEqual([]);
    expect(
      checkOutsideServices({ system: excused, services: new Map() })
    ).toEqual([expect.stringContaining("Take Stripe out")]);
  });

  it("reads a name after the end of a line", () => {
    const system = systemWith({ technical: ["By\nStripe\teach day."] });
    expect(checkOutsideServices({ system, services })).toEqual([]);
  });

  it("does not take a word for the name of a service", () => {
    const clerk = new Map([["Clerk", "package.json"]]);
    for (const [text, count] of [
      ["A clerk approves the order.", 1],
      ["Kept in `orders`. A clerk approves it, and `worker` sends it.", 1],
      ["Clerk signs users in.", 0],
      ["Through `@clerk/nextjs`.", 0],
    ] as const) {
      const system = systemWith({ technical: [text] });
      expect(checkOutsideServices({ system, services: clerk })).toHaveLength(
        count
      );
    }
  });

  it("does not take a part of a word for the name", () => {
    const system = systemWith({ technical: ["Stripes and css3."] });
    const both = new Map([...services, ["Amazon S3", "package.json"]]);
    expect(checkOutsideServices({ system, services: both })).toHaveLength(2);
  });
});
