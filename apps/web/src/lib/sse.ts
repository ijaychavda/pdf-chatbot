export type SSEHandler = (event: string, data: unknown) => void;

/**
 * Incremental Server-Sent Events parser for fetch() response streams.
 * Handles multi-line `data:` fields, `event:` names, comments (`: keepalive`), and CRLF.
 */
export function createSSEParser(onEvent: SSEHandler) {
  let buffer = "";

  function dispatch(block: string) {
    let eventName = "message";
    const dataLines: string[] = [];
    for (const rawLine of block.split("\n")) {
      const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
      if (!line || line.startsWith(":")) continue;
      const colon = line.indexOf(":");
      const field = colon === -1 ? line : line.slice(0, colon);
      let value = colon === -1 ? "" : line.slice(colon + 1);
      if (value.startsWith(" ")) value = value.slice(1);
      if (field === "event") eventName = value || "message";
      else if (field === "data") dataLines.push(value);
    }
    if (dataLines.length === 0) return;
    const raw = dataLines.join("\n");
    let payload: unknown = raw;
    try {
      payload = JSON.parse(raw);
    } catch {
      // Keep raw text when the payload is not JSON.
    }
    onEvent(eventName, payload);
  }

  return {
    feed(chunk: string) {
      buffer += chunk;
      buffer = buffer.replace(/\r\n/g, "\n");
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        if (block.trim()) dispatch(block);
        boundary = buffer.indexOf("\n\n");
      }
    },
    flush() {
      if (buffer.trim()) dispatch(buffer);
      buffer = "";
    },
  };
}
