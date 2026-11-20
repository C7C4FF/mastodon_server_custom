# frozen_string_literal: true

class Admin::MentionStatisticsController < Admin::BaseController
  def index
    authorize :settings, :show?

    if params[:query].present?
      username, domain = params[:query].to_s.strip.delete_prefix('@').split('@', 2)
      @accounts = AccountFilter.new(username: username, by_domain: domain).results.reorder(username: :asc, domain: :asc, id: :asc).page(params[:search_page]).per(10)
    end

    return if params[:account_id].blank?

    @account = Account.find(params[:account_id])
    @statistics = Admin::MentionStatistics.for_account(@account).page(params[:page]).per(20)
  end
end
