export type View =
  | 'home'
  | 'discover'
  | 'messages'
  | 'wallet'
  | 'profile'
  | 'profile_detail'
  | 'room'
  | 'rankings'
  | 'pk'
  | 'svip'
  | 'frames'
  | 'store'
  | 'cp'
  | 'cp_ranking'
  | 'family'
  | 'admin'
  | 'recharge_event'
  | 'weekly_star'
  | 'room_target'
  | 'christmas_event';

export interface SvipFrameAsset {
  id: string;
  name: string;
  svipLevel: number;
  assetUrl: string;
  primaryColor: string;
  glowColor: string;
  animationStyle: string;
  isEnabled: boolean;
  sortOrder: number;
  unlocked?: boolean;
}

export interface MedalItem {
  id: string;
  title: string;
  icon: string;
  color: string;
  unlocked: boolean;
}

export interface TopRoomRanking {
  id: string;
  title: string;
  category: string;
  country: string;
  cover_url: string;
  owner_name: string;
  owner_avatar: string;
  owner_svip?: number;
  owner_level?: number;
  total_heat: number;
  seated_count: number;
}

export interface CpStarPartner {
  id: string;
  uniqueUid: string;
  username: string;
  avatarUrl: string;
  svipLevel: number;
  vipLevel: number;
  userLevel: number;
  equippedFrame: string;
  selectedFrameId: string;
  frameEquipped: boolean;
}

export interface CpStarCoupleEntry {
  rank: number;
  id: string;
  level: number;
  exp: number;
  weeklyScore: number;
  ringId: string;
  createdAt: string;
  userA: CpStarPartner;
  userB: CpStarPartner;
}

export interface CpStarRankingResponse {
  thisWeek: CpStarCoupleEntry[];
  lastWeek: CpStarCoupleEntry[];
  myRank: number | null;
  myCouple: CpStarCoupleEntry | null;
  nextResetAt: number;
}

export interface UserProfile {
  id: string;
  uniqueUid: string;
  originalUniqueUid?: string;
  firebaseUid?: string;
  username: string;
  phone?: string;
  email: string;
  avatarUrl: string;
  bio: string;
  country: string;
  language: string;
  role: 'user' | 'admin';
  vipLevel: number;
  svipLevel: number;
  svipPoints: number;
  userLevel: number;
  exp: number;
  coins: number;
  demoPoints?: number;
  diamonds: number;
  popularity: number;
  totalGiftSent?: number;
  cpPartnerFirebaseUid?: string;
  cpPartnerUniqueUid?: string;
  cpLevel?: number;
  cpExp?: number;
  cpRingId?: string;
  streakDays: number;
  lastCheckinDate: string;
  gender: string;
  age: number;
  equippedFrame: string;
  selectedFrameId?: string;
  frameStatus?: 'none' | 'equipped' | 'removed' | 'locked';
  frameEquipped?: boolean;
  equippedVehicle: string;
  nameColor?: string;
  familyId: string;
  familyName: string;
  familyCode: string;
  familyLevel: number;
  visitorsCount: number;
  cashBalance: number;
  lastSvipBonusDate: string;
  medals?: MedalItem[];
  isBanned: boolean;
  banReason?: string;
  bannedUntil?: number;
  banRemainingText?: string;
  createdAt: string;
  followersCount: number;
  followingCount: number;
  isFollowing?: boolean;
  friendStatus?: 'none' | 'pending' | 'sent' | 'accepted' | 'declined';
  entryShowOthers?: boolean;
  entryPlaySound?: boolean;
  entrySoundVolume?: number;
  superAdminBadge?: boolean;
  adminBadge?: boolean;
  coinSellerBadge?: boolean;
  sellerWhatsapp?: string;
  sellerOrders3d?: number;
  sellerCoins?: number;
  sellerAssignedTotal?: number;
  sellerFrozen?: boolean;
  sellerHasPassword?: boolean;
  sellerHideBalance?: boolean;
  selectedEntryId?: string;
  csBadgeUntil?: number;
  officialBadgeUntil?: number;
  guideBadgeUntil?: number;
  csBadgeActive?: boolean;
  officialBadgeActive?: boolean;
  guideBadgeActive?: boolean;
  equippedChatBubble?: string;
  equippedProfileTheme?: string;
  customGiftPrivilegeUntil?: number;
  hideOnlineVisitor?: boolean;
  customUidExpiresAt?: number;
  isCustomUid?: boolean;
  showcase?: UserProfileShowcase;
}

