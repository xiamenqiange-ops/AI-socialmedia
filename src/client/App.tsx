import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Clock3 } from "lucide-react";
import { exportUrl, fetchAccounts, fetchPosts, fetchRuns, runCollection } from "./api";
import { AccountFilter } from "./components/AccountFilter";
import { PostCard } from "./components/PostCard";
import { PostDetail } from "./components/PostDetail";
import { TimelineToolbar } from "./components/TimelineToolbar";
import type { AccountConfig, CollectionRun, Platform, SortOrder, TimelineFilters, TimelinePost } from "../shared/types";
import "./styles.css";

const DEFAULT_FILTERS: TimelineFilters = {
  platform: "all",
  query: "",
  sort: "newest"
};

export default function App() {
  const [accounts, setAccounts] = useState<AccountConfig[]>([]);
  const [posts, setPosts] = useState<TimelinePost[]>([]);
  const [runs, setRuns] = useState<CollectionRun[]>([]);
  const [selectedPost, setSelectedPost] = useState<TimelinePost>();
  const [filters, setFilters] = useState<TimelineFilters>(DEFAULT_FILTERS);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string>();
  const detailReturnFocusRef = useRef<HTMLElement | null>(null);

  const accountById = useMemo(() => new Map(accounts.map((account) => [account.id, account])), [accounts]);
  const selectedAccount = selectedPost ? accountById.get(selectedPost.accountId) : undefined;

  const loadPosts = useCallback(async (nextFilters: TimelineFilters) => {
    const nextPosts = await fetchPosts(nextFilters);
    setPosts(nextPosts);
  }, []);

  useEffect(() => {
    let active = true;

    async function loadInitialData() {
      setError(undefined);
      try {
        const [nextAccounts, nextRuns] = await Promise.all([
          fetchAccounts(),
          fetchRuns()
        ]);
        if (!active) return;
        setAccounts(nextAccounts);
        setRuns(nextRuns);
      } catch (cause) {
        if (active) setError(getErrorMessage(cause));
      }
    }

    void loadInitialData();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function reloadFilteredPosts() {
      setIsLoading(true);
      setError(undefined);
      try {
        const nextPosts = await fetchPosts(filters);
        if (active) setPosts(nextPosts);
      } catch (cause) {
        if (active) setError(getErrorMessage(cause));
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void reloadFilteredPosts();
    return () => {
      active = false;
    };
  }, [filters]);

  async function handleRefresh() {
    setIsRefreshing(true);
    setError(undefined);
    try {
      const nextRuns = await runCollection();
      setRuns(nextRuns);
      await loadPosts(filters);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setIsRefreshing(false);
    }
  }

  function updateFilters(patch: Partial<TimelineFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
  }

  function openDetail(post: TimelinePost, returnFocusTarget: HTMLElement) {
    detailReturnFocusRef.current = returnFocusTarget;
    setSelectedPost(post);
  }

  function closeDetail() {
    setSelectedPost(undefined);
    detailReturnFocusRef.current?.focus();
    detailReturnFocusRef.current = null;
  }

  const latestRun = runs[0];

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Collector console</p>
          <h1>Social Timeline</h1>
        </div>
        <div className="run-summary">
          <Clock3 aria-hidden="true" size={17} />
          {latestRun ? (
            <span>
              Last run {latestRun.status} · {latestRun.itemsInserted} new · {latestRun.itemsUpdated} updated
            </span>
          ) : (
            <span>No collection runs yet</span>
          )}
        </div>
      </header>

      <section className="control-panel" aria-label="Timeline controls">
        <AccountFilter
          accounts={accounts}
          platform={filters.platform}
          accountId={filters.accountId}
          onPlatformChange={(platform: Platform | "all") => updateFilters({ platform, accountId: undefined })}
          onAccountChange={(accountId) => updateFilters({ accountId })}
        />
        <TimelineToolbar
          query={filters.query}
          sort={filters.sort}
          markdownUrl={exportUrl(filters, "markdown")}
          htmlUrl={exportUrl(filters, "html")}
          isRefreshing={isRefreshing}
          onQueryChange={(query) => updateFilters({ query })}
          onSortChange={(sort: SortOrder) => updateFilters({ sort })}
          onRefresh={handleRefresh}
        />
      </section>

      {error ? (
        <div className="state-banner state-banner--error" role="alert">
          <AlertCircle aria-hidden="true" size={18} />
          {error}
        </div>
      ) : null}

      <section className="timeline" aria-label="Timeline posts">
        {isLoading ? (
          <div className="state-banner">Loading timeline...</div>
        ) : posts.length ? (
          posts.map((post) => (
            <PostCard key={post.id} post={post} account={accountById.get(post.accountId)} onOpen={openDetail} />
          ))
        ) : (
          <div className="empty-state">
            <h2>No posts found</h2>
            <p>Adjust filters or run a manual update to collect more timeline items.</p>
          </div>
        )}
      </section>

      {selectedPost ? (
        <PostDetail post={selectedPost} account={selectedAccount} onClose={closeDetail} />
      ) : null}
    </main>
  );
}

function getErrorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : "Something went wrong while loading the timeline.";
}
