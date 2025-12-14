// src/setup.ts
import { afterEach, beforeEach } from "vitest";
beforeEach(prismaPostgresTestContext.beginTestTransaction);
afterEach(prismaPostgresTestContext.endTestTransaction);
//# sourceMappingURL=setup.js.map