export interface UserProfileShowcaseFamily {
  id: string;
  name: string;
  code: string;
  level: number;
  avatarUrl: string;
  badgeColor: string;
  memberCount: number;
  maxMembers: number;
  role: 'Owner' | 'Admin' | 'Member';
}

export interface UserProfileShowcaseCp {
  id: string;
  level: number;
  exp: number;
  ringId: string;
  partnerId: string;
  partnerUsername: string;
  partnerUniqueUid: string;
  partnerAvatarUrl: string;
  partnerSvipLevel: number;
  partnerVipLevel?: number;
  partnerUserLevel?: number;
  partnerEquippedFrame?: string;
  partnerSelectedFrameId?: string;
  partnerFrameEquipped?: boolean;
}

export interface UserProfileShowcaseBestFriend {
  id: string;
  level: number;
  userId: string;
  username: string;
  uniqueUid: string;
  avatarUrl: string;
  svipLevel: number;
}

export interface UserProfileShowcaseVehicle {
  id: string;
  name: string;
  icon: string;
  previewUrl: string;
  stars: number;
  isEquipped?: boolean;
}

export interface UserProfileShowcaseFrame {
  id: string;
  name: string;
  assetUrl: string;
  svipLevel?: number;
  stars: number;
  isEquipped?: boolean;
}

export interface UserProfileShowcaseReceivedGift {
  giftId: string;
  name: string;
  icon: string;
  videoUrl?: string;
  count: number;
}

export interface UserProfileShowcase {
  family: UserProfileShowcaseFamily | null;
  cp: UserProfileShowcaseCp | null;
  bestFriends: UserProfileShowcaseBestFriend[];
  vehicles: UserProfileShowcaseVehicle[];
  frames: UserProfileShowcaseFrame[];
  receivedGifts: UserProfileShowcaseReceivedGift[];
}

export interface CompactUser {
  id: string;
  unique_uid: string;
  username: string;
  avatar_url: string;
  bio?: string;
  country?: string;
  language?: string;
  vip_level: number;
  svip_level?: number;
  equipped_frame?: string;
  selected_frame_id?: string;
  frame_equipped?: number;
  name_color?: string;
  user_level: number;
  popularity?: number;
  total_gifted?: number;
  super_admin_badge?: number;
  coin_seller_badge?: number;
  isOnline?: boolean;
}

export interface RoomSummary {
  id: string;
  title: string;
  category: string;
  country: string;
  language: string;
  coverUrl: string;
  ownerId: string;
  ownerUid?: string;
  ownerName: string;
  ownerAvatar: string;
  maxSeats: number;
  isFeatured: boolean;
  isPinned?: boolean;
  isOfficial?: boolean;
  pkActive: boolean;
  tags?: string[];
  announcement?: string;
  seatedCount: number;
  listenerCount: number;
}

export interface SeatUser {
  id: string;
  username: string;
  uniqueUid: string;
  avatarUrl: string;
  vipLevel: number;
  svipLevel: number;
  userLevel: number;
  equippedFrame?: string;
  selectedFrameId?: string;
  frameEquipped?: boolean;
  nameColor?: string;
  gender?: string;
  age?: number;
  bio?: string;
  familyName?: string;
  superAdminBadge?: boolean;
  adminBadge?: boolean;
  coinSellerBadge?: boolean;
  csBadgeActive?: boolean;
  officialBadgeActive?: boolean;
  guideBadgeActive?: boolean;
  cpPartnerId?: string;
  cpLevel?: number;
}

export interface RoomSeat {
  seatNumber: number;
  userId: string | null;
  isMuted: boolean;
  isLocked: boolean;
  user: SeatUser | null;
}

export interface RoomRole {
  userId: string;
  role: 'owner' | 'admin' | 'moderator';
  username: string;
  uniqueUid: string;
}

export interface RoomParticipant {
  id: string;
  unique_uid: string;
  username: string;
  avatar_url: string;
  user_level: number;
  svip_level: number;
  vip_level: number;
  equipped_frame?: string;
  selected_frame_id?: string;
  frame_equipped?: number;
  name_color?: string;
  super_admin_badge?: number;
  coin_seller_badge?: number;
  cs_badge_until?: number;
  official_badge_until?: number;
  guide_badge_until?: number;
  country?: string;
  isSeated: boolean;
  seatNumber: number | null;
  isMuted: boolean;
  roomRole: string | null;
}

export interface RoomMessage {
  id: string;
  roomId: string;
  userId: string;
  username: string;
  avatarUrl: string;
  vipLevel: number;
  svipLevel?: number;
  equippedFrame?: string;
  frameEquipped?: boolean;
  nameColor?: string;
  superAdminBadge?: boolean;
  coinSellerBadge?: boolean;
  csBadgeActive?: boolean;
  officialBadgeActive?: boolean;
  guideBadgeActive?: boolean;
  userLevel: number;
  message: string;
  type: 'text' | 'gift' | 'system';
  giftIcon: string;
  createdAt: string;
}

