// SPhaECricus checks per git hook. Each returns a list of { message, fix }.
// Git data and file contents are input only: never passed to a shell.

export const checks = {
  'pre-commit': () => [],
};
