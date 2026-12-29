import { createHubApp } from "./app.ts";

const port = Number(process.env.PORT ?? 4001);
const { server } = createHubApp();
server.listen(port, () => {
  console.log(`MERN OpenAI Knowledge Hub listening on http://localhost:${port}`);
});
