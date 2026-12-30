/**
 * Whether the drawing has the outside services that the code uses: whoever is paid, asked or written
 * to and is run by somebody else. Nothing in the code calls one a part of the system, so a new one
 * would pass without a word. It is known by the package that speaks to it, in a manifest of npm, Python,
 * Ruby, PHP, Go, Rust or .NET, or by the address of its API, in any language.
 */
import { posix } from "node:path";
import { parse } from "smol-toml";
import { isTestFile } from "../code/code-files.ts";
import type { SystemMap } from "../config/map.types.ts";
import type { Repository } from "../sources/source.types.ts";

type Service = {
  name: string;
  /** What else a map can call it. */
  also?: string[];
  /** The packages that speak to it, by their names in lower case. */
  packages: RegExp;
  /** Whose API it is, on a host such as `api.` or `hooks.` of it. */
  host?: string;
  /** The addresses of its API, where they are others. */
  api?: RegExp;
  /** Its name is a word too, so a map has it with a capital letter, or as code. */
  isWord?: boolean;
};

/**
 * Those whose loss a user would feel, and those that are sent errors, which hold what users did. What
 * only counts, such as visits or load, is left out: it is often set up where no code says so. So is a
 * package that anything but its service's client is called.
 */
const SERVICES: Service[] = [
  {
    name: "Stripe",
    isWord: true,
    packages:
      /^(?:@stripe\/.+|(?:async-)?stripe(?:-rust|\.net)?|stripe\/stripe-php|github\.com\/stripe\/stripe-go.*)$/,
    host: "stripe.com",
  },
  {
    name: "PayPal",
    packages: /^(?:@paypal\/.+|paypalrestsdk|paypal-checkout-serversdk)$/,
    host: "paypal.com",
  },
  { name: "Adyen", packages: /^(?:@adyen\/.+|adyen)$/, host: "adyen.com" },
  {
    name: "Braintree",
    packages: /^(?:braintree|braintree-web)$/,
    host: "braintreegateway.com",
  },
  {
    name: "Mollie",
    packages:
      /^(?:@mollie\/api-client|mollie-api-python|mollie\/mollie-api-php)$/,
    host: "mollie.com",
  },
  {
    name: "Plaid",
    isWord: true,
    packages: /^(?:plaid|plaid-python|github\.com\/plaid\/plaid-go.*)$/,
    host: "plaid.com",
  },
  {
    name: "Twilio",
    packages:
      /^(?:twilio(?:-ruby)?|twilio\/sdk|github\.com\/twilio\/twilio-go.*)$/,
    host: "twilio.com",
  },
  {
    name: "SendGrid",
    packages:
      /^(?:@sendgrid\/.+|sendgrid(?:-ruby)?|sendgrid\/sendgrid|github\.com\/sendgrid\/sendgrid-go.*)$/,
    host: "sendgrid.com",
  },
  {
    name: "Mailgun",
    packages:
      /^(?:mailgun(?:\.js|-js|-ruby)?|github\.com\/mailgun\/mailgun-go.*)$/,
    host: "mailgun.net",
  },
  {
    name: "Postmark",
    packages: /^(?:postmark|postmarker|wildbit\/postmark-php)$/,
    host: "postmarkapp.com",
  },
  {
    name: "Resend",
    isWord: true,
    packages:
      /^(?:resend|resend-rs|resend\/resend-php|github\.com\/resend\/resend-go.*)$/,
    host: "resend.com",
  },
  {
    name: "OpenAI",
    // Others are spoken to by its package too.
    also: [
      ...["ChatGPT", "GPT", "OpenRouter", "Ollama", "vLLM", "LiteLLM"],
      ...["DeepSeek", "Groq"],
    ],
    packages:
      /^(?:openai|async-openai|@ai-sdk\/openai|langchain-openai|@langchain\/openai|ruby-openai|openai-php\/client|github\.com\/(?:openai\/openai-go|sashabaranov\/go-openai).*)$/,
    host: "openai.com",
  },
  {
    name: "Anthropic",
    also: ["Claude"],
    packages:
      /^(?:@anthropic-ai\/(?:sdk|claude-agent-sdk)|anthropic|@ai-sdk\/anthropic|langchain-anthropic|@langchain\/anthropic|github\.com\/anthropics\/anthropic-sdk-go.*)$/,
    host: "anthropic.com",
  },
  {
    name: "Gemini",
    isWord: true,
    also: ["Google AI", "Vertex"],
    packages:
      /^(?:@google\/(?:genai|generative-ai)|google-genai|google-generativeai|@ai-sdk\/google)$/,
  },
  {
    name: "Algolia",
    packages:
      /^(?:algoliasearch|algolia|algolia\/algoliasearch-client-php|github\.com\/algolia\/algoliasearch-client-go.*)$/,
  },
  {
    name: "Pinecone",
    packages: /^(?:@pinecone-database\/pinecone|pinecone|pinecone-client)$/,
    host: "pinecone.io",
  },
  {
    name: "Auth0",
    packages:
      /^(?:@auth0\/.+|auth0(?:-python)?|auth0\/auth0-php|github\.com\/auth0\/go-auth0.*)$/,
  },
  {
    name: "Clerk",
    isWord: true,
    packages: /^(?:@clerk\/.+|clerk-backend-api)$/,
    host: "clerk.com",
  },
  {
    name: "WorkOS",
    packages: /^(?:@workos-inc\/.+|workos)$/,
    host: "workos.com",
  },
  {
    name: "Supabase",
    packages: /^(?:@supabase\/(?:supabase-js|ssr)|supabase)$/,
  },
  {
    name: "Firebase",
    also: ["Firestore"],
    packages: /^(?:firebase|firebase-admin|firebase\.google\.com\/go.*)$/,
  },
  {
    name: "Cloudinary",
    packages: /^(?:cloudinary|cloudinary\/cloudinary-php)$/,
    host: "cloudinary.com",
  },
  {
    name: "Amazon S3",
    also: ["S3", "R2", "MinIO"],
    packages:
      /^(?:@aws-sdk\/client-s3|aws-sdk-s3|github\.com\/aws\/aws-sdk-go-v2\/service\/s3)$/,
  },
  {
    name: "Amazon SES",
    also: ["SES"],
    packages:
      /^(?:@aws-sdk\/client-sesv?2?|aws-sdk-sesv?2?|github\.com\/aws\/aws-sdk-go-v2\/service\/sesv?2?)$/,
  },
  {
    name: "Slack",
    isWord: true,
    packages:
      /^(?:@slack\/(?:web-api|bolt|webhook)|slack-sdk|slack-bolt|slack-ruby-client|github\.com\/slack-go\/slack)$/,
    // On `api.slack.com` it explains itself.
    api: /https?:\/\/(?:hooks\.slack\.com|slack\.com\/api)(?![\w.-])/,
  },
  {
    name: "Shopify",
    packages:
      /^(?:@shopify\/(?:shopify-api|admin-api-client|storefront-api-client)|shopifyapi|shopify-api)$/,
  },
  {
    name: "HubSpot",
    packages: /^(?:@hubspot\/api-client|hubspot-api-client)$/,
    host: "hubapi.com",
  },
  {
    name: "Turnstile",
    isWord: true,
    packages:
      /^(?:@marsidev\/react-turnstile|@nuxtjs\/turnstile|(?:react|vue|svelte|ngx|django)-turnstile)$/,
    // Most sites load it from its address, with no package.
    api: /https?:\/\/challenges\.cloudflare\.com\/turnstile(?![\w.-])/,
  },
  {
    name: "reCAPTCHA",
    packages:
      /^(?:(?:react-google|ng|vue|express|django)-recaptcha(?:-v?\d)?|recaptcha|google\/recaptcha|@google-cloud\/recaptcha-enterprise.*|google(?:-|\/)cloud-recaptcha-enterprise|cloud\.google\.com\/go\/recaptchaenterprise.*)$/,
    // Its console and its guides are on the same hosts.
    api: /https?:\/\/(?:(?:www\.)?(?:google\.com|recaptcha\.net)\/recaptcha\/(?:api|enterprise)|recaptchaenterprise\.googleapis\.com)(?![\w-])/,
  },
  {
    name: "hCaptcha",
    packages:
      /^(?:@hcaptcha\/(?!types$).+|(?:vue3?|django)-hcaptcha|hcaptcha)$/,
    api: /https?:\/\/(?:(?:js|api)\.hcaptcha\.com|hcaptcha\.com\/siteverify)(?![\w.-])/,
  },
  {
    name: "Sentry",
    // It takes what Sentry's own packages send.
    also: ["GlitchTip"],
    isWord: true,
    // The rest under its name builds or uploads, and sends no errors.
    packages:
      /^(?:@sentry\/(?!cli$|types$|wizard$|(?:babel|bundler|esbuild|rollup|vite|webpack)-).+|sentry(?:-(?:sdk|ruby|rails|expo))?|sentry\.(?!cli$).+|sentry\/sentry(?:-(?:laravel|symfony))?|github\.com\/getsentry\/sentry-go.*)$/,
  },
  {
    name: "Bugsnag",
    also: ["Insight Hub"],
    packages:
      /^(?:@bugsnag\/(?!cli$|source-maps$|build-).+|bugsnag(?:-js|\..+)?|bugsnag\/bugsnag(?:-(?:laravel|symfony))?|github\.com\/bugsnag\/bugsnag-go.*)$/,
  },
  {
    name: "Rollbar",
    packages:
      /^(?:@rollbar\/react|rollbar(?:\..+)?|rollbar\/rollbar(?:-laravel)?|github\.com\/rollbar\/rollbar-go.*)$/,
    host: "rollbar.com",
  },
];