export interface RoomDetail {
  id: string;
  title: string;
  category: string;
  country: string;
  language: string;
  coverUrl: string;
  ownerId: string;
  ownerName: string;
  ownerAvatar: string;
  ownerUid: string;
  ownerSvip: number;
  ownerLevel: number;
  ownerFrame: string;
  ownerSelectedFrameId?: string;
  ownerFrameEquipped?: boolean;
  ownerNameColor?: string;
  ownerSuperAdminBadge?: boolean;
  ownerCoinSellerBadge?: boolean;
  familyName: string;
  familyLevel: number;
  maxSeats: number;
  announcement: string;
  hasPassword: boolean;
  chatPermission: 'anyone' | 'seated';
  micPermission: 'anyone' | 'invite';
  giftPermission?: 'anyone' | 'seated' | 'off';
  entryEffectsEnabled?: boolean;
  roomFrameId?: string;
  superMic: boolean;
  themeId: string;
  coinsJar: number;
  totalHeat: number;
  isActive: boolean;
  isFeatured: boolean;
  isOfficial?: boolean;
  ownerOnline?: boolean;
  pkActive: boolean;
  pkOpponentName: string;
  pkScoreA: number;
  pkScoreB: number;
  pkEndsAt: number;
  gameEnabled?: boolean;
  gameType?: 'wheel' | 'crash' | 'slots';
  gameRoundSeconds?: number;
  tags?: string[];
  rocketEnergy?: number;
  rocketCycleNumber?: number;
  rocketTier?: number;
  rocketProgressCoins?: number;
  rocketTargetCoins?: number;
  rocketRewardCoins?: number;
  rocketEnabled?: boolean;
  rocketCompletedToday?: boolean;
  listenerCount: number;
  visitors?: RoomParticipant[];
  seats: RoomSeat[];
  roles: RoomRole[];
  messages: RoomMessage[];
}

export interface RocketTierConfig {
  tier: number;
  requiredCoins: number;
  rewardCoins: number;
  enabled: boolean;
  videoUrl?: string;
}

export interface RocketAdminConfig {
  enabled: boolean;
  autoLaunch: boolean;
  countdownSeconds: number;
  progressSpeed: number;
  dailyResetTime: string;
  frameEntryRewardCoins: number;
  tiers: RocketTierConfig[];
  updatedAt?: string;
}

export interface RocketRewardWinner {
  userId: string;
  uniqueUid: string;
  username: string;
  avatarUrl: string;
  svipLevel: number;
  equippedFrame?: string;
  selectedFrameId?: string;
  frameEquipped?: boolean;
  nameColor?: string;
  superAdminBadge?: boolean;
  rank: number;
  roleLabel: string;
  coinsSent: number;
  entryFrameCoins: number;
  backupCoins: number;
  totalCoins: number;
}

export interface RoomRocketLaunchEvent {
  id: string;
  roomId: string;
  roomTitle: string;
  cycleNumber: number;
  rocketTier?: number;
  videoUrl?: string;
  countdownSeconds?: number;
  triggerUserId: string;
  triggerUsername: string;
  triggerAvatarUrl: string;
  totalSentCoins: number;
  rewardPoolCoins: number;
  entryFramePoolCoins: number;
  backupPoolCoins: number;
  totalDistributedCoins: number;
  launchedAt: string;
  launchedAtMs: number;
  winners: RocketRewardWinner[];
}

export interface RocketContributorEntry {
  userId: string;
  uniqueUid: string;
  username: string;
  avatarUrl: string;
  svipLevel: number;
  equippedFrame?: string;
  frameEquipped?: boolean;
  coinsSent: number;
}

export interface RoomRocketStatusResponse {
  roomId: string;
  cycleNumber: number;
  rocketTier: number;
  rocketEnergy: number;
  progressCoins: number;
  targetCoins: number;
  rewardCoins: number;
  frameEntryRewardCoins: number;
  enabled: boolean;
  autoLaunch: boolean;
  countdownSeconds: number;
  progressSpeed: number;
  dailyResetTime: string;
  nextResetAtMs?: number;
  completedToday?: boolean;
  maxDailyCycles?: number;
  tiers: Array<{ tier: number; targetCoins: number; rewardCoins: number; enabled: boolean; videoUrl?: string }>;
  topContributor?: RocketContributorEntry | null;
  rewardSlots?: {
    top1: RocketRewardPreviewSlot[];
    top2: RocketRewardPreviewSlot[];
    top3: RocketRewardPreviewSlot[];
    inRoom: RocketRewardPreviewSlot[];
  };
  config: {
    entryFramePercent: number;
    fastWinnerBackupPercent: number;
    secondWinnerBackupPercent: number;
    thirdWinnerBackupPercent: number;
    minQualifyCoins: number;
  };
  contributors: RocketContributorEntry[];
  history: RoomRocketLaunchEvent[];
}

