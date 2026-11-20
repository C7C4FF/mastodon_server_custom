# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Admin Mention Statistics' do
  describe 'GET /admin/mention_statistics' do
    context 'when not signed in' do
      it 'denies access' do
        get admin_mention_statistics_path

        expect(response).to have_http_status(403)
      end
    end

    %i(user moderator_user).each do |user_type|
      context "when signed in as #{user_type}" do
        before { sign_in Fabricate(user_type) }

        it 'denies access even with a selected account' do
          get admin_mention_statistics_path(account_id: Fabricate(:account).id)

          expect(response).to have_http_status(403)
        end
      end
    end

    context 'when a custom role can manage settings' do
      before { sign_in Fabricate(:user, role: Fabricate(:user_role, permissions: UserRole::FLAGS[:manage_settings])) }

      it 'allows access using the existing administration permission' do
        get admin_mention_statistics_path

        expect(response).to have_http_status(200)
      end
    end

    %i(admin_user owner_user).each do |user_type|
      context "when signed in as #{user_type}" do
        before { sign_in Fabricate(user_type) }

        it 'shows the selection prompt and navigation entry after server settings' do
          get admin_mention_statistics_path

          expect(response).to have_http_status(200)
          expect(response.parsed_body.text).to include(I18n.t('admin.mention_statistics.select_prompt'))
          expect(response.parsed_body.css('a').pluck('href'))
            .to include(admin_settings_path, admin_mention_statistics_path)
          expect(response.body.index("href=\"#{admin_settings_path}\""))
            .to be < response.body.index("href=\"#{admin_mention_statistics_path}\"")
        end
      end
    end

    context 'when signed in as an admin' do
      before { sign_in Fabricate(:admin_user) }

      it 'searches local accounts by username' do
        account = Fabricate(:account, username: 'mentionsearch')
        get admin_mention_statistics_path(query: '@mentionsearch')

        expect(response.parsed_body.css('a').pluck('href')).to include(admin_mention_statistics_path(account_id: account.id))
      end

      it 'searches remote accounts by username and domain' do
        account = Fabricate(:account, username: 'mentionsearch', domain: 'remote.example')
        other = Fabricate(:account, username: 'mentionsearch', domain: 'other.example')
        get admin_mention_statistics_path(query: '@mentionsearch@remote.example')

        expect(response.parsed_body.css('a').pluck('href')).to include(admin_mention_statistics_path(account_id: account.id))
        expect(response.parsed_body.css('a').pluck('href')).to_not include(admin_mention_statistics_path(account_id: other.id))
      end

      it 'shows a message when no accounts match' do
        get admin_mention_statistics_path(query: 'nonexistentmentionaccount')

        expect(response.parsed_body.text).to include(I18n.t('admin.mention_statistics.no_accounts'))
      end

      it 'shows a message for an account with no mentions' do
        get admin_mention_statistics_path(account_id: Fabricate(:account).id)

        expect(response.parsed_body.text).to include(I18n.t('admin.mention_statistics.empty'))
      end

      it 'returns not found for a missing account' do
        get admin_mention_statistics_path(account_id: -1)

        expect(response).to have_http_status(404)
      end

      it 'renders counts and preserves the selected account across pages' do
        account = Fabricate(:account)
        status = Fabricate(:status, account: account, visibility: :private)
        Fabricate.times(21, :mention, status: status)

        get admin_mention_statistics_path(account_id: account.id)

        expect(response).to have_http_status(200)
        expect(response.parsed_body.css('tbody tr').size).to eq(20)
        expect(response.parsed_body.css('tbody tr').first.css('td').drop(1).map(&:text)).to eq(%w(1 0 1))
        expect(response.parsed_body.css('a').pluck('href')).to include(admin_mention_statistics_path(account_id: account.id, page: 2))

        get admin_mention_statistics_path(account_id: account.id, page: 2)

        expect(response.parsed_body.css('tbody tr').size).to eq(1)
      end
    end
  end
end
