// Sends progress as one JSON object per line, ending with the result or an error, as the DPDP check does.
import { publicMessage } from '../errors.js';

export function streamed(work) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event) => { try { controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)); } catch { /* the visitor left */ } };
      try { send({ type: 'done', result: await work((type, text) => send({ type, text })) }); } catch (error) {
        send({ type: 'error', error: publicMessage(error, 'Something went wrong on our side. Please try again in a minute.') });
      } finally { try { controller.close(); } catch { /* already closed */ } }
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' } });
}
