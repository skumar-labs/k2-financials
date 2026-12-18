// Entry point for the `contact` edge function. All logic lives in app.ts so it can be
// imported by local tests without starting a server.
import { handleRequest } from './app.ts';

Deno.serve(handleRequest);