export interface RocketRewardPreviewSlot {
  id: string;
  label: string;
  subLabel: string;
  possibilityBadge?: string;
  icon: string;
  assetUrl?: string;
  kind: 'jackpot' | 'exp' | 'coins' | 'mount' | 'frame';
}

export interface GlobalRocketLaunchPayload {
  id: string;
  roomId: string;
  roomTitle: string;
  ownerName: string;
  ownerAvatar?: string;
  rocketTier: number;
  rewardPoolCoins: number;
  triggerUsername: string;
  launchedAtMs: number;
}

export interface RoomGameParticipantResult {
  userId: string;
  uniqueUid: string;
  username: string;
  avatarUrl: string;
  svipLevel: number;
  equippedFrame?: string;
  frameEquipped?: boolean;
  choice: string;
  betCoins: number;
  wonCoins: number;
  netCoins: number;
  status: 'win' | 'lose';
}

export interface RoomGameState {
  roomId: string;
  roundNumber: number;
  gameType: 'wheel' | 'crash' | 'slots';
  roundSeconds: number;
  phase: 'betting' | 'result';
  secondsLeft: number;
  phaseEndsAtMs?: number;
  resultDisplayMs: number;
  totalPoolCoins: number;
  winnerLabel: string;
  winnerMultiplier: number;
  activeBets: Array<{
    userId: string;
    uniqueUid: string;
    username: string;
    avatarUrl: string;
    choice: string;
    betCoins: number;
  }>;
  lastResults: RoomGameParticipantResult[];
}

export interface GameBetHistoryItem {
  id: string;
  gameName: string;
  betAmount: number;
  wonAmount: number;
  netAmount: number;
  result: 'win' | 'loss';
  details: string;
  createdAt: string;
}

export interface GiftItem {
  id: string;
  name: string;
  icon: string;
  coin_price: number;
  diamond_reward: number;
  exp_reward: number;
  animation_type: string;
  category: string;
  is_active: number;
  video_url?: string;
  is_lucky?: number;
}

export interface VipPackage {
  id: string;
  tier_level: number;
  name: string;
  diamond_price: number;
  duration_days: number;
  perks: string;
  badge_color: string;
  is_active: number;
}

export interface CoinPackage {
  id: string;
  name: string;
  coins_amount: number;
  price_usd: number;
  price_pkr: number;
  is_active: number;
}

export interface PaymentOrder {
  id: string;
  user_id?: string;
  package_id: string;
  coins_amount: number;
  amount_display: string;
  provider: string;
  status: string;
  tx_reference?: string;
  account_info?: string;
  admin_note?: string;
  created_at: string;
  username?: string;
  unique_uid?: string;
  avatar_url?: string;
  email?: string;
}

export interface AdminUserRecord {
  id: string;
  unique_uid: string;
  username: string;
  phone?: string;
  email: string;
  avatar_url: string;
  role: string;
  country: string;
  language: string;
  gender: string;
  age: number;
  bio: string;
  vip_level: number;
  svip_level: number;
  user_level: number;
  coins: number;
  diamonds: number;
  popularity: number;
  followers_count: number;
  is_banned: number;
  ban_reason?: string;
  banned_until?: number;
  selected_frame_id?: string;
  frame_status?: string;
  frame_equipped?: number;
  super_admin_badge?: number;
  coin_seller_badge?: number;
  seller_whatsapp?: string;
  seller_orders_3d?: number;
  seller_coins?: number;
  seller_assigned_total?: number;
  seller_frozen?: number;
  seller_has_password?: boolean;
  cs_badge_until?: number;
  official_badge_until?: number;
  guide_badge_until?: number;
  created_at: string;
}

export interface TransactionRecord {
  id: string;
  user_id: string;
  type: string;
  currency: 'coins' | 'diamonds';
  amount: number;
  description: string;
  created_at: string;
}

export interface GiftHistoryRecord {
  id: string;
  sender_id: string;
  receiver_id: string;
  room_id: string;
  gift_id: string;
  gift_name: string;
  gift_icon: string;
  coins_spent: number;
  diamonds_earned: number;
  sender_name: string;
  receiver_name: string;
  created_at: string;
}

