# frozen_string_literal: true

require 'rails_helper'

RSpec.describe 'Admin Settings Branding Assets' do
  context 'when signed in as an admin' do
    before { sign_in Fabricate(:admin_user) }

    it 'renders and saves independent mention colors for both schemes' do
      get admin_settings_branding_assets_path

      expect(response).to have_http_status(200)
      expect(response.body).to include('form_admin_settings[branding_color_mention]', 'form_admin_settings[branding_color_mention_light]')

      put admin_settings_branding_assets_path, params: {
        form_admin_settings: {
          branding_color_mention: '#abcdef',
          branding_color_mention_light: '#123456',
        },
      }

      expect(response).to redirect_to(admin_settings_branding_assets_path)
      expect(Setting.branding_color_mention).to eq('#abcdef')
      expect(Setting.branding_color_mention_light).to eq('#123456')
    end

    it 'rejects invalid mention colors' do
      put admin_settings_branding_assets_path, params: {
        form_admin_settings: { branding_color_mention: 'invalid' },
      }

      expect(response).to have_http_status(200)
      expect(Setting.branding_color_mention).to eq(CustomBrandingTheme::DEFAULTS[:branding_color_mention])
    end
  end

  context 'when the user can manage settings but not branding assets' do
    let(:role) { Fabricate(:user_role, permissions: UserRole::FLAGS[:manage_settings]) }

    before { sign_in Fabricate(:user, role: role) }

    it 'allows other settings but denies direct access to branding assets' do
      get admin_settings_branding_path

      expect(response).to have_http_status(200)

      get admin_settings_branding_assets_path

      expect(response).to have_http_status(403)
    end
  end
end
