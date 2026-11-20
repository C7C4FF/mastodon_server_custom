# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Scheduled Statuses' do
  include_context 'with API authentication'

  describe 'managing reservations' do
    let(:scopes) { 'read:statuses write:statuses' }
    let!(:scheduled_status) { Fabricate(:scheduled_status, account: user.account) }

    it 'allows cancelling an owned reservation' do
      expect { delete api_v1_scheduled_status_path(scheduled_status), headers: headers }
        .to change(ScheduledStatus, :count).by(-1)

      expect(response).to have_http_status(200)
    end

    it 'does not allow cancelling another account reservation' do
      other = Fabricate(:scheduled_status)

      expect { delete api_v1_scheduled_status_path(other), headers: headers }
        .to_not change(ScheduledStatus, :count)

      expect(response).to have_http_status(404)
    end

    it 'does not allow selecting an account outside the switchable session' do
      get api_v1_scheduled_statuses_path(account_id: Fabricate(:account).id), headers: headers

      expect(response).to have_http_status(404)
    end

    context 'with a switchable account' do
      let(:other_user) { Fabricate(:user) }
      let!(:other_reservation) { Fabricate(:scheduled_status, account: other_user.account) }

      before { sign_in_with_switchable_account(user, other_user) }

      it 'lists and cancels only the selected account reservations' do
        get api_v1_scheduled_statuses_path(account_id: other_user.account_id), headers: headers

        expect(response).to have_http_status(200)
        expect(response.parsed_body.pluck(:id)).to eq([other_reservation.id.to_s])

        delete api_v1_scheduled_status_path(other_reservation, account_id: other_user.account_id), headers: headers

        expect(response).to have_http_status(200)
        expect(ScheduledStatus.exists?(other_reservation.id)).to be false
        expect(ScheduledStatus.exists?(scheduled_status.id)).to be true
      end

      it 'rejects a disabled switchable account' do
        other_user.update!(disabled: true)

        get api_v1_scheduled_statuses_path(account_id: other_user.account_id), headers: headers

        expect(response).to have_http_status(403)
      end
    end
  end

  describe 'GET /api/v1/scheduled_statuses' do
    context 'when not authorized' do
      it 'returns http unauthorized' do
        get api_v1_scheduled_statuses_path

        expect(response)
          .to have_http_status(401)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end

    context 'with wrong scope' do
      before do
        get api_v1_scheduled_statuses_path, headers: headers
      end

      it_behaves_like 'forbidden for wrong scope', 'write write:statuses'
    end

    context 'with an application token' do
      let(:token) { Fabricate(:accessible_access_token, resource_owner_id: nil, scopes: 'read:statuses') }

      it 'returns http unprocessable entity' do
        get api_v1_scheduled_statuses_path, headers: headers

        expect(response)
          .to have_http_status(422)
        expect(response.content_type)
          .to start_with('application/json')
      end
    end

    context 'with correct scope' do
      let(:scopes) { 'read:statuses' }

      context 'without scheduled statuses' do
        it 'returns http success without json' do
          get api_v1_scheduled_statuses_path, headers: headers

          expect(response)
            .to have_http_status(200)
          expect(response.content_type)
            .to start_with('application/json')

          expect(response.parsed_body)
            .to_not be_present
        end
      end

      context 'with scheduled statuses' do
        let!(:scheduled_status) { Fabricate(:scheduled_status, account: user.account) }

        it 'returns http success and status json' do
          get api_v1_scheduled_statuses_path, headers: headers

          expect(response)
            .to have_http_status(200)
          expect(response.content_type)
            .to start_with('application/json')

          expect(response.parsed_body)
            .to be_present
            .and have_attributes(
              first: include(id: scheduled_status.id.to_s)
            )
        end
      end
    end
  end
end