/** Folders that hold no part of the system itself. */
const IS_ASIDE =
  /(?:^|\/)(?:examples?|fixtures?|testdata|templates?|node_modules|vendor|third_party|docs)\//;

function matchesIn({ text, pattern }: { text: string; pattern: RegExp }) {
  return [...text.matchAll(pattern)].map(([, name = ""]) => name);
}

/** What stands at a path of a value that was parsed, or nothing where it leads nowhere. */
function at(value: unknown, path: string[]): unknown {
  return path.reduce<unknown>(
    (inner, key) =>
      typeof inner === "object" && inner !== null
        ? new Map<string, unknown>(Object.entries(inner)).get(key)
        : undefined,
    value
  );
}

/** The names of the packages in some lists of a manifest, by the paths of those lists. */
function namesAt(value: unknown, paths: string[][]): string[] {
  return paths.flatMap((path) => {
    const list = at(value, path);
    if (Array.isArray(list)) {
      // As in `"stripe>=8 ; python_version > '3'"`.
      return list.flatMap((each) =>
        typeof each === "string" ? (/^[\w.-]+/.exec(each)?.[0] ?? []) : []
      );
    }
    // A package can be called otherwise: `pay = { package = "async-stripe" }` for Cargo, and
    // `"pay": "npm:stripe@^17"` for npm.
    return typeof list === "object" && list !== null
      ? Object.entries(list).map(([name, said]) => {
          const called =
            typeof said === "string"
              ? /^npm:(@?[^@]+)/.exec(said)?.[1]
              : at(said, ["package"]);
          return typeof called === "string" ? called : name;
        })
      : [];
  });
}

