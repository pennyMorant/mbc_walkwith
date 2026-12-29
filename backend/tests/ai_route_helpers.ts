import { vi } from "vitest";

/** Answers every AI provider request with a short generated draft. */
export function mockSuccessfulAiFetch() {
  const fetchMock = vi.fn(
    async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: "## Draft\n\nGenerated content."
              }
            }
          ],
          usage: {
            prompt_tokens: 4,
            completion_tokens: 5,
            total_tokens: 9
          }
        }),
        {
          status: 200,
          headers: {
            "content-type": "application/json"
          }
        }
      )
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