export interface MessageThread {
  user: CompactUser;
  lastMessage: string;
  lastAt: string | null;
  unreadCount: number;
}

export interface PrivateMessage {
  id: string;
  sender_id: string;
  receiver_id: string;
  message: string;
  message_type?: 'text' | 'voice' | 'image';
  media_url?: string;
  duration_sec?: number;
  is_read: number;
  created_at: string;
}

export interface FriendRequestItem {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: string;
  created_at: string;
  username: string;
  unique_uid: string;
  avatar_url: string;
  vip_level: number;
  svip_level?: number;
  equipped_frame?: string;
  frame_equipped?: number;
  user_level: number;
}

export interface NotificationItem {
  id: string;
  user_id?: string;
  type: string;
  title: string;
  body: string;
  is_read?: number;
  isRead?: boolean;
  created_at?: string;
  createdAt?: string;
}

export interface TaskItem {
  taskKey: string;
  title: string;
  description: string;
  progress: number;
  target: number;
  rewardCoins: number;
  rewardExp: number;
  claimed: boolean;
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
}

export interface RewardSummary {
  canCheckIn: boolean;
  streakDays: number;
  dailyMinCoins?: number;
  dailyMaxCoins?: number;
  todayPktDate?: string;
  nextResetAtMs?: number;
  nextResetInMs?: number;
  lastRewardCoins?: number;
  tasks: TaskItem[];
  achievements: AchievementItem[];
}

export interface CustomUidOffer {
  id: string;
  uidDigits: string;
  priceCoins: number;
  tierLabel: string;
  available: boolean;
}

export interface HomeHighlights {
  topGifters: Array<{
    id: string;
    uniqueUid: string;
    username: string;
    avatarUrl: string;
    svipLevel: number;
    totalCoins: number;
  }>;
  topCp: {
    id: string;
    level: number;
    exp: number;
    userA: { id: string; username: string; avatarUrl: string };
    userB: { id: string; username: string; avatarUrl: string };
  } | null;
  topFamily: {
    id: string;
    name: string;
    code: string;
    level: number;
    avatarUrl: string;
    weeklyCoins: number;
    memberAvatars: Array<{ id: string; username: string; avatarUrl: string }>;
  } | null;
}

export interface IntegrationStatus {
  agora: {
    configured: boolean;
    appIdPresent: boolean;
    note: string;
  };
  payments: {
    stripeConfigured: boolean;
    jazzcashConfigured: boolean;
    easypaisaConfigured: boolean;
    note: string;
  };
  firebase: {
    configured: boolean;
    note: string;
  };
}

export interface ActiveGiftAnimation {
  id: string;
  senderName: string;
  senderAvatar?: string;
  senderSvipLevel?: number;
  senderEquippedFrame?: string;
  senderFrameEquipped?: boolean;
  receiverName: string;
  receiverAvatar?: string;
  receiverSvipLevel?: number;
  receiverEquippedFrame?: string;
  receiverFrameEquipped?: boolean;
  quantity?: number;
  comboCount?: number;
  allMics?: boolean;
  recipientCount?: number;
  isLucky?: boolean;
  luckyMultiplier?: number;
  luckyBackupCoins?: number;
  gift: {
    id: string;
    name: string;
    icon: string;
    coin_price: number;
    animation_type: string;
    video_url?: string;
    is_lucky?: number;
  };
}

export interface StoreItem {
  id: string;
  type: 'frame' | 'theme' | 'vehicle';
  name: string;
  icon: string;
  preview_url: string;
  stars: number;
  coin_price: number;
  duration_days: number;
  description: string;
}

export interface InventoryItem {
  id: string;
  item_id: string;
  type: 'frame' | 'theme' | 'vehicle';
  name: string;
  icon: string;
  preview_url: string;
  stars: number;
  description: string;
  purchased_at: string;
  expires_at: string;
}

export interface SvipTier {
  level: number;
  code: string;
  title: string;
  mascot: string;
  pointsRequired: number;
  diamondCost: number;
  dailyBonus: number;
}

export interface CpRelation {
  id: string;
  user_a: string;
  user_b: string;
  type: 'cp' | 'friend';
  level: number;
  exp: number;
  status: 'pending' | 'accepted' | 'declined';
  ring_id: string;
  created_at: string;
  name_a: string;
  uid_a: string;
  avatar_a: string;
  lv_a: number;
  svip_a?: number;
  vip_a?: number;
  frame_a?: string;
  selected_frame_a?: string;
  frame_equipped_a?: number;
  name_b: string;
  uid_b: string;
  avatar_b: string;
  lv_b: number;
  svip_b?: number;
  vip_b?: number;
  frame_b?: string;
  selected_frame_b?: string;
  frame_equipped_b?: number;
}

