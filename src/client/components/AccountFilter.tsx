import type { AccountConfig, Platform } from "../../shared/types";

type AccountFilterProps = {
  accounts: AccountConfig[];
  platform: Platform | "all";
  accountId?: string;
  onPlatformChange: (platform: Platform | "all") => void;
  onAccountChange: (accountId?: string) => void;
};

export function AccountFilter({
  accounts,
  platform,
  accountId,
  onPlatformChange,
  onAccountChange
}: AccountFilterProps) {
  const visibleAccounts = accounts.filter((account) => platform === "all" || account.platform === platform);

  return (
    <div className="filter-grid" aria-label="Timeline filters">
      <label className="field">
        <span>Platform</span>
        <select
          aria-label="Platform"
          value={platform}
          onChange={(event) => {
            onPlatformChange(event.target.value as Platform | "all");
            onAccountChange(undefined);
          }}
        >
          <option value="all">All platforms</option>
          <option value="weibo">Weibo</option>
          <option value="x">X</option>
        </select>
      </label>

      <label className="field">
        <span>Account</span>
        <select
          aria-label="Account"
          value={accountId ?? ""}
          onChange={(event) => onAccountChange(event.target.value || undefined)}
        >
          <option value="">All accounts</option>
          {visibleAccounts.map((account) => (
            <option key={account.id} value={account.id}>
              {account.displayName} ({account.platform})
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
