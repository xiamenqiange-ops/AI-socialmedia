import type { AppDatabase } from "./database";

export function ensureSchema(db: AppDatabase): void {
  db.exec(`
    create table if not exists accounts (
      id text primary key,
      platform text not null,
      source_id text not null,
      handle text not null,
      display_name text not null,
      enabled integer not null,
      schedule_type text not null,
      schedule_value text not null,
      created_at text not null,
      updated_at text not null
    );

    create table if not exists collection_runs (
      id text primary key,
      account_id text not null,
      started_at text not null,
      finished_at text,
      status text not null,
      items_seen integer not null default 0,
      items_inserted integer not null default 0,
      items_updated integer not null default 0,
      error_message text,
      foreign key (account_id) references accounts(id)
    );

    create table if not exists posts (
      id text primary key,
      platform text not null,
      account_id text not null,
      source_post_id text,
      canonical_url text,
      published_at text not null,
      collected_at text not null,
      author_name text not null,
      author_handle text not null,
      text text not null,
      content_format text not null default 'plain',
      quote_text text,
      quote_url text,
      repost_url text,
      raw_json text not null,
      created_at text not null,
      updated_at text not null,
      foreign key (account_id) references accounts(id)
    );

    create unique index if not exists posts_source_id_unique
      on posts(platform, source_post_id)
      where source_post_id is not null;

    create unique index if not exists posts_canonical_url_unique
      on posts(platform, canonical_url)
      where source_post_id is null and canonical_url is not null;

    create table if not exists post_media (
      id text primary key,
      post_id text not null,
      media_type text not null,
      url text not null,
      preview_url text,
      alt_text text,
      sort_order integer not null,
      foreign key (post_id) references posts(id) on delete cascade
    );
  `);
}
