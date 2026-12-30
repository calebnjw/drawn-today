// Exercise the Supabase client and migrated SQL over loopback. Only Auth,
// Storage bytes and HTTP transport are simulated.
import { createServer } from "node:http";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { database } from "./database.mjs";

export async function journalBackend(t, { legacyTools = false } = {}) {
  const { db, owner, session, migrate } = await database(t);
  await migrate("202612290004_catalog");
  await migrate("202612290005_avif");
  await migrate("202612290006_history");
  if (!legacyTools) await migrate("202612290007_move_tool");
  await migrate("202612300008_prompt_day");
  await migrate("202612300009_move_entry");
  await migrate("202612300010_journal_view");
  await db.exec(`insert into drawn.owner(user_id) values ('${owner}')`);
  const email = "test@example.com";
  const password = randomUUID();
  const token = randomUUID();
  const files = new Map();
  const server = createServer(async (req, res) => {
    const route = req.url.split("?")[0];
    const authorized = req.headers.authorization === "Bearer " + token;
    res.setHeader("Content-Type", "application/json");
    const json = (data, status = 200) => {
      res.writeHead(status);
      res.end(JSON.stringify(data));
    };
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      const body =
        req.headers["content-type"]?.includes("application/json") &&
        bytes.length
          ? JSON.parse(bytes)
          : {};
      if (route === "/auth/v1/token") {
        if (body.email !== email || body.password !== password)
          return json({ message: "Invalid credentials" }, 400);
        await db.exec(
          `insert into auth.sessions values ('${session}','${owner}') on conflict do nothing`,
        );
        return json({
          user: { id: owner, email },
          access_token: token,
          refresh_token: "unused",
          expires_in: 3600,
          token_type: "bearer",
        });
      }
      if (route === "/auth/v1/logout" && authorized) {
        await db.exec("delete from auth.sessions");
        return json({});
      }
      if (route.startsWith("/rest/v1/rpc/")) {
        if (legacyTools && route.endsWith("/move_tool"))
          return json({ code: "PGRST202", message: "Unknown function" }, 404);
        const result = await db.transaction(async (tx) => {
          await tx.exec(
            authorized
              ? `set local role authenticated;set local test.uid='${owner}';set local test.session='${session}'`
              : "set local role anon; set local test.uid='00000000-0000-0000-0000-000000000000'",
          );
          if (route.endsWith("/journal_view"))
            return tx.query(
              "select public.journal_view($1,$2,$3,$4) as result",
              [
                body.view_name,
                body.requested_page,
                body.selected_day,
                body.source_day,
              ],
            );
          if (route.endsWith("/journal_snapshot"))
            return tx.query("select public.journal_snapshot() as result");
          if (route.endsWith("/move_tool"))
            return tx.query("select public.move_tool($1,$2,$3) as result", [
              body.tool,
              body.target,
              body.archive,
            ]);
          if (route.endsWith("/manage_tool"))
            return tx.query("select public.manage_tool($1,$2,$3) as result", [
              body.tool,
              body.operation,
              body.new_name,
            ]);
          if (route.endsWith("/import_journal_entry"))
            return tx.query(
              "select public.import_journal_entry($1) as result",
              [JSON.stringify(body.payload)],
            );
          if (route.endsWith("/save_journal_entry"))
            return tx.query(
              "select public.save_journal_entry($1,$2) as result",
              [JSON.stringify(body.payload), body.expected],
            );
          throw new Error("Unexpected RPC");
        });
        return json(result.rows[0].result ?? null);
      }
      const staging = "/storage/v1/object/upload/sign/drawn-today/";
      if (route.startsWith(staging)) {
        if (req.method === "POST" && authorized)
          return json({
            url: route.slice("/storage/v1".length) + "?token=upload",
          });
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Access-Control-Allow-Methods", "PUT");
        res.setHeader("Access-Control-Allow-Headers", "content-type");
        if (req.method === "OPTIONS") return json({});
        if (req.method === "PUT" && req.url.endsWith("?token=upload")) {
          files.set(route.slice(staging.length), {
            bytes,
            type: req.headers["content-type"],
          });
          return json({});
        }
      }
      if (
        req.method === "DELETE" &&
        authorized &&
        route === "/storage/v1/object/drawn-today"
      ) {
        for (const path of body.prefixes) files.delete(path);
        return json([]);
      }
      const prefix = "/storage/v1/object/drawn-today/";
      if (route.startsWith(prefix)) {
        const name = route.slice(prefix.length);
        if (authorized && req.method === "POST") {
          await db.query(
            "insert into storage.objects values ('drawn-today',$1)",
            [name],
          );
          files.set(name, { bytes, type: req.headers["content-type"] });
          return json({ Key: name });
        }
        if (req.method === "GET" && files.has(name)) {
          const file = files.get(name);
          res.setHeader("Content-Type", file.type);
          return res.end(file.bytes);
        }
      }
      return json({ message: "missing" }, 404);
    } catch (error) {
      return json({ message: error.message, code: error.code }, 400);
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return {
    db,
    email,
    password,
    env: {
      ...process.env,
      NODE_ENV: "production",
      SUPABASE_URL: "http://127.0.0.1:" + server.address().port,
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    },
  };
}