export interface FamilyItem {
  id: string;
  code: string;
  name: string;
  description: string;
  country?: string;
  badge_color: string;
  avatar_url: string;
  owner_id: string;
  owner_name: string;
  level: number;
  exp: number;
  weekly_coins?: number;
  next_level_exp?: number;
  level_progress_pct?: number;
  max_members: number;
  member_count: number;
  admin_count?: number;
  max_admins?: number;
}

export interface FamilyWeeklyRankingItem {
  rank: number;
  id: string;
  code: string;
  name: string;
  country?: string;
  avatar_url: string;
  owner_id: string;
  owner_name: string;
  level: number;
  exp: number;
  weekly_coins: number;
  member_count: number;
  rewardCoins: number;
}

export interface FamilyWeeklyRankingResponse {
  weekKey: string;
  weekEndsAt: number;
  tiers: Array<{ rank: 1 | 2 | 3; label: string; rewardCoins: number }>;
  ranking: FamilyWeeklyRankingItem[];
  myFamilyRank: number | null;
  canClaim: boolean;
  claimedRank: number | null;
}

export interface FamilyMemberItem {
  id: string;
  unique_uid: string;
  username: string;
  avatar_url: string;
  user_level: number;
  svip_level: number;
  role: string;
  joined_at: string;
}

export interface CustomGiftConfig {
  creationCostCoins: number;
  activeDurationDays: number;
  rechargePrivilegeDays: number;
  updatedAt?: string;
}

export interface WeeklySenderTier {
  rank: 1 | 2 | 3;
  title: string;
  enabled?: boolean;
  coins: number;
  description?: string;
  frameId: string;
  frameName: string;
  frameEnabled?: boolean;
  frameAssetUrl?: string;
  vehicleId?: string;
  vehicleName?: string;
  entryEnabled?: boolean;
  entryAssetUrl?: string;
  roomThemeId?: string;
  roomThemeName?: string;
  themeEnabled?: boolean;
  themeAssetUrl?: string;
  chatBubbleId?: string;
  chatBubbleName?: string;
  chatBubbleEnabled?: boolean;
  chatBubbleAssetUrl?: string;
  perks: string[];
  badgeGradient: string;
}

export interface WeeklySenderEntry {
  rank: number;
  id: string;
  unique_uid: string;
  username: string;
  avatar_url: string;
  vip_level: number;
  svip_level: number;
  user_level: number;
  name_color?: string;
  equipped_frame?: string;
  selected_frame_id?: string;
  frame_equipped?: number;
  weekly_sent: number;
}

export interface WeeklySenderEventData {
  event?: WeeklyStarConfig;
  weekKey: string;
  weekEndsAt: number;
  tiers: WeeklySenderTier[];
  leaderboard: WeeklySenderEntry[];
  myRank: number | null;
  myWeeklySent: number;
  canClaimRank: 1 | 2 | 3 | null;
  claimedRank: number | null;
  pastPayouts?: Array<{
    week_key: string;
    rank: number;
    user_id: string;
    coins_awarded: number;
    claimed_at: string;
    username: string;
    unique_uid: string;
    avatar_url: string;
  }>;
}

export interface EventWinnerSummary {
  rank: 1 | 2 | 3;
  userId: string;
  uniqueUid: string;
  username: string;
  avatarUrl: string;
  svipLevel: number;
  nameColor?: string;
  equippedFrame?: string;
  frameEquipped?: boolean;
  weeklySent: number;
  coinsAwarded: number;
  rewards: string[];
  distributed: boolean;
}

export interface EndedEventPayload {
  eventId: string;
  eventTitle: string;
  weekKey: string;
  endedAt: number;
  totalCoinsDistributed: number;
  winners: EventWinnerSummary[];
}

export interface WeeklyContributionSeries {
  key: string;
  userId: string;
  username: string;
  color: string;
  totalCoins: number;
}

export interface WeeklyContributionPoint {
  date: string;
  label: string;
  [seriesKey: string]: string | number;
}

export interface WeeklyContributionTrend {
  series: WeeklyContributionSeries[];
  data: WeeklyContributionPoint[];
}

