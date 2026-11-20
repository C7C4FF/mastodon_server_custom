# frozen_string_literal: true

class Admin::MentionStatistics
  def self.for_account(account)
    counts = Mention.sanitize_sql_array([<<~SQL.squish, { account_id: account.id, direct: Status.visibilities[:direct] }])
      SELECT
        CASE WHEN statuses.account_id = :account_id THEN mentions.account_id ELSE statuses.account_id END AS account_id,
        COUNT(*) FILTER (WHERE statuses.account_id = :account_id) AS sent_count,
        COUNT(*) FILTER (WHERE mentions.account_id = :account_id) AS received_count,
        COUNT(*) AS total_count
      FROM mentions
      INNER JOIN statuses ON statuses.id = mentions.status_id
      WHERE mentions.silent = FALSE
        AND statuses.deleted_at IS NULL
        AND statuses.reblog_of_id IS NULL
        AND statuses.visibility != :direct
        AND mentions.account_id != statuses.account_id
        AND (statuses.account_id = :account_id OR mentions.account_id = :account_id)
      GROUP BY 1
    SQL

    Account
      .joins("INNER JOIN (#{counts}) mention_statistics ON mention_statistics.account_id = accounts.id")
      .select('accounts.*', 'mention_statistics.sent_count', 'mention_statistics.received_count', 'mention_statistics.total_count')
      .reorder('mention_statistics.total_count DESC', 'accounts.id ASC')
  end
end
