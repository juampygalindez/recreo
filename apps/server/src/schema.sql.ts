/** Append only. A migration that ran anywhere is never edited. */
export const MIGRATIONS: { name: string; sql: string }[] = [
  {
    name: '001_sync',
    sql: `
      -- One lock and one counter per account: teachers never wait for each other.
      create table sync_account (
        id text primary key references "user"(id) on delete cascade,
        seq bigint not null default 0,
        rows int not null default 0,
        photo_day date,
        photos int not null default 0
      );
      -- d is null when the row was deleted, so other devices learn about it.
      create table sync_row (
        account text not null references sync_account(id) on delete cascade,
        c text not null,
        id text not null,
        d jsonb,
        at bigint not null,
        seq bigint not null,
        primary key (account, c, id)
      ) partition by hash (account);
      create index sync_row_changes on sync_row (account, seq);
      do $$ begin
        for i in 0..15 loop
          execute format('create table sync_row_%s partition of sync_row for values with (modulus 16, remainder %s)', i, i);
        end loop;
      end $$;`,
  },
];
