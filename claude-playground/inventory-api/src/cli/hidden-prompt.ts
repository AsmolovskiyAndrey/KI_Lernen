/** The operator pressed Ctrl+C or Ctrl+D at the prompt. */
export class PromptAbortedError extends Error {
  override name = "PromptAbortedError";

  constructor() {
    super("Aborted");
  }
}

/**
 * Asks a question in the terminal and reads the answer without showing it.
 * Needs an interactive terminal: the answer never comes from arguments,
 * pipes or files. Enter ends the input, Backspace deletes the last character,
 * Ctrl+C and Ctrl+D abort. The answer is returned exactly as typed.
 */
export function promptHidden(question: string): Promise<string> {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) {
    return Promise.reject(
      new Error("The password prompt needs an interactive terminal"),
    );
  }

  return new Promise((resolve, reject) => {
    const typed: string[] = [];

    function finish(): void {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    }

    function onData(chunk: string): void {
      // Arrow keys and other escape sequences are not part of a password.
      if (chunk.startsWith("\u001b")) return;

      for (const char of chunk) {
        if (char === "\r" || char === "\n") {
          finish();
          resolve(typed.join(""));
          return;
        }
        if (char === "\u0003" || (char === "\u0004" && typed.length === 0)) {
          finish();
          reject(new PromptAbortedError());
          return;
        }
        if (char === "\u0004") continue;
        if (char === "\u007f" || char === "\b") {
          typed.pop();
          continue;
        }
        typed.push(char);
      }
    }

    stdout.write(question);
    stdin.setEncoding("utf8");
    stdin.setRawMode(true);
    stdin.on("data", onData);
    stdin.resume();
  });
}
