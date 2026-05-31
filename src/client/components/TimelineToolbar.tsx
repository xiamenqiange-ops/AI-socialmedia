import { Download, RefreshCw, Search } from "lucide-react";
import type { SortOrder } from "../../shared/types";

type TimelineToolbarProps = {
  query: string;
  sort: SortOrder;
  markdownUrl: string;
  htmlUrl: string;
  isRefreshing: boolean;
  onQueryChange: (query: string) => void;
  onSortChange: (sort: SortOrder) => void;
  onRefresh: () => void;
};

export function TimelineToolbar({
  query,
  sort,
  markdownUrl,
  htmlUrl,
  isRefreshing,
  onQueryChange,
  onSortChange,
  onRefresh
}: TimelineToolbarProps) {
  return (
    <div className="toolbar">
      <label className="field search-field">
        <span>Search</span>
        <div className="input-with-icon">
          <Search aria-hidden="true" size={17} />
          <input
            aria-label="Search"
            type="search"
            value={query}
            placeholder="Search text, links, authors"
            onChange={(event) => onQueryChange(event.target.value)}
          />
        </div>
      </label>

      <label className="field sort-field">
        <span>Sort</span>
        <select aria-label="Sort order" value={sort} onChange={(event) => onSortChange(event.target.value as SortOrder)}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </select>
      </label>

      <button className="button primary" type="button" onClick={onRefresh} disabled={isRefreshing}>
        <RefreshCw aria-hidden="true" size={17} />
        {isRefreshing ? "Updating" : "Update now"}
      </button>

      <div className="export-actions" aria-label="Export timeline">
        <a className="button secondary" href={markdownUrl}>
          <Download aria-hidden="true" size={17} />
          Export markdown
        </a>
        <a className="button secondary" href={htmlUrl}>
          <Download aria-hidden="true" size={17} />
          Export HTML
        </a>
      </div>
    </div>
  );
}