/** What a list of packages is called that only whoever works on the code needs. */
const OF_WORK = /^(?:dev|develop|development|tests?|testing|docs?|lint)$/i;

/** The groups of Ruby whose packages run with the rest. */
const OF_RUNNING = /:(?:default|production)\b/;

/** Reads the packages a manifest asks for to run. Those of its tests and tools are left out. */
const READERS: [file: RegExp, read: (text: string) => string[]][] = [
  [
    /^package\.json$/,
    (text) =>
      namesAt(JSON.parse(text), [["dependencies"], ["optionalDependencies"]]),
  ],
  [/^composer\.json$/, (text) => namesAt(JSON.parse(text), [["require"]])],
  [
    /^Cargo\.toml$/,
    (text) => {
      const manifest = parse(text);
      const targets = Object.keys(at(manifest, ["target"]) ?? {});
      return namesAt(manifest, [
        ["dependencies"],
        ["workspace", "dependencies"],
        ...targets.map((target) => ["target", target, "dependencies"]),
      ]);
    },
  ],
  [
    /^pyproject\.toml$/,
    (text) => {
      const manifest = parse(text);
      const extras = Object.keys(
        at(manifest, ["project", "optional-dependencies"]) ?? {}
      ).filter((name) => !OF_WORK.test(name));
      return namesAt(manifest, [
        ["project", "dependencies"],
        ...extras.map((name) => ["project", "optional-dependencies", name]),
        ["tool", "poetry", "dependencies"],
      ]);
    },
  ],
  [/^Pipfile$/, (text) => namesAt(parse(text), [["packages"]])],
  [
    /^setup\.py$/,
    (text) =>
      matchesIn({
        text:
          /\binstall_requires\s*=\s*\[((?:"[^"\n]*"|'[^'\n]*'|[^\]"'])*)/.exec(
            text
          )?.[1] ?? "",
        pattern: /["']([\w.-]+)/g,
      }),
  ],
  [
    /^go\.mod$/,
    (text) =>
      matchesIn({
        text: text
          .replace(/^[ \t]*(?!require\b)\w+[ \t]*\([^)]*\)/gm, "")
          .replace(/^.*\/\/ indirect.*$/gm, ""),
        pattern: /^[ \t]*(?:require[ \t]+)?([\w.-]+\.\w+\/\S+)[ \t]+v\d/gm,
      }),
  ],
  [
    /^(?:requirements(?:[-_.](?:prod|production|base|main))?|requirements\/(?:prod|production|base|main))\.(?:txt|in)$/,
    (text) => matchesIn({ text, pattern: /^[ \t]*([A-Za-z\d][\w.-]*)/gm }),
  ],
  [
    /^Gemfile$/,
    (text) =>
      matchesIn({
        text: text
          .replace(
            /^([ \t]*)group\b(.*)\bdo\b[\s\S]*?^\1end\b/gm,
            (group, _, names) => (OF_RUNNING.test(names) ? group : "")
          )
          .replace(/^.*(?:\bgroups?:|:groups?\s*=>).*$/gm, (line) =>
            OF_RUNNING.test(line) ? line : ""
          ),
        pattern: /^[ \t]*gem[ \t(]+["']([^"']+)/gm,
      }),
  ],
  [
    /^[^/]+\.gemspec$/,
    (text) =>
      matchesIn({
        text,
        pattern: /\.add_(?:runtime_)?dependency[ \t(]+["']([^"']+)/g,
      }),
  ],
  [
    /^[^/]+\.(?:cs|fs|vb)proj$/,
    (text) =>
      matchesIn({
        text,
        pattern: /<PackageReference\s[^>]*?\bInclude="([^"]+)/g,
      }),
  ],
];

/** The packages of a manifest. Whoever reads its workspaces says what is wrong with a broken one. */
function packagesOf({
  read,
  text,
}: {
  read: (text: string) => string[];
  text: string;
}): string[] {
  try {
    return read(text).map(plainName);
  } catch {
    return [];
  }
}

/** What the names of a package can differ in where they mean one: PyPI takes `_` for `-`. */
function plainName(name: string): string {
  return name.toLowerCase().replaceAll("_", "-");
}

/** The services with the addresses their APIs have. */
const APIS = SERVICES.flatMap(({ name, host, api }) => {
  if (host === undefined) {
    return api === undefined ? [] : [{ name, api }];
  }
  const own = new RegExp(
    `https?://(?:[\\w-]+\\.)*(?:api|hooks)[\\w-]*\\.(?:[\\w-]+\\.)*${RegExp.escape(host)}(?![\\w.-])`
  );
  return [{ name, api: own }];
});

/** Where each outside service is used, by its name: the first file that says so. */
export function servicesIn({
  repository: { files, read },
  addresses = [],
}: {
  repository: Repository;
  /** Lines of the code that hold the address of an API. */
  addresses?: { file: string; text: string }[] | undefined;
}): Map<string, string> {
  const found = new Map<string, string>();
  function note({ name, file }: { name: string; file: string }) {
    found.set(name, found.get(name) ?? file);
  }
  for (const file of files) {
    const base = posix.basename(file);
    // Some have a name that says what they are only with that of their folder.
    const nested = `${posix.basename(posix.dirname(file))}/${base}`;
    const reader = READERS.find(
      ([named]) => named.test(base) || named.test(nested)
    )?.[1];
    if (reader === undefined || IS_ASIDE.test(file) || isTestFile(file)) {
      continue;
    }
    for (const dependency of packagesOf({
      read: reader,
      text: read(file),
    })) {
      for (const { name, packages } of SERVICES) {
        if (packages.test(dependency)) {
          note({ name, file });
        }
      }
    }
  }
  const known = new Set(files);
  for (const { file, text } of addresses) {
    if (!known.has(file) || IS_ASIDE.test(file) || isTestFile(file)) {
      continue;
    }
    for (const { name, api } of APIS) {
      if (api.test(text)) {
        note({ name, file });
      }
    }
  }
  return found;
}

/** Every string in a part of the map. */
function stringsIn(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }
  return typeof value === "object" && value !== null
    ? Object.values(value).flatMap(stringsIn)
    : [];
}

/**
 * Whether a text has a name as words of its own: `S3`, but not `css3`. Its letters may be small, unless
 * the name is a word too: a clerk is not Clerk, but `clerk` between backticks is.
 */
function says({
  text,
  name,
  isWord = false,
}: {
  text: string;
  name: string;
  isWord?: boolean | undefined;
}): boolean {
  const own = `(?<![\\p{L}\\p{N}])${RegExp.escape(name)}(?![\\p{L}\\p{N}])`;
  const inAnyLetters = new RegExp(own, "iu");
  return isWord
    ? new RegExp(own, "u").test(text) ||
        matchesIn({ text, pattern: /`([^`]*)`/g }).some((code) =>
          inAnyLetters.test(code)
        )
    : inAnyLetters.test(text);
}

/** The services the code uses and the running system says nothing of, and what `outside` is wrong about. */
export function checkOutsideServices({
  system,
  services,
}: {
  system: SystemMap;
  services: Map<string, string>;
}): string[] {
  const { outside = [], nodes, flows, connections } = system;
  const texts = stringsIn([nodes, flows, connections]);
  const excused = new Set(outside.map(({ name }) => name));
  const missing = SERVICES.filter(
    ({ name, also = [], isWord }) =>
      services.has(name) &&
      !excused.has(name) &&
      ![name, ...also].some((each) =>
        texts.some((text) => says({ text, name: each, isWord }))
      )
  );
  return [
    ...missing.map(
      ({ name }) =>
        `The code uses ${name}, by ${services.get(name)}, and no box, arrow or flow names it. Draw it, or name it in the \`technical\` of the box that stands for it, or say why not in the system's \`outside\`.`
    ),
    ...outside
      .filter(({ name }) => !services.has(name))
      .map(
        ({ name }) =>
          `Take ${name} out of the system's \`outside\`: the code uses no such service that the check knows${SERVICES.some((each) => each.name.toLowerCase() === name.toLowerCase()) ? " by that name" : ""}.`
      ),
  ];
}
