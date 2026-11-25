import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { as, freshDb } from './db.ts';

const founder = { email: 'mara@mentat.test', sub: 'b0000000-0000-4000-8000-000000000002' };
const member = { email: 'iris@mentat.test', sub: 'b0000000-0000-4000-8000-000000000006' };
const stranger = { email: 'someone@elsewhere.test', sub: '00000000-0000-4000-8000-0000000000ff' };

let db: PGlite;
beforeAll(async () => {
  db = await freshDb();
}, 30_000);

const count = async (who: Parameters<typeof as>[1], sql: string): Promise<number> =>
  Number((await as<{ n: number }>(db, who, `select count(*)::int n from (${sql}) x`))[0]?.n);

describe('foundation access rules', () => {
  it('lets a founder see every item, space and dependency', async () => {
    expect(await count(founder, 'select 1 from items')).toBe(56);
    expect(await count(founder, 'select 1 from spaces')).toBe(2);
    expect(await count(founder, 'select 1 from deps')).toBe(44);
  });

  it('shows a member only the tech space, without founders-only items', async () => {
    const rows = await as<{ title: string; space: string; founders_only: boolean }>(
      db,
      member,
      'select i.title, s.key space, i.founders_only from items i join spaces s on s.id = i.space_id',
    );
    expect(rows.length).toBeGreaterThan(20);
    expect(rows.every((r) => r.space === 'tech' && !r.founders_only)).toBe(true);
    expect(rows.map((r) => r.title)).not.toContain('Salary bands for the first five hires');
    expect(await count(member, 'select 1 from spaces')).toBe(1);
  });

  it('hides a dependency whose other end the member cannot see', async () => {
    // "Send letter of intent to first partner" (company) depends on "v0.3 shipped" (tech).
    const founderDeps = await count(
      founder,
      "select 1 from deps d join items i on i.id = d.from_id where i.title = 'v0.3 shipped'",
    );
    const memberDeps = await count(
      member,
      "select 1 from deps d join items i on i.id = d.from_id where i.title = 'v0.3 shipped'",
    );
    expect(founderDeps).toBe(1);
    expect(memberDeps).toBe(0);
  });

  it('gives nothing to someone not on the list, or to an anonymous caller', async () => {
    expect(await count(stranger, 'select 1 from items')).toBe(0);
    expect(await count(stranger, 'select 1 from members')).toBe(0);
    await expect(as(db, null, 'select 1 from items')).rejects.toThrow(/permission denied/);
  });

  it('refuses a member writing into the company space or creating a founders-only item', async () => {
    const company = "(select id from spaces where key = 'company')";
    await expect(
      as(db, member, `insert into items (kind, title, space_id) values ('task', 'x', ${company})`),
    ).rejects.toThrow(/row-level security/);
    const tech = (await as<{ id: string }>(db, founder, "select id from spaces where key = 'tech'"))[0]!.id;
    await expect(
      as(
        db,
        member,
        `insert into items (kind, title, space_id, founders_only) values ('task', 'x', $1, true)`,
        [tech],
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('lets a member add work in their space and gives it a new key', async () => {
    const tech = (await as<{ id: string }>(db, founder, "select id from spaces where key = 'tech'"))[0]!.id;
    const [row] = await as<{ key: string; created_by: string }>(
      db,
      member,
      `insert into items (kind, title, space_id) values ('task', 'Try the new terrain shader', $1) returning key, created_by`,
      [tech],
    );
    // Keys are unique and increasing; refused inserts earlier in this file consume numbers, so gaps are normal.
    expect(Number(row?.key.replace('MNT-', ''))).toBeGreaterThan(56);
    expect(row?.created_by).toBe('a0000000-0000-4000-8000-000000000005');
  });

  it('never deletes items, and refuses a dependency on oneself', async () => {
    await expect(as(db, founder, 'delete from items')).rejects.toThrow(/permission denied/);
    const id = (await as<{ id: string }>(db, founder, 'select id from items limit 1'))[0]!.id;
    await expect(as(db, founder, 'insert into deps (from_id, to_id) values ($1, $1)', [id])).rejects.toThrow(
      /dep_not_self/,
    );
  });

  it('links an invited person to their auth user on first sign-in', async () => {
    await db.exec(`update members set user_id = null where email = 'jonah@mentat.test'`);
    const sub = 'b0000000-0000-4000-8000-000000000008';
    const [r] = await as<{ m: string }>(
      db,
      { email: 'jonah@mentat.test', sub },
      'select claim_membership() m',
    );
    expect(r?.m).toBe('a0000000-0000-4000-8000-000000000007');
    const u = await db.query<{ user_id: string }>(
      `select user_id from members where email = 'jonah@mentat.test'`,
    );
    expect(u.rows[0]?.user_id).toBe(sub);
  });
});
