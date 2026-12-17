import { Pool, type PoolClient } from "pg";
import { supabaseDatabaseOptions } from "./supabase-database";
type ConnectCallback = Parameters<Pool["connect"]>[0];

export class SupabasePool extends Pool {
  constructor(env: NodeJS.ProcessEnv, admin = false) {
    super(supabaseDatabaseOptions(env, admin));
  }
  connect(): Promise<PoolClient>;
  connect(callback: ConnectCallback): void;
  connect(callback?: ConnectCallback): Promise<PoolClient> | void {
    const acquire = async () => {
      try {
        return await super.connect();
      } catch (error) {
        const failure = error as { code?: string; message?: string };
        if (
          !["EAI_AGAIN", "ECONNRESET", "ETIMEDOUT"].includes(
            failure.code ?? "",
          ) &&
          !/connection (terminated|timeout)|timeout exceeded when trying to connect/i.test(
            failure.message ?? "",
          )
        )
          throw error;
        // Retry opening a connection once. Never replay a query/transaction.
        return super.connect();
      }
    };
    if (callback) {
      void acquire().then(
        (client) => callback(undefined, client, client.release),
        (error) => callback(error, undefined, () => {}),
      );
      return;
    }
    return acquire();
  }
}