export interface GlobalGiftBroadcastPayload {
  id: string;
  kind?: 'gift' | 'lucky_gift' | 'game_win' | 'lucky_bag';
  roomId: string;
  roomTitle: string;
  senderId: string;
  senderUid?: string;
  senderName: string;
  senderAvatar: string;
  senderSvipLevel?: number;
  senderEquippedFrame?: string;
  senderFrameEquipped?: boolean;
  receiverId: string;
  receiverName: string;
  receiverAvatar?: string;
  receiverSvipLevel?: number;
  receiverEquippedFrame?: string;
  receiverFrameEquipped?: boolean;
  giftName: string;
  giftIcon: string;
  gameName?: string;
  quantity: number;
  maxUsers?: number;
  opensAtMs?: number;
  totalCoins: number;
  createdAt: string;
}

export interface LuckyBagClaimer {
  userId: string;
  username: string;
  avatarUrl: string;
  svipLevel: number;
  coinsWon: number;
  claimedAt: string;
}

export interface LuckyBagState {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  senderSvipLevel: number;
  totalCoins: number;
  remainingCoins: number;
  maxUsers: number;
  claimedCount: number;
  opensAtMs: number;
  expiresAtMs: number;
  serverNowMs: number;
  status: string;
  myClaimedCoins: number | null;
  claimers: LuckyBagClaimer[];
}

export interface LuckyBagRecord {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  totalCoins: number;
  maxUsers: number;
  claimedCount: number;
  refundedCoins: number;
  status: string;
  createdAt: string;
}

export interface HomeBannerItem {
  id: string;
  imageUrl: string;
  isActive: boolean;
  displayOrder: number;
  title?: string;
  description?: string;
  bannerType?: 'weekly_star' | 'recharge_event' | 'room_target' | 'christmas_event' | 'custom';
  targetView?: 'weekly_star' | 'recharge_event' | 'room_target' | 'christmas_event' | 'none';
  status?: 'draft' | 'published';
  createdAt: string;
}

export type AssetCategory =
  | 'profile_frame'
  | 'entry_effect'
  | 'profile_theme'
  | 'chat_bubble'
  | 'custom_gift'
  | 'reward_icon'
  | 'event_banner';

export interface AppAssetItem {
  id: string;
  category: AssetCategory;
  name: string;
  url: string;
  thumbnailUrl: string;
  metadata?: Record<string, unknown>;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RechargeEventTier {
  key: string;
  title: string;
  coinsRequired: number;
  rewardCoins: number;
  enabled?: boolean;
  badgeColor: string;
  frameAssetId?: string;
  frameName?: string;
  frameEnabled?: boolean;
  entryAssetId?: string;
  entryName?: string;
  entryEnabled?: boolean;
  themeAssetId?: string;
  themeName?: string;
  themeEnabled?: boolean;
  chatBubbleAssetId?: string;
  chatBubbleName?: string;
  chatBubbleEnabled?: boolean;
  customGiftPrivilegeDays?: number;
  customGiftPrivilegeEnabled?: boolean;
  unlocked?: boolean;
  claimed?: boolean;
}

export interface RechargeEventConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  description: string;
  bannerUrl: string;
  startDate: string;
  endDate: string;
  autoDeliver: boolean;
  tiers: RechargeEventTier[];
  updatedAt: string;
}

export interface WeeklyStarTierConfig {
  rank: 1 | 2 | 3;
  title: string;
  enabled: boolean;
  coins: number;
  description: string;
  badgeGradient: string;
  frameAssetId: string;
  frameName: string;
  frameEnabled: boolean;
  entryAssetId: string;
  entryName: string;
  entryEnabled: boolean;
  themeAssetId: string;
  themeName: string;
  themeEnabled: boolean;
  chatBubbleAssetId: string;
  chatBubbleName: string;
  chatBubbleEnabled: boolean;
}

export interface WeeklyStarConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  description: string;
  bannerUrl: string;
  autoSettle: boolean;
  tiers: WeeklyStarTierConfig[];
  updatedAt: string;
}

export interface RoomTargetLevelRow {
  level: number;
  section: '1-13' | '14-18';
  roomVisitors: number;
  roomCoins: number;
  totalCoins: number;
  ownerCoins: number;
  partnerCoins: number;
  numberOfPartners: number;
  enabled: boolean;
}

export interface RoomTargetsConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  description: string;
  bannerUrl: string;
  autoDistribute: boolean;
  levels: RoomTargetLevelRow[];
  updatedAt: string;
}

