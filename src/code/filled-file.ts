/** The files that a template is mostly of, by how they are read: settings, YAML and scripts. */
const IS_FILLED =
  /(\.(?:ya?ml|toml|ini|cfg|cnf|conf|service|timer|socket|mount|network|container|repo|properties|env|sh|bash|zsh))\.(?:j2|jinja2?|njk|liquid|tmpl|gotmpl|tpl|tftpl|erb|epp)$/i;

/** What only a template of a Helm chart says, and no other kind of `.tpl`. */
const IS_OF_CHART =
  /\{\{[^}]*(?:\.(?:Values|Release|Chart|Capabilities|Template)\b|\binclude ")/;

/**
 * The file that a template makes, by its name: `prometheus.yml` for `prometheus.yml.j2`. A state of Salt
 * and a part of a Helm chart make YAML, which the second only shows by its lines.
 */
export function filledFile({
  file,
  lines = [],
}: {
  file: string;
  lines?: string[];
}): string {
  const isYaml =
    (/\.sls$/i.test(file) && !/^#!(?!.*\byaml\b)/.test(lines[0] ?? "")) ||
    (/\.tpl$/i.test(file) && lines.some((line) => IS_OF_CHART.test(line)));
  return isYaml
    ? file.replace(/\.\w+$/, ".yaml")
    : file.replace(IS_FILLED, "$1");
}
