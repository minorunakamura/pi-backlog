export type BlCliFlagValue = string | number | readonly (string | number)[];

/** A bl-cli flag name without the leading `--`, and its value. `undefined` omits the flag. */
export type BlCliFlag = readonly [
  name: string,
  value: BlCliFlagValue | undefined,
];

export interface BlCliInvocation {
  command: readonly string[];
  profile?: string;
  flags?: readonly BlCliFlag[];
  positionals?: readonly string[];
}

function flagArgs([name, value]: BlCliFlag): string[] {
  if (value === undefined) return [];
  const values = Array.isArray(value) ? value : [value];
  return values.map((item) => `--${name}=${item}`);
}

/**
 * Values are always passed as one `--flag=value` element and positionals after `--`,
 * so bl-cli (clap) never reads a value that starts with `-` as a flag.
 */
export function buildBlCliArgs(invocation: BlCliInvocation): string[] {
  const profileArgs =
    invocation.profile === undefined ? [] : [`--profile=${invocation.profile}`];
  return [
    ...invocation.command,
    "--json",
    ...profileArgs,
    ...(invocation.flags ?? []).flatMap(flagArgs),
    "--",
    ...(invocation.positionals ?? []),
  ];
}
