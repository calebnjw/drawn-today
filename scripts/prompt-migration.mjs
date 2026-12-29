import prompts from "../src/prompts.json" with { type: "json" };

// Generate the initial migration once. Later changes belong in new migrations.
console.log(`-- Generated from src/prompts.json by scripts/prompt-migration.mjs.
insert into public.prompts (subject) values
${prompts.map((p) => "  ('" + p.replaceAll("'", "''") + "')").join(",\n")};

-- Preserve the existing rotation through setup, including the first local entry.
insert into public.daily_prompts (day, prompt_id, subject, cycle)
select date '2026-12-28' + n, p.id, p.subject, n / 365
from generate_series(0, greatest(0, drawn.today() - date '2026-12-28')) n
join public.prompts p on p.id = 1 + n % 365;`);
