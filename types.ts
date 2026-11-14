export type UserRole = 'admin' | 'member' | 'public';

export type MediaType = 'short_video' | 'long_video' | 'image';

export interface User {
  id: number;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  avatar: string;
  bio?: string;
  specialty?: string;
  gear?: string;
  subscribers_count: number;
  organization_id?: number;
}

export interface Post {
  id: number;
  user_id: number;
  title: string;
  description: string;
  media_type: MediaType;
  media_url: string;
  thumbnail_url: string;
  duration_seconds: number;
  category: string;
  tags?: string[];
  views: number;
  likes_count: number;
  created_at: string;
  creator_name: string;
  creator_username: string;
  creator_avatar: string;
  creator_specialty?: string;
  creator_subscribers: number;
  is_liked?: boolean;
  is_saved?: boolean;
}

export interface Comment {
  id: number;
  post_id: number;
  user_id: number;
  author_name: string;
  author_avatar: string;
  comment_text: string;
  created_at: string;
}

export interface CountryPaymentMethod {
  method_code: string;
  method_label: string;
  provider_type: 'mobile_money' | 'card' | 'bank_transfer' | 'digital_wallet';
  icon_emoji: string;
  currency: string;
  fee_percentage: number;
  instructions: string;
}

export interface Country {
  id: number;
  country_name: string;
  iso_alpha2: string;
  currency_code: string;
  calling_code: string;
  flag_emoji: string;
  payment_methods: CountryPaymentMethod[];
}

export type CampaignStatus = 'pending_review' | 'active' | 'paused' | 'expired';

export interface AdCampaign {
  id: number;
  advertiser_user_id?: number;
  advertiser_type: 'personal' | 'business';
  business_name?: string;
  contact_name: string;
  advertiser_email: string;
  advertiser_phone: string;
  product_name: string;
  campaign_title: string;
  campaign_description: string;
  destination_url: string;
  image_url: string;
  country_id: number;
  country_name: string;
  duration_weeks: number;
  rate_per_week: number; // $300.00
  total_amount: number;
  payment_method_code: string;
  transaction_ref: string;
  approval_status: 'pending_review' | 'approved' | 'rejected';
  campaign_status: CampaignStatus;
  impressions_count: number;
  clicks_count: number;
  start_date: string;
  end_date: string;
  created_at: string;
}

export interface RevenueLedgerEvent {
  id: number;
  event_uuid: string;
  creator_id: number;
  content_type: 'long_video' | 'short_video' | 'super_chat' | 'super_thanks' | 'channel_membership';
  source_id?: number;
  gross_amount: number;
  creator_share_percentage: number;
  net_creator_amount: number;
  platform_amount: number;
  currency: string;
  status: 'credited' | 'settled' | 'reversed';
  created_at: string;
}

export interface PayoutRequest {
  id: number;
  request_ref: string;
  creator_id: number;
  creator_name: string;
  amount: number;
  currency: string;
  status: 'requested' | 'completed' | 'rejected';
  payout_account_details: string;
  admin_notes?: string;
  requested_at: string;
  disbursed_at?: string;
}

export interface CreatorMonetizationOverview {
  status: 'not_applied' | 'pending_review' | 'approved';
  is_approved: boolean;
  requirements: {
    min_subscribers: number;
    min_watch_hours: number;
    min_shorts_views: number;
  };
  metrics: {
    current_subscribers: number;
    current_watch_hours: number;
    current_shorts_views: number;
  };
  earnings: {
    confirmed_earnings: number;
    available_payout: number;
    total_paid_out: number;
  };
  revenue_by_stream: {
    long_video: number;
    short_video: number;
    super_chat: number;
    super_thanks: number;
    channel_membership: number;
  };
  ledger_events: RevenueLedgerEvent[];
  payout_history: PayoutRequest[];
}

export interface LiveStreamMessage {
  id: string;
  author_name: string;
  author_avatar?: string;
  role: UserRole;
  text: string;
  timestamp: string;
}

export interface SuperChatDonation {
  id: string;
  author_name: string;
  amount: number;
  color_tier: 'blue' | 'green' | 'gold' | 'orange' | 'magenta';
  message: string;
  timestamp: string;
  expires_at?: number;
}

export interface FinancialAuditLog {
  id: number;
  admin_name: string;
  action: string;
  target_type: string;
  target_id: string | number;
  metadata: string;
  ip_address: string;
  created_at: string;
}