export interface MyRoomTargetProgress {
  roomId: string;
  roomTitle: string;
  ownerId: string;
  weekKey: string;
  prevWeekKey: string;
  weekEndsAt: number;
  enabled: boolean;
  currentCoins: number;
  currentVisitors: number;
  achievedLevel: number;
  achievedRow: RoomTargetLevelRow | null;
  nextRow: RoomTargetLevelRow | null;
  progressCoinsPct: number;
  progressVisitorsPct: number;
  overallProgressPct: number;
  eligiblePartnersCount: number;
  eligiblePartners: Array<{
    userId: string;
    username: string;
    uniqueUid: string;
    avatarUrl: string;
    role: string;
  }>;
  currentWeekPayout: {
    weekKey: string;
    targetLevel: number;
    ownerCoins: number;
    partnerCoins: number;
    partnerCount: number;
    status: string;
    createdAt: string;
  } | null;
  lastWeekResult: {
    weekKey: string;
    targetLevel: number;
    ownerCoins: number;
    partnerCoins: number;
    partnerCount: number;
    status: string;
    createdAt: string;
  } | null;
}

export interface DailyCheckinDayConfig {
  day: number;
  label: string;
  coins: number;
  bonusBadge: string;
  enabled: boolean;
  frameId?: string;
  frameName?: string;
  frameUrl?: string;
  frameDurationDays?: number;
}

export interface DailyCheckinConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  minCoins: number;
  maxCoins: number;
  days: DailyCheckinDayConfig[];
  updatedAt: string;
}

export interface AddmanPermissions {
  banners: boolean;
  rechargeEvent: boolean;
  weeklyStar: boolean;
  topSender: boolean;
  roomTargets: boolean;
  rocket: boolean;
  dailyCheckin: boolean;
  assetLibrary: boolean;
  rewardHistory: boolean;
  auditLogs: boolean;
  frames: boolean;
  vipEntries: boolean;
}

export interface RewardDeliveryRecord {
  id: string;
  userId: string;
  username?: string;
  uniqueUid?: string;
  sourceType: string;
  sourceRef: string;
  rewardName: string;
  rewardType: string;
  rewardAmount: number;
  assetId: string;
  assetUrl: string;
  deliveredAt: string;
  expiresAt: string;
  transactionId: string;
  status: string;
}

export interface VipEntryConfig {
  vipLevel: number;
  entryName: string;
  subtitle: string;
  imageUrl: string;
  videoUrl: string;
  soundUrl: string;
  duration: number;
  soundVolume: number;
  enabled: boolean;
  updatedAt: string;
}

export interface RoomEntryEvent {
  id: string;
  roomId: string;
  userId: string;
  username: string;
  avatarUrl: string;
  vipLevel: number;
  svipLevel: number;
  nameColor?: string;
  equippedFrame?: string;
  selectedFrameId?: string;
  frameEquipped?: boolean;
  equippedVehicle?: string;
  selectedEntryId?: string;
  entryConfig?: VipEntryConfig;
  isPreview?: boolean;
  createdAt?: string;
}

export interface PublicCoinSeller {
  id: string;
  uniqueUid: string;
  username: string;
  avatarUrl: string;
  country: string;
  svipLevel: number;
  userLevel: number;
  whatsappNumber: string;
  orders3d: number;
  sellerCoins: number | null;
  balanceHidden?: boolean;
  isOnline?: boolean;
}

export interface CoinSellerTransaction {
  id: string;
  sellerId: string;
  sellerUid: string;
  sellerName: string;
  receiverId: string;
  receiverUid: string;
  receiverName: string;
  receiverAvatar?: string;
  coinsAmount: number;
  sellerBalanceBefore: number;
  sellerBalanceAfter: number;
  note: string;
  createdAt: string;
}

export interface SellerDashboardMe {
  isSeller: boolean;
  isFrozen: boolean;
  hasPassword: boolean;
  seller: {
    id: string;
    uniqueUid: string;
    username: string;
    avatarUrl: string;
    country: string;
    whatsappNumber: string;
    orders3d: number;
    sellerCoins: number;
    sellerAssignedTotal: number;
    totalTransferred: number;
    addedAt: string;
    hideBalance: boolean;
  };
  transactions: CoinSellerTransaction[];
}

export type AdminPanelRole = 'super_admin' | 'addman';

export interface AdminAppSettings {
  dailyCheckinMin: number;
  dailyCheckinMax: number;
  levelCurveBase: number;
  levelMaxCap: number;
}

export interface AdminAuditLogItem {
  id: string;
  actorRole: string;
  actorUserId: string;
  actorName: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}

export const COUNTRIES = ['All', 'Pakistan', 'UAE', 'Turkey', 'Saudi Arabia', 'UK', 'USA', 'India'];
export const LANGUAGES = ['All', 'Urdu', 'English', 'Arabic', 'Turkish', 'Punjabi', 'Hindi'];
export const ROOM_CATEGORIES = ['All', 'Popular', 'Game', 'Video/Music', 'Party', 'Poetry'];
