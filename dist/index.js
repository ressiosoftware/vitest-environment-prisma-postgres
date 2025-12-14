// src/index.ts
import { builtinEnvironments } from "vitest/environments";

// src/context.ts
import { createRequire } from "module";
import { PrismaPg } from "@prisma/adapter-pg";
var require2 = createRequire(import.meta.url);
function createContext(options) {
  let savePointCounter = 0;
  let transactionClient = null;
  let internalEndTestTransaction = null;
  const { PrismaClient } = require2(options.clientPath);
  const originalClient = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    log: options.log
  });
  const fakeInnerTransactionMethod = async (arg) => {
    const tx = transactionClient;
    const savePointId = `vitest_environment_prisma_postgres_${++savePointCounter}`;
    await tx.$executeRawUnsafe?.(`SAVEPOINT ${savePointId};`);
    const run = () => Array.isArray(arg) ? Promise.all(arg) : arg(tx);
    try {
      const result = await run();
      await tx.$executeRawUnsafe?.(`RELEASE SAVEPOINT ${savePointId};`);
      return result;
    } catch (err) {
      await tx.$executeRawUnsafe?.(`ROLLBACK TO SAVEPOINT ${savePointId};`);
      throw err;
    }
  };
  const client = new Proxy({}, {
    get: (_target, name) => {
      if (!transactionClient) {
        throw new Error(
          [
            "prismaPostgresTestContext.client was accessed outside of an active test transaction.",
            "This usually means that test.setupFiles is not configured correctly."
          ].join("\n")
        );
      }
      if (name === "$transaction") {
        return fakeInnerTransactionMethod;
      }
      const target = transactionClient;
      const value = target[name];
      if (typeof value === "function") {
        return value.bind(target);
      }
      return value;
    }
  });
  const beginTestTransaction = async () => {
    if (transactionClient !== null) {
      throw new Error(
        "[vitest-environment-prisma-postgres] beginTestTransaction called while a test transaction is already active. This usually indicates misconfigured hooks (beforeEach/afterEach) or concurrent tests using the same context."
      );
    }
    return new Promise((resolveBeforeEach) => {
      const testTransactionFn = (tx) => {
        transactionClient = tx;
        resolveBeforeEach();
        return new Promise((_commitTransaction, rejectTransaction) => {
          internalEndTestTransaction = () => {
            rejectTransaction();
            transactionClient = null;
          };
        });
      };
      const testTransactionPromise = originalClient.$transaction(
        testTransactionFn,
        options.transactionOptions
      );
      testTransactionPromise.catch(() => true);
    });
  };
  return {
    client,
    beginTestTransaction,
    endTestTransaction: () => internalEndTestTransaction?.(),
    setup: () => originalClient.$connect(),
    teardown: () => originalClient.$disconnect()
  };
}

// src/index.ts
var environmentName = "prisma-postgres";
var environment = {
  name: environmentName,
  viteEnvironment: "ssr",
  async setup(global, opts) {
    const options = opts[environmentName] ?? {};
    if (!process.env.DATABASE_URL) {
      throw new Error("no DATABASE_URL defined!");
    }
    const ctx = createContext(options);
    await ctx.setup();
    global.prismaPostgresTestContext = ctx;
    const { teardown: nodeEnvironmentTeardown } = await builtinEnvironments.node.setup(global, {});
    return {
      async teardown(global2) {
        await ctx.teardown();
        await nodeEnvironmentTeardown(global2);
      }
    };
  }
};
var index_default = environment;
export {
  index_default as default
};
//# sourceMappingURL=index.js.map