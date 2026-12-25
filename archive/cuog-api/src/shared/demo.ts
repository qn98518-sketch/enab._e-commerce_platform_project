import { localPool } from "../database/database";
import { fixture } from "./fixture";
const pool = localPool(true);
void fixture(pool)
  .then((result) => console.log(JSON.stringify(result, null, 2)))
  .catch((e) => {
    console.error(e.message, e.where);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
