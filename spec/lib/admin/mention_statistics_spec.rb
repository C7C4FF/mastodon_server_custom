# frozen_string_literal: true

require 'rails_helper'

RSpec.describe Admin::MentionStatistics do
  subject(:statistics) { described_class.for_account(account) }

  let(:account) { Fabricate(:account) }
  let(:alice) { Fabricate(:account) }
  let(:bob) { Fabricate(:account, domain: 'remote.example') }

  def mention(from, to, **attributes)
    Fabricate(:mention, account: to, status: Fabricate(:status, account: from, **attributes))
  end

  it 'counts both directions, includes non-DM visibility levels, and sorts by total' do
    %i(public unlisted private limited).each do |visibility|
      mention(account, alice, visibility: visibility)
      mention(alice, account, visibility: visibility)
    end
    mention(bob, account)

    expect(statistics.map { |row| [row.id, row.sent_count, row.received_count, row.total_count] })
      .to eq([[alice.id, 4, 4, 8], [bob.id, 0, 1, 1]])
  end

  it 'excludes DMs in both directions, deleted posts, boosts, silent mentions, self-mentions, and unrelated mentions' do
    mention(account, alice, visibility: :direct)
    mention(alice, account, visibility: :direct)
    mention(account, alice, deleted_at: Time.current)
    mention(alice, account, deleted_at: Time.current)
    mention(account, alice, reblog: Fabricate(:status))
    mention(account, alice).update!(silent: true)
    mention(alice, account).update!(silent: true)
    mention(account, account)
    mention(alice, bob)

    expect(statistics).to be_empty
  end

  it 'counts each recipient of a multi-recipient post independently' do
    status = Fabricate(:status, account: account)
    Fabricate(:mention, account: alice, status: status)
    Fabricate(:mention, account: bob, status: status)

    expect(statistics.map { |row| [row.id, row.sent_count, row.received_count, row.total_count] })
      .to eq([[alice.id, 1, 0, 1], [bob.id, 1, 0, 1]])
  end

  it 'reflects edits and deletions without a separate counter' do
    sent = mention(account, alice)
    received = mention(alice, account)
    sent.update!(silent: true)
    received.status.discard

    expect(statistics).to be_empty
  end
end
