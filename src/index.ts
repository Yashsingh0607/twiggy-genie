import "./agent.ts";
import "./group.ts";
import { app } from "./server.ts";
app.listen(process.env.PORT ?? 3000, () => console.log("Genie on http://localhost:" + (process.env.PORT ?? 3000)));
